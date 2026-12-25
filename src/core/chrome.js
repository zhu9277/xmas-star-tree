// 每个页面共用的"外壳"：顶栏菜单高亮、页脚、右上角口令/音乐按钮
import { store } from './store.js';
import { openVaultPanel, promptPasscode } from '../ui/passcode.js';
import { music } from '../ui/music.js';
import { toast } from '../ui/toast.js';

const FOOTER_HTML = `
  <p class="footer-title">圣诞星光树</p>
  <p class="footer-line">把回忆，藏进一树星光。 · 2026</p>
  <p class="footer-tip">
    点右上角 <span class="inline-star">✦</span> 输入口令，查看和管理你传过的全部照片
    <span id="mode-badge" class="mode-badge" hidden>本地演示模式</span>
  </p>
`;

export function initChrome(page) {
  // 菜单高亮
  document.querySelectorAll('.mainnav a').forEach((a) => {
    const active = a.dataset.nav === page;
    a.classList.toggle('is-active', active);
    if (active) a.setAttribute('aria-current', 'page');
  });
  document.body.dataset.page = page;

  // 页脚
  const footer = document.getElementById('site-footer');
  if (footer) footer.innerHTML = FOOTER_HTML;

  // 口令 / 我的照片
  const vaultBtn = document.getElementById('vault-btn');
  const updateVaultBtn = (st) => {
    if (!vaultBtn) return;
    vaultBtn.classList.toggle('is-unlocked', !!st.unlocked);
    vaultBtn.title = st.unlocked ? '已解锁 · 管理我的照片' : '输入口令 · 我的照片';
    vaultBtn.setAttribute('aria-label', st.unlocked ? '管理我的照片' : '输入口令，管理我的照片');
  };
  vaultBtn?.addEventListener('click', () => {
    if (store.state.unlocked) openVaultPanel();
    else promptPasscode({ onSuccess: () => openVaultPanel() });
  });

  // 背景音乐
  const musicBtn = document.getElementById('music-btn');
  const updateMusicBtn = () => {
    if (!musicBtn) return;
    musicBtn.classList.toggle('is-playing', music.playing);
    musicBtn.classList.toggle('is-muted', !music.playing);
    musicBtn.setAttribute('aria-pressed', music.playing ? 'true' : 'false');
  };
  musicBtn?.addEventListener('click', async () => {
    if (!music.supported) {
      toast('当前浏览器不支持播放合成音乐', { type: 'error' });
      return;
    }
    if (music.playing) {
      music.stop();
      store.setMusicWanted(false);
    } else {
      await music.start();
      store.setMusicWanted(true);
    }
    updateMusicBtn();
  });
  updateMusicBtn();

  if (store.state.musicWanted && music.supported) {
    const cleanup = () => {
      window.removeEventListener('pointerdown', arm);
      window.removeEventListener('keydown', arm);
      window.removeEventListener('touchstart', arm);
    };
    const arm = async (ev) => {
      if (ev.target?.closest?.('#music-btn')) return; // 点音乐按钮交给按钮自己处理
      cleanup();
      if (store.state.musicWanted && !music.playing) {
        try {
          await music.start();
        } catch {
          /* ignore */
        }
        updateMusicBtn();
      }
    };
    window.addEventListener('pointerdown', arm, { passive: true });
    window.addEventListener('keydown', arm);
    window.addEventListener('touchstart', arm, { passive: true });
  }

  // 演示模式角标
  store.on((st) => {
    updateVaultBtn(st);
    const badge = document.getElementById('mode-badge');
    if (badge) badge.hidden = !(st.ready && st.mode === 'local');
  });
  updateVaultBtn(store.state);
}
