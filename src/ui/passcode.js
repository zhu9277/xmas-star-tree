// 口令相关：输入口令弹窗 + 「我的照片」管理面板
import { CFG } from '../core/config.js';
import { store } from '../core/store.js';
import {
  unlock,
  claimPasscode,
  relock,
  refreshPhotos,
  deletePhoto,
  setVisibility,
  decryptPhoto,
  canManage,
  friendlyError,
  AppError,
} from '../data/service.js';
import { openOverlay, makeSheet, setBusy } from './modal.js';
import { ICON } from './icons.js';
import { toast } from './toast.js';
import { el, fmtDate } from '../core/utils.js';

/** 输入口令弹窗 */
export function promptPasscode({ title = '输入口令', subtitle = '', onSuccess = null } = {}) {
  const { sheet, body } = makeSheet({
    title,
    subtitle:
      subtitle ||
      '输入你的提取口令：能看到并管理你用这个口令传过的全部照片。口令只在你的浏览器里参与计算，不会上传。',
  });

  let pendingPass = '';
  let busy = false;
  let mode = 'unlock'; // 'unlock' | 'claim'

  const passInput = el('input', {
    class: 'input is-passcode',
    type: 'password',
    maxlength: 64,
    placeholder: '输入口令',
    autocomplete: 'current-password',
    autofocus: true,
  });
  const errorBox = el('p', { class: 'form-error', role: 'alert' });
  const submitBtn = el('button', { class: 'btn btn-primary submit-btn', type: 'submit' }, [
    el('span', { class: 'btn-label', text: '解锁' }),
  ]);
  const notFoundBox = el('div', { class: 'field', hidden: true }, [
    el('div', { class: 'form-tip' }, [
      el('span', { html: ICON.sparkle }),
      el(
        'span',
        {
          text: '这个口令还没有挂过私密照片，也不是管理员口令。你可以直接把它设为自己的专属口令——以后传私密照片、或把公开照片设为私密时都用它。',
        }
      ),
    ]),
    el('button', { class: 'btn btn-ghost submit-btn', type: 'button', dataset: { role: 'claim' } }, [
      el('span', { class: 'btn-label', text: '就用这个口令，设为我的口令 ✦' }),
    ]),
  ]);

  const form = el('form', { novalidate: true }, [
    el('div', { class: 'field' }, [
      el('label', { class: 'field-label' }, [el('span', { text: '提取口令' }), el('span', { class: 'opt', text: '区分大小写' })]),
      passInput,
    ]),
    errorBox,
    submitBtn,
    notFoundBox,
  ]);
  body.append(form);

  const ov = openOverlay(sheet);
  sheet.querySelector('.sheet-close').addEventListener('click', () => ov.close());

  const showError = (m) => {
    errorBox.textContent = m || '';
    errorBox.classList.toggle('is-shown', !!m);
  };

  const finish = (res) => {
    ov.close();
    toast(res.admin ? '管理员模式已开启 ✦' : '口令正确，已解锁你的照片 ✦');
    onSuccess?.(res);
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    showError('');
    notFoundBox.hidden = true;
    const pass = passInput.value.trim();
    if (!pass) {
      showError('请输入口令');
      passInput.focus();
      return;
    }
    busy = true;
    setBusy(submitBtn, true, '正在校验口令…');
    try {
      const res = await unlock(pass);
      if (res.status === 'ok') {
        finish(res);
      } else {
        pendingPass = pass;
        notFoundBox.hidden = false;
        setBusy(submitBtn, false, null);
        busy = false;
      }
    } catch (err) {
      showError(friendlyError(err));
      setBusy(submitBtn, false, null);
      busy = false;
    }
  });

  notFoundBox.querySelector('[data-role=claim]').addEventListener('click', async (e) => {
    if (busy || !pendingPass) return;
    const btn = e.currentTarget;
    busy = true;
    setBusy(btn, true, '正在设定口令…');
    try {
      await claimPasscode(pendingPass);
      finish({ admin: false, hasVault: true });
    } catch (err) {
      showError(friendlyError(err));
      setBusy(btn, false, null);
      busy = false;
    }
  });

  return ov;
}

/** 「我的照片」管理面板（需先解锁） */
export function openVaultPanel() {
  const st0 = store.state;
  if (!st0.unlocked) {
    promptPasscode({ onSuccess: () => openVaultPanel() });
    return;
  }

  let tab = 'mine';
  let armedId = null;
  let armedAt = 0;

  const { sheet, body } = makeSheet({
    title: '我的照片',
    subtitle: '用口令解锁后，可以查看、删除你的照片，或在公开 / 仅自己可见之间切换。',
    wide: true,
  });

  const stateText = el('span', { class: 'vault-state' });
  const logoutBtn = el('button', { class: 'text-btn', type: 'button', text: '退出解锁' });
  const bar = el('div', { class: 'vault-bar' }, [stateText, logoutBtn]);

  const tabs = el('div', { class: 'tabs', role: 'tablist' });
  const grid = el('div', { class: 'vault-grid' });
  const hint = el('p', { class: 'v-hint' });

  body.append(bar, tabs, grid, hint);

  let unsub = () => {};
  const ov = openOverlay(sheet, {
    onClose: () => {
      try {
        unsub();
      } catch {
        /* ignore */
      }
    },
  });
  sheet.querySelector('.sheet-close').addEventListener('click', () => ov.close());

  logoutBtn.addEventListener('click', () => {
    relock();
    toast('已退出解锁');
    ov.close();
  });

  unsub = store.on(() => {
    if (!store.state.unlocked) {
      ov.close();
      return;
    }
    render();
  });

  function listFor(t) {
    const st = store.state;
    const photos = st.photos;
    if (t === 'all') return photos;
    return photos.filter((p) => p.isOwner || p.isMine);
  }

  async function doToggle(p) {
    try {
      if (p.isPublic) {
        // 公开 → 私密
        const st = store.state;
        if (st.unlocked && st.key && p.isOwner) {
          toast('正在加密并设为私密…');
          await setVisibility(p, 'private');
          toast('已设为仅自己可见 ✦');
        } else if (st.admin && !st.key) {
          throw new AppError('管理员口令不能用来加密照片，请先用你自己的口令上传一张私密照');
        } else {
          promptPasscode({
            title: '先设一个提取口令',
            subtitle: '把这张公开照片设为私密之前，需要先设定你的专属口令。之后用这个口令就能看到原图。',
            onSuccess: async () => {
              try {
                const fresh = store.state.photos.find((x) => x.id === p.id);
                if (!fresh) throw new AppError('这张照片已经不在了');
                toast('正在加密并设为私密…');
                await setVisibility(fresh, 'private');
                toast('已设为仅自己可见 ✦');
              } catch (err) {
                toast(friendlyError(err), { type: 'error' });
              }
            },
          });
        }
      } else {
        // 私密 → 公开
        toast('正在解密并设为公开…');
        await setVisibility(p, 'public');
        toast('已设为公开，大家都能看到啦 ✦');
      }
    } catch (err) {
      toast(friendlyError(err), { type: 'error' });
    }
  }

  async function doDelete(p) {
    const now = Date.now();
    if (armedId !== p.id || now - armedAt > 3200) {
      armedId = p.id;
      armedAt = now;
      toast('再点一次垃圾桶，确认删除这张照片');
      render();
      return;
    }
    armedId = null;
    try {
      await deletePhoto(p);
      toast('已删除');
    } catch (err) {
      toast(friendlyError(err), { type: 'error' });
    }
  }

  function iconBtn(icon, label, cls = '', onClick = null) {
    return el('button', {
      class: `v-btn ${cls}`.trim(),
      type: 'button',
      title: label,
      'aria-label': label,
      html: ICON[icon],
      onclick: (e) => {
        e.stopPropagation();
        onClick?.();
      },
    });
  }

  function render() {
    const st = store.state;
    const admin = st.admin;
    stateText.innerHTML = `<span>${admin ? ICON.unlock : ICON.unlock}</span><span>${
      admin ? '管理员模式已开启，可删除任意照片' : '口令已解锁，本次会话有效'
    }</span>`;

    // tabs
    const mineCount = listFor('mine').length;
    const tabDefs = [{ key: 'mine', label: `我的照片 ${mineCount}` }];
    if (admin) tabDefs.push({ key: 'all', label: `全部照片 ${st.photos.length}` });
    if (tab === 'all' && !admin) tab = 'mine';
    tabs.replaceChildren(
      ...tabDefs.map((t) =>
        el('button', {
          class: `tab-btn${tab === t.key ? ' is-active' : ''}`,
          type: 'button',
          role: 'tab',
          'aria-selected': tab === t.key ? 'true' : 'false',
          text: t.label,
          onclick: () => {
            tab = t.key;
            armedId = null;
            render();
          },
        })
      )
    );
    tabs.hidden = tabDefs.length < 2;

    const list = listFor(tab);
    if (list.length === 0) {
      grid.replaceChildren(
        el('div', { class: 'vault-empty' }, [
          el('p', { text: tab === 'mine' ? '你还没有挂过照片' : '树上还没有照片' }),
          el('p', { text: '点圣诞树上的发光 ＋，选一张照片挂上去吧 ✦' }),
        ])
      );
      hint.textContent = '';
      return;
    }

    grid.replaceChildren(
      ...list.map((p) => {
        const isPriv = !p.isPublic;
        const img = el('img', { alt: `${p.nickname || '匿名'}的照片`, loading: 'lazy', draggable: false });
        const card = el('div', { class: 'v-card' }, [
          img,
          el('span', { class: 'v-badge' + (isPriv ? ' is-private' : ''), html: `${isPriv ? ICON.lock : ICON.globe}<span>${isPriv ? '私密' : '公开'}</span>` }),
          el('div', { class: 'v-bar' }),
        ]);
        const barEl = card.querySelector('.v-bar');

        // 缩略图：公开直接显示；自己的私密在本地解密后显示
        if (!isPriv) {
          img.src = p.url;
          card.classList.add('is-ready');
        } else {
          img.src = p.blurUrl || '';
          const loading = el('div', { class: 'v-loading' }, [el('span', { class: 'spinner is-light' })]);
          card.append(loading);
          if (p.isOwner) {
            decryptPhoto(p)
              .then((url) => {
                img.src = url;
                card.classList.add('is-ready');
                card.classList.remove('is-blur');
              })
              .catch(() => {
                card.classList.add('is-ready');
              });
          } else {
            // 管理员看别人的私密：只能看模糊图
            card.classList.add('is-blur', 'is-ready');
          }
        }
        img.addEventListener('click', () => {
          import('./lightbox.js').then((m) => m.openLightbox(p.id));
        });

        barEl.append(
          iconBtn('eye', '查看大图', '', () => {
            import('./lightbox.js').then((m) => m.openLightbox(p.id));
          })
        );
        {
          const canToggle = admin ? false : canManage(p);
          if (canToggle) {
            const label = p.isPublic ? '设为仅自己可见' : '设为公开';
            barEl.append(iconBtn('swap', label, '', () => doToggle(p)));
          }
        }
        if (canManage(p)) {
          const delBtn = iconBtn('trash', '删除', 'is-danger' + (armedId === p.id ? ' is-armed' : ''), () => doDelete(p));
          if (armedId === p.id) {
            delBtn.style.cssText += ';background:rgba(180,40,55,.85);color:#fff;border-color:#ff98a2;width:auto;border-radius:999px;padding:0 8px;font-size:10px;';
            delBtn.innerHTML = '<span>确认删</span>';
            delBtn.title = '再点一次删除';
          }
          barEl.append(delBtn);
        }
        return card;
      })
    );

    hint.textContent = admin
      ? '管理员模式：点垃圾桶两次可删除任意照片（私密照片只能删，不能看原图）。'
      : '点垃圾桶两次删除。私密照片是用你的口令在本地解密的，原图不会以明文存在云端。';
  }

  render();
  return ov;
}
