// 高质感主场景：蓝调夜空 + 银蓝色针叶圣诞树（逐针生长）+ 冰蓝/暖金两圈光带 + 金框照片挂饰 + 雪地礼盒 + 树顶金星 + 飘雪
// 画法参考雪夜冷杉的渲染思路（分层渐变、逐笔针叶、深度前后遮挡），并改成「滚动驱动 + 照片当挂饰」
import { clamp, smoothstep, easeOutCubic, mulberry32, seedFrom } from '../core/utils.js';

const TAU = Math.PI * 2;
const CROWN_Y = 104;
const FOOT = 545;
const CENTER_Y = 324.5;
const SPAN = 441;
const MIN_X = -218;
const MAX_X = 218;
const MIN_Y = 40;
const MAX_Y = 604;
const REGION_W = MAX_X - MIN_X;
const REGION_H = MAX_Y - MIN_Y;

const sm = (x) => smoothstep(0, 1, x);
const rgba = (r, g, b, a) => `rgba(${r},${g},${b},${Math.max(0, a).toFixed(4)})`;

function surface(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

function wash(c, x, y, r, stops, rx = 1, ry = 1) {
  c.save();
  c.translate(x, y);
  c.scale(rx, ry);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  for (const [k, col] of stops) g.addColorStop(k, col);
  c.fillStyle = g;
  c.fillRect(-r, -r, 2 * r, 2 * r);
  c.restore();
}

function path(c, pts, col, width = 1, close = false) {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  if (close) c.closePath();
  if (col) {
    c.strokeStyle = col;
    c.lineWidth = width;
    c.stroke();
  }
}

function polygon(c, pts, col) {
  path(c, pts, null, 1, true);
  c.fillStyle = col;
  c.fill();
}

function flare(c, x, y, r, col) {
  c.save();
  c.translate(x, y);
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(0, -r);
  c.quadraticCurveTo(r * 0.06, -r * 0.08, r * 0.72, 0);
  c.quadraticCurveTo(r * 0.07, r * 0.06, 0, r);
  c.quadraticCurveTo(-r * 0.05, r * 0.08, -r * 0.72, 0);
  c.quadraticCurveTo(-r * 0.06, -r * 0.07, 0, -r);
  c.fill();
  c.restore();
}

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.lineTo(x + w - r, y);
  c.quadraticCurveTo(x + w, y, x + w, y + r);
  c.lineTo(x + w, y + h - r);
  c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  c.lineTo(x + r, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - r);
  c.lineTo(x, y + r);
  c.quadraticCurveTo(x, y, x + r, y);
  c.closePath();
}

// ────────────────────── 光带（螺旋缠绕树身的两条灯带） ──────────────────────
function drawRibbon(c, points, strand, front, progress) {
  let chain = [];
  const flush = () => {
    if (chain.length > 1) {
      const pts = chain.map((p) => [p.x, p.y]);
      const gold = strand === 1;
      const op = front ? 1 : 0.35;
      const layers = gold
        ? [
            [3, 'rgba(240,195,132,.15)'],
            [1, 'rgba(249,216,163,.74)'],
            [0.4, '#fff1c5'],
          ]
        : [
            [12, 'rgba(128,187,255,.048)'],
            [7, 'rgba(149,201,255,.12)'],
            [3.3, 'rgba(179,225,255,.64)'],
            [1.4, '#efffff'],
          ];
      for (const [w, col] of layers) {
        c.globalAlpha = op;
        path(c, pts, col, w);
      }
      c.globalAlpha = 1;
      for (let j = 2; j < chain.length; j += 7) {
        const p = chain[j];
        c.fillStyle = gold ? '#ffeabc' : '#f2ffff';
        c.fillRect(p.x - 0.5, p.y - 0.6, 1.15, 1.2);
      }
    }
    chain = [];
  };
  for (const p of points) {
    if (p.u < 1 - progress || p.front !== front) {
      if (chain.length) flush();
    } else chain.push(p);
  }
  if (chain.length) flush();
}

// ────────────────────── 礼物盒 ──────────────────────
function drawGift(c, [x, y, w, h, k, mat]) {
  const palette = {
    navy: ['#22395c', '#132942', '#496484', '#dac99e'],
    white: ['#cbd0d4', '#828c9d', '#ebedf1', '#b59966'],
    pale: ['#63809c', '#405a78', '#a5b8c8', '#e3d6af'],
  }[mat];
  const v = k * 0.45;
  wash(c, x + w * 0.5, y + 1, w, [[0, '#050d2080'], [1, '#07132a00']], 1.3, 0.18);
  polygon(c, [[x, y - h], [x + w, y - h + 2], [x + w, y + 2], [x, y]], palette[0]);
  polygon(c, [[x + w, y - h + 2], [x + w + k, y - h - v], [x + w + k, y - v], [x + w, y + 2]], palette[1]);
  polygon(c, [[x, y - h], [x + k, y - h - v - 2], [x + w + k, y - h - v], [x + w, y - h + 2]], palette[2]);
  path(c, [[x, y - h], [x + w, y - h + 2], [x + w + k, y - h - v]], '#c5d0e590', 0.55);
  for (let i = 2; i < w; i += 3) path(c, [[x + i, y - h + (i / w) * 2], [x + i, y + (i / w) * 2]], '#a9bbd01c', 0.5);
  const a = x + w * 0.42;
  const r = w * 0.15;
  polygon(c, [[a, y - h + 0.8], [a + r, y - h + 1], [a + r, y + 1], [a, y + 0.7]], palette[3]);
  polygon(c, [[a, y - h + 0.8], [a + k, y - h - v - 1], [a + k + r, y - h - v - 1], [a + r, y - h + 1]], palette[3]);
  const knot = [a + k * 0.5 + r * 0.5, y - h - v * 0.5];
  for (const dir of [-1, 1]) {
    c.beginPath();
    c.moveTo(knot[0], knot[1]);
    c.bezierCurveTo(knot[0] + dir * 9, knot[1] - 9, knot[0] + dir * 11, knot[1] - 1, knot[0], knot[1]);
    c.strokeStyle = palette[3];
    c.lineWidth = 1.2;
    c.stroke();
  }
}

const PRESENTS = [
  [-188, 541, 25, 30, 12, 'navy'],
  [-166, 537, 18, 23, 10, 'white'],
  [-144, 550, 32, 24, 13, 'pale'],
  [-136, 563, 24, 33, 11, 'navy'],
  [-61, 566, 37, 17, 13, 'white'],
  [-21, 577, 19, 15, 10, 'pale'],
  [30, 566, 34, 28, 14, 'navy'],
  [31, 531, 20, 13, 9, 'white'],
  [92, 557, 18, 15, 7, 'pale'],
];

// ────────────────────── 树顶金星 ──────────────────────
function drawStar(c, x, y, t) {
  const r = 17;
  wash(c, x, y, 68, [
    [0, '#fffae6f5'],
    [0.16, '#ffe3a8bd'],
    [0.48, '#eabf7b42'],
    [1, '#edbf6f00'],
  ]);
  const verts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const k = i % 2 ? 0.48 : 1;
    verts.push([x + Math.cos(a) * r * k, y + Math.sin(a) * r * k]);
  }
  for (let i = 0; i < 10; i++) polygon(c, [[x, y], verts[i], verts[(i + 1) % 10]], i % 2 ? '#ffe8a8' : '#fff8da');
  // 缓慢旋转的细星芒
  for (let i = 0; i < 9; i++) {
    const a = i * 0.72 + 0.13 + t * 0.1;
    const len = 26 + (i % 3) * 15 + Math.sin(t * 1.3 + i) * 3;
    path(c, [[x + Math.cos(a) * 14, y + Math.sin(a) * 14], [x + Math.cos(a) * len, y + Math.sin(a) * len]], '#fff0be64', 0.65);
  }
  // 横向镜头光斑
  const g = c.createLinearGradient(x - 220, y, x + 220, y);
  g.addColorStop(0, '#d7edff00');
  g.addColorStop(0.47, '#ddefff44');
  g.addColorStop(0.5, '#fff8d7be');
  g.addColorStop(1, '#d7edff00');
  c.fillStyle = g;
  c.fillRect(x - 220, y, 440, 0.8);
}

// ────────────────────── 照片挂饰贴图 ──────────────────────
function imageCover(c, img, cx, cy, size, blurPx = 0) {
  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;
  const sc = Math.max(size / iw, size / ih);
  const dw = iw * sc;
  const dh = ih * sc;
  if (blurPx > 0 && 'filter' in c) c.filter = `blur(${blurPx.toFixed(1)}px)`;
  c.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
  if (blurPx > 0 && 'filter' in c) c.filter = 'none';
}

function lockBadge(c, x, y, br) {
  c.save();
  c.beginPath();
  c.arc(x, y, br, 0, TAU);
  c.fillStyle = 'rgba(8,9,18,.88)';
  c.fill();
  c.strokeStyle = 'rgba(255,220,150,.7)';
  c.lineWidth = Math.max(0.7, br * 0.11);
  c.stroke();
  // 锁身
  c.fillStyle = '#ffe2ad';
  roundRect(c, x - br * 0.42, y - br * 0.08, br * 0.84, br * 0.56, br * 0.12);
  c.fill();
  // 锁梁
  c.strokeStyle = '#ffe2ad';
  c.lineWidth = br * 0.16;
  c.lineCap = 'round';
  c.beginPath();
  c.arc(x, y - br * 0.1, br * 0.26, Math.PI, TAU);
  c.stroke();
  c.restore();
}

/** 五角星路径（尖角朝上，rot=-90°），外半径 R，内半径比 inner */
function starPath(c, cx, cy, R, inner = 0.46, rot = -Math.PI / 2) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot + (i * Math.PI) / 5;
    const rr = (i % 2 ? inner : 1) * R;
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.closePath();
}

/** 生成一枚金框星星照片挂饰的贴图（局部坐标单位 → 贴图像素） */
function buildOrnamentSprite(img, r, isBlur, q) {
  const starR = r * 1.15; // 星星外半径
  const rim = Math.max(2.1, r * 0.15); // 金边宽度
  const halfW = starR * 0.955 + rim; // 星形最宽处（cos18°≈0.951）
  const loopR = Math.max(1.4, r * 0.12);
  const capH = Math.max(2.4, r * 0.27);
  const topPad = 1.5;
  const capTop = topPad + loopR * 2 - 0.5;
  const cy = capTop + capH * 0.72 + starR; // 顶角伸进挂帽一点
  const cx = halfW + 3;
  const w = cx * 2;
  const h = cy + starR * 0.985 + 2;

  const cv = surface(Math.ceil(w * q), Math.ceil(h * q));
  const c = cv.getContext('2d');
  c.scale(q, q);

  // 挂环
  c.strokeStyle = 'rgba(226,210,176,.92)';
  c.lineWidth = Math.max(0.85, r * 0.05);
  c.beginPath();
  c.arc(cx, topPad + loopR, loopR, 0, TAU);
  c.stroke();

  // 金属挂帽
  const capW = r * 0.46;
  const capGrad = c.createLinearGradient(cx - capW / 2, 0, cx + capW / 2, 0);
  capGrad.addColorStop(0, '#8a6428');
  capGrad.addColorStop(0.35, '#ffeec2');
  capGrad.addColorStop(0.65, '#e3b46a');
  capGrad.addColorStop(1, '#6e4c1c');
  c.fillStyle = capGrad;
  roundRect(c, cx - capW / 2, capTop, capW, capH, capH * 0.32);
  c.fill();

  // 外层金色五角星（金属渐变，亮金）
  const gold = c.createLinearGradient(cx - starR, cy - starR, cx + starR * 0.9, cy + starR);
  gold.addColorStop(0, '#ffffff');
  gold.addColorStop(0.22, '#fff5d8');
  gold.addColorStop(0.46, '#ffe3a4');
  gold.addColorStop(0.72, '#f0b866');
  gold.addColorStop(1, '#b07c38');
  starPath(c, cx, cy, starR, 0.47);
  c.fillStyle = gold;
  c.fill();
  c.lineJoin = 'round';
  c.strokeStyle = 'rgba(255,236,190,.9)';
  c.lineWidth = Math.max(0.6, rim * 0.22);
  c.stroke();

  // 照片（星形裁切）
  const Rin = Math.max(2, starR - rim);
  c.save();
  starPath(c, cx, cy, Rin, 0.47);
  c.clip();
  c.fillStyle = '#0a1224';
  c.fillRect(cx - Rin, cy - Rin, Rin * 2, Rin * 2);
  imageCover(c, img, cx, cy, Rin * 2.08, isBlur ? Math.max(1.8, r * 0.16) : 0);
  // 提亮照片：叠一层暖白光 + 更强的左上高光，让星星在夜里亮起来
  c.fillStyle = isBlur ? 'rgba(20,28,52,.42)' : 'rgba(255,246,226,.12)';
  c.fillRect(cx - Rin, cy - Rin, Rin * 2, Rin * 2);
  // 内沿暗影，让照片有嵌进金框的凹陷感
  starPath(c, cx, cy, Rin, 0.47);
  c.strokeStyle = 'rgba(20,10,0,.5)';
  c.lineWidth = Math.max(1.1, rim * 0.8);
  c.stroke();
  // 左上高光
  const gloss = c.createLinearGradient(cx - Rin * 0.8, cy - Rin, cx + Rin * 0.15, cy + Rin * 0.3);
  gloss.addColorStop(0, 'rgba(255,252,240,.46)');
  gloss.addColorStop(0.4, 'rgba(255,250,235,.12)');
  gloss.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = gloss;
  c.fillRect(cx - Rin, cy - Rin, Rin * 2, Rin * 2);
  if (isBlur) lockBadge(c, cx, cy + starR * 0.04, Math.max(3.6, starR * 0.34));
  c.restore();

  // 内圈金边描线（亮）+ 外圈高光
  starPath(c, cx, cy, Rin, 0.47);
  c.strokeStyle = 'rgba(255,248,224,.85)';
  c.lineWidth = Math.max(0.7, rim * 0.34);
  c.stroke();
  c.save();
  starPath(c, cx, cy, starR, 0.47);
  c.clip();
  const sheen = c.createLinearGradient(cx - starR, cy - starR, cx + starR * 0.2, cy + starR * 0.2);
  sheen.addColorStop(0, 'rgba(255,255,250,.95)');
  sheen.addColorStop(0.55, 'rgba(255,240,200,.28)');
  sheen.addColorStop(1, 'rgba(255,240,200,0)');
  c.strokeStyle = sheen;
  c.lineWidth = Math.max(1, rim * 0.8);
  starPath(c, cx, cy, starR - rim * 0.16, 0.47);
  c.stroke();
  c.restore();

  return { canvas: cv, w, h, ax: cx, ay: cy };
}

// ────────────────────── 主类 ──────────────────────
export class FirScene {
  constructor(layout, dpr) {
    this.L = layout;
    this.dpr = dpr;
    this.vw = layout.vw;
    this.vh = layout.vh;
    this.S = Math.min(layout.H / SPAN, layout.vw / 430);
    this.X = layout.cx;
    this.Y = layout.cy - CENTER_Y * this.S;
    this.time = 0;
    this.p = 0.14;
    this.tGrow = -1;
    this.sceneAlpha = 0;
    this.pointer = { x: 0, y: 0, active: false };
    this.hoverId = null;
    this.hits = [];
    this.ornMap = new Map();
    this._growTime = -1;
    this._buildBack();
    this._buildTree();
    this._buildDust();
    this._buildSnow();
  }

  // ── 静态夜空底图 ──
  _buildBack() {
    const { vw, vh, S, X, Y, dpr } = this;
    const back = surface(vw * dpr, vh * dpr);
    const c = back.getContext('2d');
    c.scale(dpr, dpr);
    const rnd = mulberry32(90212);
    const sky = c.createLinearGradient(0, 0, 0, vh);
    sky.addColorStop(0, '#02050d');
    sky.addColorStop(0.42, '#050c19');
    sky.addColorStop(0.8, '#0a1526');
    sky.addColorStop(1, '#060d19');
    c.fillStyle = sky;
    c.fillRect(0, 0, vw, vh);

    // 树后的冷蓝光晕
    wash(c, X, Y + S * 500, 380 * S, [
      [0, '#50729a88'],
      [0.38, '#354f7266'],
      [0.75, '#1c314834'],
      [1, '#192d4400'],
    ], 1.52, 0.74);

    // 星尘
    for (let i = 0; i < 2100; i++) {
      const x = rnd() * vw;
      const y = rnd() * vh;
      c.fillStyle = rgba(184, 216, 255, 0.055 + rnd() * 0.335);
      const r = (0.3 + rnd() * 1.3) * Math.max(0.55, S);
      c.fillRect(x, y, r, r);
    }
    // 光斑
    for (let i = 0; i < 46; i++) {
      const x = rnd() * vw;
      const y = rnd() * vh;
      const rad = (1 + rnd() * 8) * Math.max(0.6, S);
      wash(c, x, y, rad, [
        [0, '#bdcffe0e'],
        [0.8, '#cfdef015'],
        [0.94, '#c8d7f01b'],
        [1, '#bcd3ff00'],
      ]);
    }

    // 雪地
    c.save();
    c.translate(X, Y);
    c.scale(S, S);
    wash(c, 0, 552, 265, [
      [0, '#cbdbea94'],
      [0.34, '#8eaac36c'],
      [0.69, '#7189a52a'],
      [1, '#698db100'],
    ], 1, 0.25);
    for (let i = 0; i < 3600; i++) {
      const g = rnd() + rnd() + rnd() - 1.5;
      const g2 = rnd() + rnd() + rnd() - 1.5;
      const x = g * 180;
      const y = 554 + g2 * (24 + Math.abs(x) * 0.03);
      const r = 0.25 + rnd() * 1.15;
      c.fillStyle = rgba(202, 221, 243, (0.04 + rnd() * 0.36) * Math.exp(-Math.abs(x) / 200));
      c.fillRect(x, y, r * 1.8, r * 0.75);
    }
    c.restore();
    this.back = back;
  }

  // ── 树的全部几何：枝干 / 针叶笔触 / 灯带 / 闪点 / 金星 ──
  _buildTree() {
    const rnd = mulberry32(82361);
    const between = (a, b) => a + rnd() * (b - a);
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    const gauss = () => rnd() + rnd() + rnd() - 1.5;

    const needles = ['#edf7ff', '#b9d6f2', '#e0e5fb', '#a7b9db', '#fff8ed', '#c9e0eb', '#a0c1dc'];
    const branches = [];
    const glints = [];

    for (let tier = 0; tier < 26; tier++) {
      const u = (tier + 0.3) / 26;
      const half = 8 + 171 * Math.pow(u, 0.94);
      const y = CROWN_Y + u * (FOOT - CROWN_Y - 28);
      const n = 12 + Math.floor(u * 8);
      for (let j = 0; j < n; j++) {
        const a = (j / n) * TAU + tier * 2.399 + between(-0.1, 0.1);
        const radius = half * between(0.72, 1.08);
        const z = Math.sin(a) * radius;
        const x = Math.cos(a) * radius;
        const arm = { z, x, y, radius, drop: between(11, 27) + u * 17, shade: Math.sin(a) * 0.5 + 0.5, pts: [] };
        const num = Math.ceil(12 + radius * 0.37);
        for (let k = 0; k < num; k++) {
          const f = between(0.09, 1);
          const len = between(3, 9) * (1.2 - 0.44 * f) * (1 + 0.28 * u);
          const s = rnd() < 0.5 ? -1 : 1;
          const px = x * f + gauss() * 3.2;
          const py = y + arm.drop * Math.pow(f, 0.83) - 11 * Math.pow(f, 3) + z * f * 0.16 + gauss() * 2.9;
          const dx = Math.cos(a) * len * (0.2 + rnd() * 0.6) + s * len * 0.5;
          const dy = -len * between(0.48, 1.15);
          arm.pts.push({ f, px, py, dx, dy, h: rnd(), w: between(0.35, 0.9), col: pick(needles) });
          if (rnd() < 0.008) glints.push({ arm, f, x: px, y: py, r: between(0.9, 3.1), phase: between(0, TAU), spd: between(0.75, 1.8) });
        }
        branches.push(arm);
      }
    }
    branches.sort((a, b) => a.z - b.z);

    // 枝干上每根针叶 = 一笔一划，排好时间（越往树顶越晚长出）
    const strokes = [];
    const onBranch = (b, f) => [b.x * f, b.y + b.drop * Math.pow(f, 0.83) - 11 * Math.pow(f, 3) + b.z * f * 0.16];
    for (const b of branches) {
      const height = (FOOT - b.y) / (FOOT - CROWN_Y);
      b.birth = 0.22 + height * 1.18 + between(0, 1.3) + 0.3 * Math.sin(b.y * 0.04 + b.x * 0.016);
      b.duration = between(0.7, 1.32);
      const spine = rgba(162, 190, 211, 0.29 + 0.34 * b.shade);
      let prev = onBranch(b, 0);
      for (let i = 1; i <= 20; i++) {
        const f = i / 20;
        const next = onBranch(b, f);
        strokes.push({ time: b.birth + b.duration * f, kind: 'line', p: [...prev, ...next, spine, 0.72] });
        prev = next;
      }
      for (const n of b.pts) {
        const reach = b.birth + b.duration * n.f;
        const bud = reach + 0.08 + n.h * 0.18;
        const midX = n.px + n.dx * 0.46;
        const midY = n.py + n.dy * 0.46;
        const tipX = n.px + n.dx;
        const tipY = n.py + n.dy;
        const alpha = (0.28 + 0.57 * b.shade) * (0.57 + 0.43 * n.h);
        strokes.push({ time: bud, kind: 'line', p: [n.px, n.py, midX, midY, n.col, n.w, alpha] });
        strokes.push({ time: bud + 0.11, kind: 'line', p: [midX, midY, tipX, tipY, n.col, n.w, alpha] });
        if (n.h > 0.39) strokes.push({ time: bud + 0.28 + n.h * 0.14, kind: 'dot', p: [tipX, tipY, n.w * (b.z > 0 ? 1.17 : 0.78), n.col, alpha] });
        if (n.h > 0.83) strokes.push({ time: bud + 0.48, kind: 'dot', p: [n.px, n.py, n.w * 1.2, n.col, 0.92] });
        if (b.z > 0 && n.h > 0.946) strokes.push({ time: bud + 0.55, kind: 'star', p: [tipX, tipY, 2 + n.w * 2.4, '#f8fcff', 0.65] });
      }
    }
    strokes.sort((a, b) => a.time - b.time);
    this.strokes = strokes;
    this.cursor = 0;
    this.paintTime = -1;
    this.totalGrow = strokes.length ? strokes[strokes.length - 1].time + 0.2 : 4.4;

    // 离屏"生长板"：每帧只补画新增的针叶笔触
    const qp = clamp(this.S * this.dpr * 1.25, 1, 3);
    this.qp = qp;
    const plate = surface(REGION_W * qp, REGION_H * qp);
    const pc = plate.getContext('2d');
    pc.scale(qp, qp);
    pc.translate(-MIN_X, -MIN_Y);
    pc.lineCap = 'round';
    this.plate = plate;
    this.pc = pc;

    // 两条螺旋灯带
    this.wire = [];
    for (const strand of [0, 1]) {
      const points = [];
      for (let i = 0; i <= 690; i++) {
        const u = i / 690;
        const a = u * TAU * (strand ? 4.8 : 4.15) + (strand ? 1.95 : -0.62);
        const r = (5 + 186 * Math.pow(u, 0.9)) * (strand ? 1.04 : 1);
        const z = r * Math.sin(a);
        points.push({ x: Math.cos(a) * r, y: CROWN_Y - 6 + u * 426 + z * 0.14, front: z >= 0, u });
      }
      this.wire.push(points);
    }

    this.glints = glints;

    // 两侧的冷色小烟花（比较低调，只是氛围）
    const bursts = [];
    for (let i = 0; i < 3; i++) {
      const sparks = [];
      for (let n = 0; n < 100; n++) {
        const a = rnd() * TAU;
        const z = between(-1, 1);
        const r = Math.sqrt(1 - z * z);
        sparks.push([Math.cos(a) * r, Math.sin(a) * r, rnd()]);
      }
      bursts.push(sparks);
    }
    this.bursts = bursts;
    this.compact = this.vw < 720 || this.vw / this.vh < 0.8;
  }

  _grow(t) {
    const pc = this.pc;
    if (t < this.paintTime) {
      pc.clearRect(MIN_X, MIN_Y, REGION_W, REGION_H);
      this.cursor = 0;
    }
    const strokes = this.strokes;
    const limit = t;
    while (this.cursor < strokes.length && strokes[this.cursor].time <= limit) {
      const { kind, p } = strokes[this.cursor++];
      if (kind === 'line') {
        pc.globalAlpha = p[6] ?? 1;
        pc.strokeStyle = p[4];
        pc.lineWidth = p[5];
        pc.beginPath();
        pc.moveTo(p[0], p[1]);
        pc.lineTo(p[2], p[3]);
        pc.stroke();
      } else {
        pc.globalAlpha = p[4];
        pc.fillStyle = p[3];
        if (kind === 'dot') {
          pc.beginPath();
          pc.arc(p[0], p[1], p[2], 0, TAU);
          pc.fill();
        } else {
          flare(pc, p[0], p[1], p[2], p[3]);
        }
      }
    }
    pc.globalAlpha = 1;
    this.paintTime = t;
  }

  // ── 聚拢星尘（滚动前期） ──
  _buildDust() {
    const rnd = mulberry32(52013);
    const { S, X, Y, vw, vh } = this;
    const baseY = Y + CENTER_Y * S;
    const maxDim = Math.max(vw, vh);
    const dust = [];
    for (let i = 0; i < 170; i++) {
      const t = 0.1 + 0.84 * Math.sqrt(rnd());
      const lx = (rnd() * 2 - 1) * (8 + 171 * Math.pow(t, 0.94)) * 0.86;
      const ly = CROWN_Y + t * (FOOT - CROWN_Y - 30);
      const ang = rnd() * TAU;
      const radius = (0.3 + 0.55 * rnd()) * maxDim * 0.55;
      const roll = rnd();
      dust.push({
        sx: Math.cos(ang) * radius,
        sy: Math.sin(ang) * radius * 0.85,
        // 终点相对树中心的屏幕像素偏移
        ex: X + lx * S - X,
        ey: Y + ly * S - baseY,
        swirl: (rnd() - 0.5) * 2.6,
        delay: rnd() * 0.42,
        size: 0.8 + rnd() * 1.9,
        phase: rnd() * TAU,
        speed: 0.7 + rnd() * 1.9,
        col: roll < 0.55 ? '214,232,255' : roll < 0.85 ? '255,232,190' : '255,248,230',
        bright: 0.45 + rnd() * 0.55,
      });
    }
    this.dust = dust;
    this.dustCx = X;
    this.dustCy = baseY;
  }

  _drawDust(ctx, t) {
    const tGrow = this.tGrow;
    const fade = 1 - smoothstep(0.1, 1.9, tGrow);
    if (fade <= 0.01) return;
    const q = clamp(tGrow / 2.4, 0, 1);
    const qe = easeOutCubic(q);
    const cx = this.dustCx;
    const cy = this.dustCy;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const d of this.dust) {
      const lq = clamp((q * 1.3 - d.delay * 0.6) / (1.3 - d.delay * 0.6), 0, 1);
      const e = easeOutCubic(lq);
      const ang = d.swirl * (1 - e);
      const rx = d.sx + (d.ex - d.sx) * e;
      const ry = d.sy + (d.ey - d.sy) * e;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const x = cx + rx * ca - ry * sa;
      const y = cy + rx * sa + ry * ca;
      const tw = 0.5 + 0.5 * Math.sin(t * d.speed + d.phase);
      const a = clamp(fade * d.bright * (0.22 + 0.55 * tw + 0.3 * (1 - qe)));
      if (a < 0.03) continue;
      const size = d.size * (1.4 - 0.5 * qe);
      ctx.fillStyle = `rgb(${d.col})`;
      ctx.globalAlpha = a * 0.22;
      ctx.beginPath();
      ctx.arc(x, y, size * 2.4, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(x, y, size * 0.8, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // ── 飘雪 ──
  _buildSnow() {
    const rnd = mulberry32(7731);
    const count = this.vw * this.vh > 500000 ? 120 : 80;
    this.snowflakes = [];
    for (let i = 0; i < count; i++) {
      this.snowflakes.push({ x: rnd(), y: rnd(), d: rnd(), p: rnd() * TAU });
    }
  }

  _drawSnow(ctx, t) {
    const { vw, vh, S } = this;
    const many = this.snowflakes.length;
    for (let i = 0; i < many; i++) {
      const s = this.snowflakes[i];
      const f = (s.y + t * (0.014 + s.d * 0.035)) % 1;
      const x = s.x * vw + Math.sin(t * 0.34 + s.p + f * 3) * 9 * Math.max(S, 0.7);
      const y = f * vh;
      const r = (0.4 + Math.pow(s.d, 3) * 3.1) * Math.max(S, 0.75);
      ctx.globalAlpha = (0.21 + s.d * 0.42) * clamp(f * 16) * clamp((1 - f) * 17);
      if (s.d > 0.9) {
        wash(ctx, x, y, r * 2.5, [
          [0, '#e4edfa88'],
          [0.63, '#b5c9e75b'],
          [0.88, '#dae6ff4a'],
          [1, '#b3cef000'],
        ]);
        continue;
      }
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0.3, r), 0, TAU);
      ctx.fillStyle = s.d > 0.84 ? '#c5d8fa' : '#e0ecfc';
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ────────────────────── 照片挂饰 ──────────────────────
  setPhotos(photos, { newId = null } = {}) {
    const ids = new Set(photos.map((p) => p.id));
    for (const [id, o] of this.ornMap) {
      if (!ids.has(id)) this.ornMap.delete(id);
    }
    const q = clamp(this.S * this.dpr, 1, 2.6);
    for (const photo of photos) {
      let o = this.ornMap.get(photo.id);
      const isBlur = !photo.isPublic;
      const src = isBlur ? photo.blurUrl : photo.url;
      if (!src) continue;
      if (!o) {
        const rnd = mulberry32(seedFrom(`${photo.seed}|${photo.id}`));
        // 在树冠上找一个不互相压住的位置：按确定性随机采样若干次，取重叠最少的
        let pick = null;
        for (let k = 0; k < 40; k++) {
          const u = rnd();
          const v = rnd();
          const j1 = rnd();
          const j2 = rnd();
          const j3 = rnd();
          const j4 = rnd();
          const t = 0.12 + 0.84 * Math.sqrt(u);
          const halfW = 8 + 171 * Math.pow(t, 0.94);
          const nx = (v * 2 - 1) * 0.76;
          const depth = j1 * 2 - 1;
          const rr = 19 * (0.64 + 0.6 * t) * (0.82 + 0.3 * j2);
          const x = nx * halfW;
          const y = CROWN_Y + t * (FOOT - CROWN_Y - 30) + depth * 9;
          let clash = 0;
          for (const p of this.ornMap.values()) {
            const d = Math.hypot((p.x - x) / 1.13, (p.y - y) / 1.18);
            const need = (p.r + rr) * 1.06;
            if (d < need) clash += need - d;
          }
          if (!pick || clash < pick.clash) pick = { t, x, y, r: rr, depth, j3, j4, clash };
          if (clash === 0) break;
        }
        o = {
          id: photo.id,
          photo,
          isBlur,
          src: '',
          t: pick.t,
          x: pick.x,
          y: pick.y,
          r: pick.r,
          depth: pick.depth,
          birth: 3.15 + pick.t * 1.6 + pick.j3 * 0.6,
          bobPhase: pick.j4 * TAU,
          sprite: null,
          spriteMeta: null,
          img: null,
          addedAt: newId && photo.id === newId ? this.time : -99,
        };
        this.ornMap.set(photo.id, o);
      } else {
        o.photo = photo;
      }
      if (newId && photo.id === newId) o.addedAt = this.time;
      const key = `${src}|${isBlur ? 'b' : 'p'}|${q.toFixed(2)}`;
      if (o.src !== key) {
        o.src = key;
        o.isBlur = isBlur;
        // 贴图缓存：同一张照片同一尺寸只画一次
        const cached = this._spriteCache?.get(key);
        if (cached) {
          o.sprite = cached.canvas;
          o.spriteMeta = cached;
          o.img = null;
        } else {
          o.sprite = null;
          o.spriteMeta = null;
          const img = new Image();
          img.decoding = 'async';
          img.onload = () => {
            if (o.src !== key) return;
            if (!this._spriteCache) this._spriteCache = new Map();
            const sp = buildOrnamentSprite(img, o.r, isBlur, q);
            this._spriteCache.set(key, sp);
            if (this.ornMap.get(o.id) === o) {
              o.sprite = sp.canvas;
              o.spriteMeta = sp;
            }
          };
          img.onerror = () => {
            /* 图挂了就先画个暗色占位圆 */
          };
          img.src = src;
          o.img = img;
        }
      }
    }
  }

  _drawOrnaments(ctx, t) {
    const { X, Y, S } = this;
    const tGrow = this.tGrow;
    const ptr = this.pointer;
    const list = Array.from(this.ornMap.values())
      .filter((o) => tGrow > o.birth)
      .sort((a, b) => a.depth - b.depth);

    // 先算屏幕位置 → 命中测试 → 再画（保证悬停高亮即时生效）
    const positioned = [];
    for (const o of list) {
      const a = clamp((tGrow - o.birth) / 0.65);
      const swayX = Math.sin(t * 0.55 + o.bobPhase) * 1.15;
      const swayY = Math.cos(t * 0.5 + o.bobPhase) * 0.75;
      positioned.push({ o, a, x: o.x + swayX, y: o.y + swayY });
    }
    let hoverId = null;
    if (ptr.active) {
      for (let i = positioned.length - 1; i >= 0; i--) {
        const { o, x, y, a } = positioned[i];
        if (a < 0.6) continue;
        const sx = X + x * S;
        const sy = Y + y * S;
        const sr = Math.max(o.r * S * 1.25, 16);
        if ((ptr.x - sx) ** 2 + (ptr.y - sy) ** 2 <= sr * sr) {
          hoverId = o.id;
          break;
        }
      }
    }
    this.hoverId = hoverId;
    this.hits = [];

    for (const { o, a, x, y } of positioned) {
      const hovered = o.id === hoverId;
      const pop = easeOutCubic(a);
      let sc = 0.25 + 0.75 * pop + 0.1 * Math.sin(a * Math.PI);
      if (hovered) sc *= 1.08;
      const justAged = t - o.addedAt;
      const pulse = o.addedAt > 0 && justAged >= 0 && justAged < 2.6 ? Math.pow(Math.max(0, Math.sin((justAged / 2.6) * Math.PI * 3)), 2) * (1 - justAged / 2.6) : 0;
      const glow = (1 - a) * 0.75 + (hovered ? 0.34 : 0) + pulse * 0.6;

      ctx.save();
      ctx.translate(x, y);
      ctx.scale(sc, sc);

      // 常驻金色光晕（缓慢呼吸）；出生 / 悬停 / 新挂上时更亮
      const breathe = 0.5 + 0.5 * Math.sin(t * 1.7 + o.bobPhase);
      const halo = clamp(0.36 + 0.14 * breathe + glow * 0.8);
      const gr = o.r * (3.05 + pulse * 1.1 + (hovered ? 0.45 : 0));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      wash(ctx, 0, 0, gr, [
        [0, `rgba(255,226,168,${clamp(halo * 0.56, 0, 0.72).toFixed(3)})`],
        [0.28, `rgba(255,198,114,${clamp(halo * 0.32, 0, 0.6).toFixed(3)})`],
        [0.64, `rgba(255,172,82,${clamp(halo * 0.13, 0, 0.45).toFixed(3)})`],
        [1, 'rgba(255,168,76,0)'],
      ]);
      ctx.restore();

      ctx.globalAlpha = clamp(a * 1.8);
      if (o.sprite && o.spriteMeta) {
        const m = o.spriteMeta;
        ctx.drawImage(o.sprite, -m.ax, -m.ay, m.w, m.h);
      } else {
        // 图片还没解码完：先画一颗暗色星星占位
        starPath(ctx, 0, 0, o.r * 1.15, 0.47);
        ctx.fillStyle = 'rgba(16,24,44,.85)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(240,200,130,.6)';
        ctx.lineWidth = Math.max(1.8, o.r * 0.1);
        ctx.stroke();
      }

      // 右上角一闪一闪的星芒
      if (a > 0.72) {
        const tw = Math.pow(0.5 + 0.5 * Math.sin(t * 2.1 + o.bobPhase * 1.9), 2);
        const ga = clamp(clamp(a * 1.8) * (0.16 + 0.5 * tw + (hovered ? 0.28 : 0)), 0, 0.82);
        const fr = o.r * 0.98;
        const gx = o.r * 0.78;
        const gy = -o.r * 0.86;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = ga;
        wash(ctx, gx, gy, fr * 1.05, [
          [0, 'rgba(255,248,220,.9)'],
          [0.4, 'rgba(255,222,150,.34)'],
          [1, 'rgba(255,200,120,0)'],
        ]);
        flare(ctx, gx, gy, fr, 'rgba(255,246,216,.9)');
        ctx.restore();
      }
      ctx.restore();

      if (a > 0.5) {
        this.hits.push({ photo: o.photo, sx: X + x * S, sy: Y + y * S, sr: Math.max(o.r * 1.25 * S, 16) });
      }
    }
  }

  /** 命中检测（屏幕坐标，CSS px） */
  hitTest(x, y) {
    const hits = this.hits;
    if (!hits || hits.length === 0) return null;
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      const dx = x - h.sx;
      const dy = y - h.sy;
      if (dx * dx + dy * dy <= h.sr * h.sr) return h;
    }
    return null;
  }

  // ────────────────────── 每帧绘制 ──────────────────────
  /** 画静态夜空底图（不透明，先清掉画布） */
  paintSky(ctx) {
    const { vw, vh } = this;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.back, 0, 0);
    ctx.restore();
  }

  /** 画树、灯带、挂饰、礼盒、雪花；返回当前帧 hover 状态 */
  paintRest(ctx, frame) {
    const { vw, vh, dpr, X, Y, S } = this;
    const { t, p, sceneAlpha } = frame;
    this.time = t;
    this.p = p;
    this.sceneAlpha = sceneAlpha;
    const tGrow = clamp((p - 0.2) / 0.8, 0, 1) * 6.2;
    this.tGrow = tGrow;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    if (sceneAlpha < 0.015) {
      ctx.restore();
      this.hits = [];
      this.hoverId = null;
      return;
    }

    // 前期星尘（屏幕坐标）
    this._drawDust(ctx, t);

    // 树的局部坐标系
    ctx.save();
    ctx.globalAlpha = clamp(sceneAlpha);
    ctx.translate(X, Y);
    ctx.scale(S, S);

    // 极轻微的随风摇摆（绕树根转一点点）——静止时树也“活着”
    if (tGrow > 0.35) {
      const sway = (Math.sin(t * 0.9) * 0.006 + Math.sin(t * 0.37 + 1.1) * 0.004) * clamp((tGrow - 0.35) / 1.2);
      ctx.translate(0, FOOT);
      ctx.rotate(sway);
      ctx.translate(0, -FOOT);
    }

    // 生长时的暖色氛围光
    const g = clamp(tGrow / 2.6);
    if (g > 0.01) {
      wash(ctx, 0, 320, 330, [
        [0, `rgba(255,206,140,${(0.1 * g).toFixed(3)})`],
        [0.42, `rgba(255,172,92,${(0.055 * g).toFixed(3)})`],
        [1, 'rgba(255,160,80,0)'],
      ], 1, 1.08);
    }

    // 两侧冷色小烟花
    const fw = this.compact
      ? [[-153, 146, 26], [156, 252, 32], [-132, 336, 20]]
      : [[-250, 96, 38], [292, 186, 46], [-342, 262, 31]];
    for (let k = 0; k < 3; k++) {
      const [bx, by, br] = fw[k];
      const u = ((t * 0.12 + k * 0.37 + 0.15) % 1 + 1) % 1;
      if (u > 0.88) continue;
      const sparks = this.bursts[k];
      const sinU = Math.sin(u / 0.88 * Math.PI);
      for (const [dx, dy, h] of sparks) {
        const rad = br * (0.22 + 0.9 * Math.sin(u * 1.3)) * (0.94 + 0.09 * h);
        const px = bx + dx * rad;
        const py = by + dy * rad + 12 * u * u;
        ctx.fillStyle = rgba(204, 219, 255, sinU * (0.2 + 0.6 * h));
        ctx.fillRect(px, py, 0.65 + h, 0.7 + h);
        if (h > 0.78) path(ctx, [[px - dx * 2.4, py - dy * 2.4], [px, py]], '#d9e7ff3a', 0.5);
      }
    }

    // 灯带进度（随滚动在树长成后绕上去）
    const rBlue = sm((tGrow - 2.8) / 1.5);
    const rGold = sm((tGrow - 3.25) / 1.5);

    // 灯带（树的背面）
    if (rBlue > 0) drawRibbon(ctx, this.wire[0], 0, false, rBlue);
    if (rGold > 0) drawRibbon(ctx, this.wire[1], 1, false, rGold);

    // 树的针叶（离屏板，增量补画）
    if (tGrow > 0) this._grow(tGrow);
    if (this.paintTime > 0) {
      ctx.drawImage(this.plate, MIN_X, MIN_Y, REGION_W, REGION_H);
    }

    // 照片挂饰
    this._drawOrnaments(ctx, t);

    // 枝头闪点
    ctx.globalAlpha = 1;
    for (const gl of this.glints) {
      const arm = gl.arm;
      if (tGrow < arm.birth + arm.duration * gl.f + 0.55) continue;
      const tw = Math.pow(Math.max(0, Math.sin(t * gl.spd + gl.phase)), 9);
      if (tw > 0.24) {
        ctx.globalAlpha = tw * 0.85 * clamp(sceneAlpha);
        flare(ctx, gl.x, gl.y, gl.r * 1.45, '#f5fcff');
      }
    }
    ctx.globalAlpha = clamp(sceneAlpha);

    // 灯带（树的正面）
    for (let s = 0; s < 2; s++) {
      const prog = s === 0 ? rBlue : rGold;
      if (!prog) continue;
      drawRibbon(ctx, this.wire[s], s, true, prog);
      if (prog < 1) {
        const listPts = this.wire[s];
        const tip = listPts[Math.round((1 - prog) * (listPts.length - 1))];
        if (tip && tip.front) {
          wash(ctx, tip.x, tip.y, 8, [[0, '#fff9e6df'], [1, '#daedff00']]);
          flare(ctx, tip.x, tip.y, 4, '#ffffff');
        }
      }
    }

    // 树顶金星
    const starA = sm((tGrow - 3.9) / 0.8);
    if (starA > 0.01) {
      ctx.globalAlpha = starA * clamp(sceneAlpha);
      drawStar(ctx, 0, 80, t);
      ctx.globalAlpha = clamp(sceneAlpha);
    }

    // 雪地礼盒
    const giftA = sm((tGrow - 2.0) / 1.0);
    if (giftA > 0.01) {
      ctx.globalAlpha = giftA * clamp(sceneAlpha);
      for (const cfg of PRESENTS) drawGift(ctx, cfg);
    }
    ctx.restore();

    // 飘雪（屏幕坐标）
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this._drawSnow(ctx, t);
    ctx.restore();
    ctx.restore();
  }
}
