// 上传照片面板：选图 → 填昵称/祝福 → 选公开/仅自己可见 → 上传
import { CFG } from '../core/config.js';
import { store } from '../core/store.js';
import { uploadPhoto, friendlyError } from '../data/service.js';
import { openOverlay, makeSheet, setBusy } from './modal.js';
import { ICON } from './icons.js';
import { bytesToSize, el } from '../core/utils.js';

export function openUploadPanel({ onDone } = {}) {
  const { sheet, body } = makeSheet({
    title: '点亮我的照片',
    subtitle: '选一张照片挂到圣诞树上，它会和所有人的星光一起亮着。',
  });

  let pickedFile = null;
  let previewUrl = '';
  let busy = false;

  // —— 选图区 ——
  const fileInput = el('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-hidden': 'true', tabindex: -1 });
  const thumbImg = el('img', { alt: '' });
  const pickInfo = el('div', { class: 'pick-info' });
  const pickPreview = el('div', { class: 'pick-preview', hidden: true }, [
    el('div', { class: 'pick-thumb' }, [thumbImg]),
    pickInfo,
    el('span', { class: 'pick-change', text: '重选' }),
  ]);
  const pickEmpty = el('div', { class: 'pick-empty' }, [
    el('span', { class: 'pick-ic', html: ICON.upload }),
    el('span', { text: '点击选择一张照片，或把照片拖进来' }),
    el('small', { text: `支持 JPG / PNG / WebP 等 · 自动压缩到 ${CFG.maxUploadBytes / 1024 / 1024}MB 以内` }),
  ]);
  const pickZone = el(
    'div',
    { class: 'pick-zone', role: 'button', tabindex: 0, 'aria-label': '选择照片' },
    [fileInput, pickEmpty, pickPreview]
  );

  // —— 昵称 ——
  const nickInput = el('input', {
    class: 'input',
    type: 'text',
    maxlength: String(CFG.nicknameMax),
    placeholder: '怎么称呼你？（不填就是匿名）',
    autocomplete: 'off',
  });
  const nickCount = el('span', { class: 'field-count', text: `0/${CFG.nicknameMax}` });

  // —— 祝福 ——
  const blessInput = el('textarea', {
    class: 'input',
    rows: 2,
    maxlength: String(CFG.blessingMax),
    placeholder: `写一句圣诞祝福吧（不填也可以，最多 ${CFG.blessingMax} 字）`,
  });
  const blessCount = el('span', { class: 'field-count', text: `0/${CFG.blessingMax}` });

  // —— 公开 / 仅自己可见 ——
  const radioPublic = el('input', { type: 'radio', name: 'xmas-vis', value: 'public', checked: true });
  const radioPrivate = el('input', { type: 'radio', name: 'xmas-vis', value: 'private' });
  const seg = el('div', { class: 'seg' }, [
    el('label', { class: 'seg-opt' }, [
      radioPublic,
      el('div', { class: 'seg-card' }, [
        el('span', { class: 'ic', html: ICON.globe }),
        el('div', {}, [
          el('strong', { text: '公开' }),
          el('span', { text: '挂在树上，所有人可见，也会出现在照片墙' }),
        ]),
      ]),
    ]),
    el('label', { class: 'seg-opt' }, [
      radioPrivate,
      el('div', { class: 'seg-card' }, [
        el('span', { class: 'ic', html: ICON.lock }),
        el('div', {}, [
          el('strong', { text: '仅自己可见' }),
          el('span', { text: '树上只显示模糊剪影，输口令才看得到原图' }),
        ]),
      ]),
    ]),
  ]);

  // —— 私密时的口令区 ——
  const st = store.state;
  const alreadyUnlocked = st.unlocked && !!st.key && !st.admin;
  const passInput = el('input', {
    class: 'input is-passcode',
    type: 'password',
    maxlength: 64,
    placeholder: `至少 ${CFG.passcodeMin} 位，比如一句只有你记得的话`,
    autocomplete: 'new-password',
  });
  const passWrap = el('div', { class: 'field' }, [
    el('label', { class: 'field-label' }, [el('span', { text: '设置提取口令' }), el('span', { class: 'opt', text: '区分大小写' })]),
    passInput,
    el('div', { class: 'form-tip' }, [
      el('span', { html: ICON.lock }),
      el(
        'span',
        {
          text: '口令就是钥匙：照片会先在浏览器里用口令加密再上传，云端只有密文。以后在任何设备输入这个口令，就能查看、删除或公开你的全部私密照片。口令忘记无法找回。',
        }
      ),
    ]),
  ]);
  const unlockedNote = el('div', { class: 'unlocked-note' }, [
    el('span', { html: ICON.unlock }),
    el('span', { text: '将使用你已经解锁的口令来加密这张照片，不用重新设置。' }),
  ]);
  const privateExtra = el('div', { class: 'private-extra' }, [alreadyUnlocked ? unlockedNote : passWrap]);

  const errorBox = el('p', { class: 'form-error', role: 'alert' });
  const progressBar = el('div', { class: 'progress-ring' }, [el('i')]);
  const submitBtn = el('button', { class: 'btn btn-primary submit-btn', type: 'submit' }, [
    el('span', { class: 'btn-label', text: '挂上圣诞树 ✦' }),
  ]);

  const form = el('form', { novalidate: true }, [
    pickZone,
    el('div', { class: 'field' }, [
      el('label', { class: 'field-label' }, [el('span', { text: '你的昵称' }), nickCount]),
      nickInput,
    ]),
    el('div', { class: 'field' }, [
      el('label', { class: 'field-label' }, [el('span', { text: '一句圣诞祝福' }), blessCount]),
      blessInput,
    ]),
    el('div', { class: 'field' }, [
      el('label', { class: 'field-label' }, [el('span', { text: '谁能看到这张照片' })]),
      seg,
    ]),
    privateExtra,
    errorBox,
    progressBar,
    submitBtn,
  ]);
  body.append(form);

  const ov = openOverlay(sheet, {
    onClose: () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
  });
  sheet.querySelector('.sheet-close').addEventListener('click', () => ov.close());

  const showError = (msg) => {
    errorBox.textContent = msg;
    errorBox.classList.toggle('is-shown', !!msg);
  };

  const isPrivate = () => radioPrivate.checked;

  radioPrivate.addEventListener('change', () => privateExtra.classList.add('is-shown'));
  radioPublic.addEventListener('change', () => privateExtra.classList.remove('is-shown'));
  nickInput.addEventListener('input', () => {
    nickCount.textContent = `${nickInput.value.length}/${CFG.nicknameMax}`;
  });
  blessInput.addEventListener('input', () => {
    blessCount.textContent = `${blessInput.value.length}/${CFG.blessingMax}`;
  });

  // 选图
  const ACCEPT_RE = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i;
  const handleFile = (file) => {
    if (!file) return;
    if (!/^image\//.test(file.type || '') && !ACCEPT_RE.test(file.name || '')) {
      showError('只能选图片文件哦（JPG / PNG / WebP 之类）');
      return;
    }
    if (file.size > CFG.maxRawFileMB * 1024 * 1024) {
      showError(`原图不能超过 ${CFG.maxRawFileMB}MB，换一张小一点的吧`);
      return;
    }
    showError('');
    pickedFile = file;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(file);
    thumbImg.src = previewUrl;
    pickInfo.replaceChildren(
      el('strong', { text: file.name || '已选择的照片' }),
      el('span', { text: `原图 ${bytesToSize(file.size)} · 上传前会自动压缩到 ${CFG.maxUploadBytes / 1024 / 1024}MB 以内` })
    );
    pickEmpty.hidden = true;
    pickPreview.hidden = false;
    pickPreview.querySelector('.pick-change').textContent = '重选';
  };

  pickZone.addEventListener('click', () => {
    if (!busy) fileInput.click();
  });
  pickZone.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && !busy) {
      e.preventDefault();
      fileInput.click();
    }
  });
  fileInput.addEventListener('change', () => {
    handleFile(fileInput.files && fileInput.files[0]);
    fileInput.value = '';
  });
  pickZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    pickZone.classList.add('is-drag');
  });
  pickZone.addEventListener('dragleave', () => pickZone.classList.remove('is-drag'));
  pickZone.addEventListener('drop', (e) => {
    e.preventDefault();
    pickZone.classList.remove('is-drag');
    if (busy) return;
    const f = e.dataTransfer?.files?.[0];
    if (f) handleFile(f);
  });

  // 提交
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    showError('');
    if (!pickedFile) {
      showError('先选一张照片吧 ✦');
      return;
    }
    const priv = isPrivate();
    let passcode = '';
    if (priv && !alreadyUnlocked) {
      passcode = passInput.value.trim();
      if (passcode.length < CFG.passcodeMin) {
        showError(`提取口令至少 ${CFG.passcodeMin} 位（也可以先用拼音或一句话，好记就行）`);
        passInput.focus();
        return;
      }
    }

    busy = true;
    setBusy(submitBtn, true, '正在压缩照片…');
    progressBar.classList.add('is-shown');
    const bar = progressBar.querySelector('i');
    const label = () => submitBtn.querySelector('.btn-label');
    try {
      const row = await uploadPhoto({
        file: pickedFile,
        nickname: nickInput.value,
        blessing: blessInput.value,
        isPublic: !priv,
        passcode,
        onProgress: (pct, text) => {
          bar.style.width = `${Math.max(6, Math.min(100, pct))}%`;
          if (label() && text) label().textContent = text;
        },
      });
      bar.style.width = '100%';
      ov.close();
      onDone?.(row?.id || null, { isPublic: !priv });
    } catch (err) {
      console.warn('[upload]', err);
      showError(friendlyError(err));
      progressBar.classList.remove('is-shown');
      setBusy(submitBtn, false, null);
      busy = false;
    }
  });

  return ov;
}
