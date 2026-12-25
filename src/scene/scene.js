// TreeView：把画布场景（FirScene）+ 闪烁星空 + 命中/悬停提示 组装成一个页面级控制器
// 两种模式：
//  - scroll: 滚动驱动（tree.html 从头长成；index.html 封面从星尘长成），p0 → p1 随滚动进度插值
//  - 静态: 给定 p（不滚动时展示长成的树）
import { computeLayout } from './geometry.js';
import { FirScene } from './firScene.js';
import { createStarfield, resizeStarfield, drawStarfield } from './starfield.js';
import { clamp } from '../core/utils.js';

export class TreeView {
  constructor({ canvas, scroll = false, hero = false, fixedP = null, debugP = null, p0 = 0.14, p1 = 1, onPhotoClick = null }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.scroll = scroll;
    this.hero = hero;
    this.fixedP = fixedP;
    this.debugP = debugP;
    this.onPhotoClick = onPhotoClick;
    this.p0 = p0;
    this.p1 = p1;

    this.layout = null;
    this.fir = null;
    this.sf = null;
    this.p = fixedP ?? (scroll ? p0 : 0.985);
    this.pTarget = this.p;
    this.sceneAlpha = 1;
    this.scrollRatio = 0;
    this.t = 0;
    this._last = 0;
    this._photos = [];
    this._frameCbs = new Set();
    this._resizeCbs = new Set();
    this.pointer = { x: -9999, y: -9999, active: false };
    this._down = null;

    // 悬停提示小标签
    this.tip = document.createElement('div');
    this.tip.className = 'scene-tip';
    this.tip.hidden = true;
    document.body.append(this.tip);

    this._bindPointer();
    this._handleResize = this._resize.bind(this);
    window.addEventListener('resize', this._handleResize);
    window.addEventListener('orientationchange', this._handleResize);
    this._resize();

    this._loop = this._loop.bind(this);
    requestAnimationFrame((ts) => {
      this._last = ts;
      requestAnimationFrame(this._loop);
    });
  }

  onFrame(fn) {
    this._frameCbs.add(fn);
    return () => this._frameCbs.delete(fn);
  }
  onResize(fn) {
    this._resizeCbs.add(fn);
    return () => this._resizeCbs.delete(fn);
  }

  setPhotos(photos, opts = {}) {
    this._photos = photos || [];
    this.fir?.setPhotos(this._photos, opts);
  }

  _bindPointer() {
    const cv = this.canvas;
    cv.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
      this.pointer.active = true;
    });
    cv.addEventListener('pointerleave', () => {
      this.pointer.active = false;
    });
    cv.addEventListener('pointerdown', (e) => {
      this._down = { x: e.clientX, y: e.clientY, t: performance.now() };
    });
    cv.addEventListener('pointercancel', () => {
      this._down = null;
    });
    cv.addEventListener('pointerup', (e) => {
      const d = this._down;
      this._down = null;
      if (!d) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 9) return;
      if (performance.now() - d.t > 800) return;
      const hit = this.fir?.hitTest(e.clientX, e.clientY);
      if (hit) this.onPhotoClick?.(hit.photo);
    });
  }

  _resize() {
    const vw = Math.max(300, window.innerWidth);
    const vh = Math.max(420, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.vw = vw;
    this.vh = vh;
    this.layout = computeLayout(vw, vh, { hero: this.hero });
    this.canvas.width = Math.round(vw * dpr);
    this.canvas.height = Math.round(vh * dpr);
    if (!this.sf) this.sf = createStarfield(vw, vh);
    else resizeStarfield(this.sf, vw, vh);
    this.fir = new FirScene(this.layout, dpr);
    if (this._photos.length) this.fir.setPhotos(this._photos);
    for (const fn of this._resizeCbs) fn(this.layout);
  }

  _loop(ts) {
    const dt = Math.min(0.05, Math.max(0.001, (ts - this._last) / 1000));
    this._last = ts;
    this.t += dt;
    const t = this.t;
    const L = this.layout;
    const vh = L.vh;

    if (this.debugP != null) {
      this.pTarget = this.debugP;
    } else if (this.scroll) {
      const max = Math.max(1, document.documentElement.scrollHeight - vh);
      this.scrollRatio = clamp(window.scrollY / max, 0, 1);
      this.pTarget = this.p0 + this.scrollRatio * (this.p1 - this.p0);
    } else {
      this.pTarget = this.fixedP ?? 0.985;
    }

    const k = 1 - Math.exp(-dt * (this.debugP != null ? 30 : 6.5));
    this.p += (this.pTarget - this.p) * k;

    const ctx = this.ctx;
    const fir = this.fir;
    fir.pointer = this.pointer;

    // 1. 静态夜空（不透明底图）
    fir.paintSky(ctx);

    // 2. 闪烁星星 + 偶尔流星（在树后面）
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    drawStarfield(ctx, this.sf, t, dt, this.vw, this.vh);
    ctx.restore();

    // 3. 树 / 灯带 / 照片挂饰 / 礼盒 / 飘雪
    fir.paintRest(ctx, { t, p: this.p, sceneAlpha: this.sceneAlpha });

    // 4. 底部暗角（让树底提示更清楚）
    if (this.scroll) {
      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      const vg = ctx.createLinearGradient(0, vh * 0.8, 0, vh);
      vg.addColorStop(0, 'rgba(3,5,12,0)');
      vg.addColorStop(1, 'rgba(3,5,12,0.55)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, vh * 0.8, this.vw, vh * 0.2);
      ctx.restore();
    }

    // 5. 悬停提示（昵称标签 + 手型光标）
    this._updateTip(fir);

    for (const fn of this._frameCbs) {
      fn({ p: this.p, layout: L, t, dt, scrollRatio: this.scrollRatio });
    }
    requestAnimationFrame(this._loop);
  }

  _updateTip(fir) {
    const id = fir.hoverId;
    let hover = null;
    if (id && fir.hits) {
      hover = fir.hits.find((h) => h.photo.id === id) || null;
    }
    if (hover && this.pointer.active) {
      const p = hover.photo;
      const nick = p.nickname || '匿名';
      const text = p.isPublic ? nick : `${nick} · 私密，输入口令才看得到`;
      if (this.tip.textContent !== text) this.tip.textContent = text;
      this.tip.hidden = false;
      this.tip.style.transform = `translate3d(${hover.sx.toFixed(1)}px, ${(hover.sy + hover.sr + 12).toFixed(1)}px, 0) translateX(-50%)`;
      if (this.canvas.style.cursor !== 'pointer') this.canvas.style.cursor = 'pointer';
    } else {
      if (!this.tip.hidden) this.tip.hidden = true;
      if (this.canvas.style.cursor) this.canvas.style.cursor = '';
    }
  }
}
