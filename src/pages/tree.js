// 圣诞树页：滚动（手机上手指上滑）驱动星尘聚成树 → 长成后出现发光 ＋ 与提示
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/components.css';

import { store } from '../core/store.js';
import { initChrome } from '../core/chrome.js';
import { initData, friendlyError } from '../data/service.js';
import { TreeView } from '../scene/scene.js';
import { openLightbox } from '../ui/lightbox.js';
import { openUploadPanel } from '../ui/uploadPanel.js';
import { toast } from '../ui/toast.js';
import { clamp } from '../core/utils.js';

initChrome('tree');

const params = new URLSearchParams(location.search);
const debugP = params.has('p') ? clamp(parseFloat(params.get('p')) || 0, 0, 1) : null;
const wantUpload = params.has('upload');
const isDebug = debugP != null;

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
if (!wantUpload && !isDebug) window.scrollTo(0, 0);

const view = new TreeView({
  canvas: document.getElementById('scene'),
  scroll: true,
  hero: false,
  debugP,
  onPhotoClick: (photo) => openLightbox(photo.id),
});

const fab = document.getElementById('upload-fab');
const intro = document.getElementById('tree-intro');
const caption = document.getElementById('tree-caption');

fab.hidden = false;
fab.classList.add('is-hidden');
fab.tabIndex = -1;
let fabShown = false;

view.onFrame(({ p, layout: L, scrollRatio }) => {
  const x = L.cx + L.halfW * (L.desktop ? 0.98 : 0.9);
  const y = L.cy - L.H * (L.desktop ? 0.1 : 0.06);
  fab.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;

  const show = p > 0.93 && (isDebug || scrollRatio > 0.86);
  if (show !== fabShown) {
    fabShown = show;
    fab.classList.toggle('is-hidden', !show);
    fab.tabIndex = show ? 0 : -1;
  }
  if (intro) {
    const o = isDebug ? 0 : 1 - clamp(scrollRatio / 0.16, 0, 1);
    intro.style.opacity = o.toFixed(3);
    intro.style.pointerEvents = o < 0.25 ? 'none' : '';
  }
  caption?.classList.toggle('is-shown', isDebug ? p > 0.9 : p > 0.985);
});

let lastPhotos = null;
store.on((st) => {
  if (st.photos !== lastPhotos) {
    lastPhotos = st.photos;
    view.setPhotos(st.photos);
  }
});

const openUpload = () =>
  openUploadPanel({
    onDone: (id, meta) => {
      view.setPhotos(store.state.photos, { newId: id || null });
      toast(meta && meta.isPublic === false ? '已挂上树 · 只有输对口令才看得到原图 ✦' : '已挂上圣诞树，亮起来啦 ✦');
    },
  });

fab.addEventListener('click', openUpload);

(async () => {
  try {
    await initData();
  } catch (e) {
    console.error('[tree]', e);
    toast(friendlyError(e), { type: 'error', duration: 6000 });
  }
  view.setPhotos(store.state.photos);

  // 从封面点「点亮我的照片」过来：直接把树滚到长成状态，并弹出上传面板
  if (wantUpload) {
    setTimeout(() => {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
      openUpload();
    }, 480);
  }
})();
