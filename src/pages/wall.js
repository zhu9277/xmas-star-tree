// 照片墙页：所有公开照片的独立页面
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/components.css';

import { store } from '../core/store.js';
import { initChrome } from '../core/chrome.js';
import { initData, friendlyError } from '../data/service.js';
import { initSky } from './sky.js';
import { photoCard } from '../ui/cards.js';
import { openLightbox } from '../ui/lightbox.js';
import { toast } from '../ui/toast.js';

initChrome('wall');
initSky(document.getElementById('sky'));

const grid = document.getElementById('wall-grid');
const empty = document.getElementById('wall-empty');
const count = document.getElementById('wall-count');
const open = (id) => openLightbox(id);

function render(photos) {
  const pub = photos.filter((p) => p.isPublic);
  if (count) count.textContent = pub.length ? `共 ${pub.length} 颗星` : '';
  if (!grid || !empty) return;
  if (pub.length === 0) {
    grid.replaceChildren();
    grid.hidden = true;
    empty.hidden = false;
    return;
  }
  grid.hidden = false;
  empty.hidden = true;
  grid.replaceChildren(...pub.map((p, i) => photoCard(p, i, open)));
}

let lastPhotos = null;
store.on((st) => {
  if (st.photos !== lastPhotos) {
    lastPhotos = st.photos;
    render(st.photos);
  }
});

(async () => {
  try {
    await initData();
  } catch (e) {
    console.error('[wall]', e);
    toast(friendlyError(e), { type: 'error', duration: 6000 });
  }
  render(store.state.photos);
})();
