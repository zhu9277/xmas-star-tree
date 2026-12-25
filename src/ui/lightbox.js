// 看大图弹层：公开图直接看；私密图先显示模糊剪影，输入口令后在本地解密原图
import { store } from '../core/store.js';
import { openOverlay } from './modal.js';
import { ICON } from './icons.js';
import { toast } from './toast.js';
import { el, fmtDate } from '../core/utils.js';
import { decryptPhoto, deletePhoto, setVisibility, canManage, friendlyError, AppError } from '../data/service.js';
import { promptPasscode } from './passcode.js';

export function openLightbox(photoId) {
  let alive = true;
  let decryptedUrl = '';
  let decrypting = false;
  let decryptError = '';
  let armedDelete = false;
  let armTimer = 0;
  let toggling = false;

  const wrap = el('div', { class: 'lb-wrap', role: 'dialog', 'aria-modal': 'true', 'aria-label': '查看照片' });
  const closeBtn = el('button', { class: 'icon-btn lb-close sheet-close', type: 'button', 'aria-label': '关闭', html: ICON.close });
  const stage = el('div', { class: 'lb-stage' });
  const meta = el('div', { class: 'lb-meta' });
  wrap.append(closeBtn, stage, meta);

  const ov = openOverlay(wrap, {
    className: 'lightbox-overlay',
    onClose: () => {
      alive = false;
      clearTimeout(armTimer);
      unsub();
    },
  });
  closeBtn.addEventListener('click', () => ov.close());

  const unsub = store.on(() => {
    if (alive) render();
  });

  const getPhoto = () => store.state.photos.find((p) => p.id === photoId);

  function startDecrypt() {
    const p = getPhoto();
    const st = store.state;
    if (!p || decrypting || decryptedUrl) return;
    if (!(st.unlocked && st.key && p.isOwner)) return;
    decrypting = true;
    decryptError = '';
    render();
    decryptPhoto(p)
      .then((url) => {
        decryptedUrl = url;
        decrypting = false;
        if (alive) render();
      })
      .catch((e) => {
        decrypting = false;
        decryptError = friendlyError(e);
        if (alive) render();
      });
  }

  function renderStage(p) {
    const st = store.state;
    const isPriv = !p.isPublic;
    const showClear = !isPriv || !!decryptedUrl;
    const box = el('div', { class: `lb-photo${showClear ? '' : ' is-blur'}` });
    const img = el('img', {
      src: showClear ? (p.isPublic ? p.url : decryptedUrl) : p.blurUrl,
      alt: `${p.nickname || '匿名'}的照片`,
      draggable: false,
    });
    box.append(img);

    if (isPriv && !decryptedUrl) {
      const lock = el('div', { class: 'lb-lock' });
      const ic = el('div', { class: 'lock-ic', html: ICON.lock });
      lock.append(ic);
      if (decrypting) {
        lock.append(el('p', { text: '正在用口令解开这张照片…' }), el('small', { text: '原图只会在你的浏览器里解密' }));
      } else if (decryptError) {
        lock.append(el('p', { text: decryptError }), el('small', { text: '' }));
        const btn = el('button', { class: 'btn btn-primary btn-sm', type: 'button', text: '重新输入口令' });
        btn.addEventListener('click', askPasscode);
        lock.append(btn);
      } else if (st.unlocked && st.key && p.isOwner) {
        lock.append(el('p', { text: '正在准备原图…' }));
        queueMicrotask(() => startDecrypt());
      } else if (st.unlocked && st.admin && !st.key) {
        lock.append(
          el('p', { text: '管理员可以删除这张照片，但看不到原图。' }),
          el('small', { text: '原图只有设置了这个口令的主人才解得开' })
        );
      } else if (st.unlocked && st.key && !p.isOwner) {
        lock.append(
          el('p', { text: '这张照片不归你当前解锁的口令管。' }),
          el('small', { text: '要输入照片主人的口令，才看得到原图' })
        );
        const btn = el('button', { class: 'btn btn-primary btn-sm', type: 'button', text: '换一个口令试试' });
        btn.addEventListener('click', askPasscode);
        lock.append(btn);
      } else {
        lock.append(
          el('p', { text: '这张照片仅主人可见' }),
          el('small', { text: '输入提取口令，才能看到清晰原图' })
        );
        const btn = el('button', { class: 'btn btn-primary btn-sm', type: 'button', html: `${ICON.lock}<span>输入口令查看原图</span>` });
        btn.querySelector('svg').style.width = '13px';
        btn.querySelector('svg').style.height = '13px';
        btn.addEventListener('click', askPasscode);
        lock.append(btn);
      }
      box.append(lock);
    }
    stage.replaceChildren(box);
  }

  function askPasscode() {
    promptPasscode({
      title: '输入提取口令',
      subtitle: '输入这张照片主人的提取口令，口令正确就会在本地解开原图。',
      onSuccess: () => {
        decryptError = '';
        decrypting = false;
        if (alive) {
          render();
          startDecrypt();
        }
      },
    });
  }

  function renderMeta(p) {
    const st = store.state;
    const isPriv = !p.isPublic;
    const head = el('div', { class: 'lb-head' }, [
      el('span', { class: 'lb-name', text: p.nickname || '匿名' }),
      el('span', {
        class: `pill ${isPriv ? 'pill-private' : 'pill-public'}`,
        html: `${isPriv ? ICON.lock : ICON.globe}<span>${isPriv ? '仅自己可见' : '公开'}</span>`,
      }),
      el('span', { class: 'lb-date', text: fmtDate(p.createdAt, true) }),
    ]);
    const bless = el('p', {
      class: `lb-bless${p.blessing ? '' : ' is-empty'}`,
      text: p.blessing || 'TA 悄悄挂了一张照片，没有留下祝福语',
    });
    meta.replaceChildren(head, bless);

    const actions = el('div', { class: 'lb-actions' });
    const mine = canManage(p);

    if (mine && !st.admin) {
      const label = p.isPublic ? '设为仅自己可见' : '设为公开';
      const toggleBtn = el('button', { class: 'btn btn-ghost', type: 'button', html: `${ICON.swap}<span>${label}</span>`, disabled: toggling });
      toggleBtn.querySelector('svg').style.width = '13px';
      toggleBtn.querySelector('svg').style.height = '13px';
      toggleBtn.addEventListener('click', () => doToggle(p));
      actions.append(toggleBtn);
    }

    if (mine) {
      const isAdminDelete = st.admin && !(p.isMine || p.isOwner);
      const delLabel = armedDelete ? '再点一次，确认删除' : isAdminDelete ? '管理员删除' : '删除';
      const delBtn = el('button', {
        class: `btn ${armedDelete ? 'btn-primary' : 'btn-danger'}`,
        type: 'button',
        html: `${ICON.trash}<span>${delLabel}</span>`,
      });
      delBtn.querySelector('svg').style.width = '13px';
      delBtn.querySelector('svg').style.height = '13px';
      delBtn.addEventListener('click', () => doDelete(p));
      actions.append(delBtn);
    }

    if (actions.childNodes.length === 0) {
      actions.append(el('span', { class: 'lb-date', text: '点空白处或 × 关闭' }));
    }
    meta.append(actions);
  }

  async function doDelete(p) {
    if (!armedDelete) {
      armedDelete = true;
      render();
      clearTimeout(armTimer);
      armTimer = setTimeout(() => {
        if (alive) {
          armedDelete = false;
          render();
        }
      }, 3200);
      return;
    }
    armedDelete = false;
    try {
      await deletePhoto(p);
      toast('已删除');
      ov.close();
    } catch (e) {
      toast(friendlyError(e), { type: 'error' });
    }
  }

  async function doToggle(p) {
    if (toggling) return;
    try {
      if (p.isPublic) {
        const st = store.state;
        if (st.unlocked && st.key && p.isOwner) {
          toggling = true;
          render();
          toast('正在加密并设为仅自己可见…');
          await setVisibility(p, 'private');
          toast('已设为仅自己可见 ✦');
          decryptedUrl = '';
          decryptError = '';
        } else if (st.admin && !st.key) {
          throw new AppError('管理员口令不能加密照片');
        } else {
          promptPasscode({
            title: '先设一个提取口令',
            subtitle: '把这张公开照片设为私密之前，需要先设定你的专属口令，之后用这个口令查看原图。',
            onSuccess: () => {
              const fresh = getPhoto();
              if (fresh) doToggle(fresh);
            },
          });
        }
      } else {
        toggling = true;
        render();
        toast('正在解密并设为公开…');
        await setVisibility(p, 'public');
        toast('已设为公开，大家都能看到啦 ✦');
        decryptedUrl = '';
        armedDelete = false;
      }
    } catch (e) {
      toast(friendlyError(e), { type: 'error' });
    } finally {
      toggling = false;
      if (alive) render();
    }
  }

  function render() {
    const p = getPhoto();
    if (!p) {
      ov.close();
      return;
    }
    renderStage(p);
    renderMeta(p);
  }

  render();
  return ov;
}
