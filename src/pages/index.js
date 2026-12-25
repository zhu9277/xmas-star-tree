// 封面页：左侧文案（固定）+ 右侧（手机上为下方）的圣诞树；
// 进页面就是一棵完整发光的圣诞树，向下滑动 / 手指上滑 → 余下的照片星星从树上逐个亮起；点星星可直接看大图
import '../styles/base.css';
import '../styles/hero.css';
import '../styles/components.css';

import { store } from '../core/store.js';
import { initChrome } from '../core/chrome.js';
import { initData, friendlyError } from '../data/service.js';
import { TreeView } from '../scene/scene.js';
import { openLightbox } from '../ui/lightbox.js';
import { toast } from '../ui/toast.js';
import { clamp } from '../core/utils.js';

initChrome('index');

const params = new URLSearchParams(location.search);
const debugP = params.has('p') ? clamp(parseFloat(params.get('p')) || 0.985, 0.14, 1) : null;

// 每次进封面都回到顶部（不恢复上次滚到的位置）
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
if (debugP == null) window.scrollTo(0, 0);

const view = new TreeView({
  canvas: document.getElementById('scene'),
  scroll: true,
  hero: true,
  p0: 0.82, // 初始：整棵树、灯带、树顶星都已亮起，约六成照片星星在树上
  p1: 0.985, // 滑到底：余下的照片星星全部亮起、星光最盛
  debugP,
  onPhotoClick: (photo) => openLightbox(photo.id),
});

const hint = document.getElementById('hero-hint');
if (debugP != null && hint) hint.style.opacity = '0';
view.onFrame(({ scrollRatio }) => {
  if (!hint || debugP != null) return;
  const o = 1 - clamp(scrollRatio / 0.1, 0, 1);
  hint.style.opacity = o.toFixed(3);
});

let lastPhotos = null;
store.on((st) => {
  if (st.photos !== lastPhotos) {
    lastPhotos = st.photos;
    view.setPhotos(st.photos);
  }
});

(async () => {
  try {
    await initData();
  } catch (e) {
    console.error('[index]', e);
    toast(friendlyError(e), { type: 'error', duration: 6000 });
  }
  view.setPhotos(store.state.photos);
})();
