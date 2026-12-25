// 图片处理：解码、压缩、生成模糊小预览

async function decode(blob) {
  if ('createImageBitmap' in window) {
    try {
      const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' });
      return { src: bmp, w: bmp.width, h: bmp.height, close: () => bmp.close && bmp.close() };
    } catch {
      /* 某些浏览器不支持参数，退回 <img> */
    }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => resolve({ src: img, w: img.naturalWidth, h: img.naturalHeight, close: () => URL.revokeObjectURL(url) });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('图片解码失败'));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), type, quality));
}

/**
 * 压缩图片到目标大小以内，输出 JPEG
 * @param {Blob} file 原始文件
 * @param {{maxDim?: number, maxBytes?: number}} opts
 */
export async function compressImage(file, opts = {}) {
  const maxDim = opts.maxDim || 1440;
  const maxBytes = opts.maxBytes || 2 * 1024 * 1024;
  const img = await decode(file);
  try {
    if (!img.w || !img.h) throw new Error('图片尺寸异常');
    let scale = Math.min(1, maxDim / Math.max(img.w, img.h));
    let w = Math.max(1, Math.round(img.w * scale));
    let h = Math.max(1, Math.round(img.h * scale));
    let quality = 0.86;
    let blob = null;

    for (let round = 0; round < 5; round++) {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0a0f1e';
      ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img.src, 0, 0, w, h);

      blob = await canvasToBlob(canvas, 'image/jpeg', quality);
      if (!blob) throw new Error('图片压缩失败');
      if (blob.size <= maxBytes) break;

      // 先降质量，再降尺寸
      quality = Math.max(0.5, quality - 0.12);
      if (round >= 2) {
        w = Math.max(1, Math.round(w * 0.82));
        h = Math.max(1, Math.round(h * 0.82));
      }
    }
    return { blob, width: w, height: h };
  } finally {
    img.close && img.close();
  }
}

/** 生成一张很小的模糊预览（公开可见，只够看出色块轮廓） */
export async function makeBlurPreview(sourceBlob, targetWidth = 22) {
  const img = await decode(sourceBlob);
  try {
    const ratio = img.h / img.w || 1.25;
    const w = Math.max(8, Math.round(targetWidth));
    const h = Math.max(8, Math.round(w * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img.src, 0, 0, w, h);
    // 再做一次小尺寸重采样，把细节彻底抹掉
    const c2 = document.createElement('canvas');
    c2.width = Math.max(4, Math.round(w / 2));
    c2.height = Math.max(4, Math.round(h / 2));
    const x2 = c2.getContext('2d');
    x2.imageSmoothingEnabled = true;
    x2.imageSmoothingQuality = 'high';
    x2.drawImage(canvas, 0, 0, c2.width, c2.height);
    const blob = await canvasToBlob(c2, 'image/jpeg', 0.55);
    return { blob, width: c2.width, height: c2.height };
  } finally {
    img.close && img.close();
  }
}

/** 把 canvas 画成演示用的示例照片 */
export async function canvasToJpeg(canvas, quality = 0.78) {
  return canvasToBlob(canvas, 'image/jpeg', quality);
}
