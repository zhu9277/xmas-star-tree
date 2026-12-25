// 本地演示模式的示例照片：用 canvas 现场画 8 张"圣诞明信片"，让树一打开就是亮的
import { canvasToJpeg } from '../core/image.js';

const SAMPLES = [
  { emoji: '🎄', title: '第一棵圣诞树', name: '小瞳', bless: '今年也要一起看雪呀', c1: '#0b1b38', c2: '#17406a', glow: 'rgba(255,205,120,.55)' },
  { emoji: '⛄', title: '楼下的雪人', name: '阿柚', bless: '它笑得比我还开心', c1: '#0e2140', c2: '#2b5c86', glow: 'rgba(200,230,255,.5)' },
  { emoji: '🎁', title: '给你的礼物', name: '南南', bless: '平安夜零点才能拆哦', c1: '#2a0f2e', c2: '#5b1f4a', glow: 'rgba(255,150,190,.5)' },
  { emoji: '❄️', title: '初雪那天', name: '小满', bless: '落在睫毛上的那一片', c1: '#0a1a2e', c2: '#1e4666', glow: 'rgba(180,225,255,.5)' },
  { emoji: '🕯️', title: '平安夜', name: '橘子汽水', bless: '愿所有愿望都被听见', c1: '#241206', c2: '#5a2f10', glow: 'rgba(255,190,110,.55)' },
  { emoji: '🔔', title: '铃儿响叮当', name: '木木', bless: '圣诞快乐，不止今天', c1: '#12200f', c2: '#2f4a1f', glow: 'rgba(255,220,130,.5)' },
  { emoji: '🦌', title: '拉雪橇的驯鹿', name: '七七', bless: '它说今晚要加班', c1: '#1c1024', c2: '#3b2456', glow: 'rgba(220,180,255,.45)' },
  { emoji: '🍪', title: '烤箱里的姜饼', name: '桃桃', bless: '甜度刚好，像你一样', c1: '#241410', c2: '#4f2a1a', glow: 'rgba(255,200,140,.5)' },
];

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawCard(sample, index) {
  const W = 480;
  const H = 600;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rnd = mulberry(1000 + index * 77);

  // 夜空
  const g = ctx.createLinearGradient(0, 0, W * 0.4, H);
  g.addColorStop(0, sample.c1);
  g.addColorStop(1, sample.c2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // 星星
  for (let i = 0; i < 46; i++) {
    const x = rnd() * W;
    const y = rnd() * H * 0.78;
    const r = 0.6 + rnd() * 1.8;
    ctx.globalAlpha = 0.25 + rnd() * 0.65;
    ctx.fillStyle = rnd() > 0.75 ? '#ffe3ac' : '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 光晕
  const halo = ctx.createRadialGradient(W / 2, H * 0.42, 10, W / 2, H * 0.42, W * 0.6);
  halo.addColorStop(0, sample.glow);
  halo.addColorStop(0.55, 'rgba(255,255,255,.06)');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, H);

  // 雪坡
  ctx.fillStyle = 'rgba(255,255,255,.14)';
  ctx.beginPath();
  ctx.ellipse(W * 0.5, H * 0.98, W * 0.85, H * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.1)';
  ctx.beginPath();
  ctx.ellipse(W * 0.15, H * 1.02, W * 0.55, H * 0.15, 0, 0, Math.PI * 2);
  ctx.fill();

  // 大 emoji
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,.45)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  ctx.font = '168px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
  ctx.fillText(sample.emoji, W / 2, H * 0.4);
  ctx.restore();

  // 标题
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,244,222,.94)';
  ctx.shadowColor = 'rgba(0,0,0,.5)';
  ctx.shadowBlur = 14;
  ctx.font = '500 36px "Noto Serif SC","Songti SC","SimSun",serif';
  ctx.fillText(sample.title, W / 2, H * 0.78);
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,226,176,.72)';
  ctx.font = '15px Georgia, serif';
  ctx.fillText('·  M E R R Y   C H R I S T M A S  ·', W / 2, H * 0.875);
  ctx.restore();

  // 细边角星尘
  for (let i = 0; i < 10; i++) {
    const x = rnd() * W;
    const y = H * (0.62 + rnd() * 0.3);
    ctx.globalAlpha = 0.35 + rnd() * 0.4;
    ctx.fillStyle = '#ffe3ac';
    ctx.beginPath();
    ctx.arc(x, y, 1 + rnd() * 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return canvas;
}

export async function seedDemoIfNeeded(adapter, uploaderId) {
  try {
    const existing = await adapter.listRows(uploaderId, null);
    if (existing.length > 0) return;
  } catch {
    /* 没数据当空处理 */
  }
  const now = Date.now();
  for (let i = SAMPLES.length - 1; i >= 0; i--) {
    const s = SAMPLES[i];
    try {
      const canvas = drawCard(s, i);
      const blob = await canvasToJpeg(canvas, 0.8);
      const id = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${i}-${Math.random()}`;
      const stamp = id.replace(/-/g, '').slice(0, 16);
      const pubPath = `pub/demo-${stamp}.jpg`;
      await adapter.uploadObject(pubPath, blob, 'image/jpeg');
      // 按时间倒序：i 越大越早
      const row = await adapter.createPhoto({
        seed: 0.13 + i * 0.117,
        is_public: true,
        uploader_id: `demo-${i}`, // 示例照片不属于本机用户，不能在本机删除（管理员口令除外）
        owner_hash: null,
        nickname: s.name,
        blessing: s.bless,
        pub_path: pubPath,
        width: 480,
        height: 600,
      });
      void row;
    } catch (e) {
      console.warn('[demoSeed] 跳过一张示例图：', e?.message || e);
    }
  }
  void now;
}
