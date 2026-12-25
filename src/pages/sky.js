// 内容页（照片墙 / 祝福墙）的轻量星空背景：闪烁星 + 流星 + 飘雪
import { createStarfield, resizeStarfield, drawStarfield, updateSnow, drawSnow } from '../scene/starfield.js';

export function initSky(canvas) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let vw = 1;
  let vh = 1;
  let dpr = 1;
  let sf = null;
  let t = 0;
  let last = 0;

  const resize = () => {
    vw = window.innerWidth;
    vh = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    if (!sf) sf = createStarfield(vw, vh);
    else resizeStarfield(sf, vw, vh);
  };
  resize();
  window.addEventListener('resize', resize);

  const loop = (ts) => {
    const dt = Math.min(0.05, Math.max(0.001, (ts - last) / 1000 || 0.016));
    last = ts;
    t += dt;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);
    drawStarfield(ctx, sf, t, dt, vw, vh);
    updateSnow(sf, dt, t, vw, vh);
    drawSnow(ctx, sf, vw, vh, 0.8);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame((ts) => {
    last = ts;
    requestAnimationFrame(loop);
  });
}
