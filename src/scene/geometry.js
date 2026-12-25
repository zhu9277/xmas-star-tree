// 圣诞树的布局几何：画布坐标与 DOM（＋球、提示）共用
import { clamp } from '../core/utils.js';

/**
 * 根据视口算树的位置与大小（px）
 * @param {number} vw
 * @param {number} vh
 * @param {{hero?: boolean}} opts hero=true 用于封面页：手机上把树放到文案下方
 */
export function computeLayout(vw, vh, opts = {}) {
  const hero = !!opts.hero;
  const desktop = vw >= 820;
  let cx;
  let cy;
  let H;
  if (desktop) {
    cx = vw * (hero ? 0.66 : 0.62);
    cy = vh * 0.5;
    H = Math.min(vh * 0.74, 660);
    if (vw < 1080) cx = vw * (hero ? 0.67 : 0.64);
  } else if (hero) {
    // 封面：树在文案下方，尽量把整棵树（含树底礼盒）完整放进剩余高度
    const topReserved = vh < 720 ? 310 : 408;
    H = clamp(vh - topReserved - 150, 190, 380);
    cx = vw * 0.5;
    // 树底礼盒最低点到树的局部 y≈600（中心 324.5），留出底部提示条的位置
    cy = vh - 56 - 0.625 * H;
  } else {
    const short = vh < 720;
    cx = vw * 0.5;
    cy = vh * (short ? 0.64 : 0.6);
    H = Math.min(vh * (short ? 0.42 : 0.47), 440);
  }
  const W = H * (desktop ? 0.68 : 0.74);
  const halfW = W / 2;
  return {
    vw,
    vh,
    desktop,
    cx,
    cy,
    H,
    W,
    halfW,
    top: cy - H / 2,
    bottom: cy + H / 2,
  };
}
