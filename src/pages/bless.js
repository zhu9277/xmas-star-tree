// 祝福墙页：所有公开且写了祝福的照片，按祝福展示
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/components.css';

import { store } from '../core/store.js';
import { initChrome } from '../core/chrome.js';
import { initData, friendlyError } from '../data/service.js';
import { initSky } from './sky.js';
import { blessItem } from '../ui/cards.js';
import { openLightbox } from '../ui/lightbox.js';
import { toast } from '../ui/toast.js';

initChrome('bless');
initSky(document.getElementById('sky'));

const grid = document.getElementById('bless-grid');
const empty = document.getElementById('bless-empty');
const count = document.getElementById('bless-count');
const open = (id) => openLightbox(id);

function render(photos) {
  const list = photos.filter((p) => p.isPublic && (p.blessing || '').trim().length > 0);
  if (count) count.textContent = list.length ? `共 ${list.length} 句祝福` : '';
  if (!grid || !empty) return;
  if (list.length === 0) {
    grid.replaceChildren();
    grid.hidden = true;
    empty.hidden = false;
    return;
  }
  grid.hidden = false;
  empty.hidden = true;
  grid.replaceChildren(...list.map((p, i) => blessItem(p, i, open)));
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
    console.error('[bless]', e);
    toast(friendlyError(e), { type: 'error', duration: 6000 });
  }
  render(store.state.photos);
})();
