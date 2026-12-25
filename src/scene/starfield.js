// 星空与飘雪（canvas 背景层）
import { mulberry32 } from '../core/utils.js';

export function resizeStarfield(sf, vw, vh) {
  sf.vw = vw;
  sf.vh = vh;
  const rnd = mulberry32(20261225);

  // 星星
  const n = Math.round(Math.min(300, Math.max(110, (vw * vh) / 7000)));
  sf.stars = [];
  for (let i = 0; i < n; i++) {
    const big = rnd() > 0.94;
    const tint = rnd();
    sf.stars.push({
      x: rnd() * vw,
      y: rnd() * vh,
      r: big ? 1.4 + rnd() * 1.2 : 0.35 + rnd() * 1.0,
      a: 0.3 + rnd() * 0.62,
      sp: 0.5 + rnd() * 2.4,
      ph: rnd() * Math.PI * 2,
      color: tint < 0.68 ? '255,246,230' : tint < 0.9 ? '206,224,255' : '255,216,160',
      big,
    });
  }

  // 飘雪
  const sn = Math.round(Math.min(76, Math.max(30, (vw * vh) / 17000)));
  sf.snow = [];
  for (let i = 0; i < sn; i++) {
    sf.snow.push({
      x: rnd() * vw,
      y: rnd() * vh,
      r: 0.9 + rnd() * 2.3,
      vy: 14 + rnd() * 28,
      drift: 8 + rnd() * 18,
      ph: rnd() * Math.PI * 2,
      sp: 0.4 + rnd() * 0.8,
      a: 0.22 + rnd() * 0.5,
    });
  }

  // 淡淡的星云色块
  sf.nebula = [];
  const hues = [
    [56, 74, 160],
    [104, 70, 168],
    [34, 96, 150],
    [150, 96, 54],
  ];
  for (let i = 0; i < 4; i++) {
    const c = hues[i];
    sf.nebula.push({
      x: rnd(),
      y: rnd(),
      r: 0.28 + rnd() * 0.3,
      color: `${c[0]},${c[1]},${c[2]}`,
      a: 0.06 + rnd() * 0.05,
    });
  }

  sf.nextShoot = 3;
  sf.shoot = null;
}

export function createStarfield(vw, vh) {
  const sf = { vw, vh };
  resizeStarfield(sf, vw, vh);
  return sf;
}

export function drawStarfield(ctx, sf, t, dt, w, h) {
  // 星云
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const nb of sf.nebula) {
    const x = nb.x * w;
    const y = nb.y * h;
    const r = nb.r * Math.max(w, h);
    const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${nb.color},${nb.a})`);
    gr.addColorStop(1, `rgba(${nb.color},0)`);
    ctx.fillStyle = gr;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.restore();

  // 星星
  for (const s of sf.stars) {
    const tw = 0.5 + 0.5 * Math.sin(t * s.sp + s.ph);
    const alpha = s.a * (0.42 + 0.58 * tw);
    if (s.big) {
      // 十字星芒
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = `rgba(${s.color},1)`;
      ctx.beginPath();
      ctx.arc(0, 0, s.r * 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = alpha * 0.55;
      const len = s.r * (3.6 + 1.6 * tw);
      ctx.strokeStyle = `rgba(${s.color},1)`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-len, 0);
      ctx.lineTo(len, 0);
      ctx.moveTo(0, -len);
      ctx.lineTo(0, len);
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.fillStyle = `rgba(${s.color},${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 偶尔划过的流星
  if (!sf.shoot) {
    if (t > sf.nextShoot) {
      const fromLeft = Math.random() > 0.35;
      sf.shoot = {
        x: (fromLeft ? 0.08 + Math.random() * 0.4 : 0.5 + Math.random() * 0.4) * w,
        y: (0.04 + Math.random() * 0.24) * h,
        vx: (fromLeft ? 1 : -0.6) * (420 + Math.random() * 240),
        vy: 180 + Math.random() * 120,
        life: 0.85 + Math.random() * 0.4,
        age: 0,
      };
    }
  } else {
    const sh = sf.shoot;
    sh.x += sh.vx * dt;
    sh.y += sh.vy * dt;
    sh.age += dt;
    const k = 1 - sh.age / sh.life;
    if (k <= 0) {
      sf.shoot = null;
      sf.nextShoot = t + 5 + Math.random() * 6;
    } else {
      const tail = 0.11;
      const tx = sh.x - sh.vx * tail;
      const ty = sh.y - sh.vy * tail;
      const gr = ctx.createLinearGradient(sh.x, sh.y, tx, ty);
      gr.addColorStop(0, `rgba(255,244,220,${0.9 * k})`);
      gr.addColorStop(1, 'rgba(255,244,220,0)');
      ctx.strokeStyle = gr;
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sh.x, sh.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    }
  }
}

export function updateSnow(sf, dt, t, w, h) {
  for (const f of sf.snow) {
    f.y += f.vy * dt;
    f.x += Math.sin(t * f.sp + f.ph) * f.drift * dt + 4 * dt;
    if (f.y > h + 6) {
      f.y = -6;
      f.x = Math.random() * w;
    }
    if (f.x > w + 6) f.x = -6;
  }
}

export function drawSnow(ctx, sf, w, h, alpha = 1) {
  for (const f of sf.snow) {
    ctx.fillStyle = `rgba(236,242,255,${(f.a * alpha).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
    ctx.fill();
  }
}
