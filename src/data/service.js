// 业务服务层：上传、加密、口令解锁、删除、公开/私密切换都走这里
import { CFG, isCloudMode } from '../core/config.js';
import { store } from '../core/store.js';
import { compressImage, makeBlurPreview } from '../core/image.js';
import {
  normalizePasscode,
  computeVerifier,
  newVaultSalt,
  deriveVaultKey,
  encryptBytes,
  decryptBytes,
} from '../core/crypto.js';
import { uid, bytesToSize } from '../core/utils.js';
import { seedDemoIfNeeded } from './demoSeed.js';

let adapter = null;
let initPromise = null;
const decryptedCache = new Map(); // photoId -> objectURL

export class AppError extends Error {
  constructor(message, code = 'APP') {
    super(message);
    this.code = code;
  }
}

export function friendlyError(e) {
  const msg = String(e?.message || e || '');
  if (msg.includes('WALL_FULL')) return '圣诞树已经挂满啦（上限 200 张），等有人取下一张再来吧';
  if (msg.includes('LIMIT_REACHED')) return `你挂的照片已经到 ${CFG.perUploader} 张上限啦，先删掉几张再传吧`;
  if (msg.includes('BAD_REQUEST')) return '上传信息不完整，请重新试一次';
  if (msg.includes('LOCAL_QUOTA')) return '本地演示存储已满，先删掉几张或配置 Supabase 上线';
  if (msg.includes('Failed to fetch') || msg.includes('NetworkError') || msg.includes('Load failed')) {
    return '网络好像断了，检查一下网络再试试';
  }
  if (/exceeded the maximum allowed size/i.test(msg)) return '图片太大了，换一张小一点的';
  if (/row-level security|policy/i.test(msg)) return '云端权限还没配好：请确认已执行 supabase/schema.sql';
  return msg || '出了点小问题，再试一次吧';
}

export const getAdapter = () => adapter;

/** 初始化数据层（只初始化一次；失败后可重试） */
export function initData() {
  if (!initPromise) {
    initPromise = boot().catch((e) => {
      initPromise = null;
      throw e;
    });
  }
  return initPromise;
}

async function boot() {
  if (isCloudMode()) {
    const m = await import('./cloudAdapter.js');
    adapter = m.createAdapter();
  } else {
    const m = await import('./localAdapter.js');
    adapter = m.createAdapter();
  }
  store.set({ mode: adapter.mode });
  try {
    await adapter.init();
    if (adapter.mode === 'local') {
      await seedDemoIfNeeded(adapter, store.state.uploaderId);
    }
    await refreshPhotos();
    store.set({ ready: true });
  } catch (e) {
    // 首屏失败也标记 ready，避免徽标/按钮一直卡在未就绪；具体操作会各自重试并报错
    store.set({ ready: true });
    throw e;
  }
}

/** 任何业务操作前先确保数据层已就绪（防止首屏还没初始化完就点口令 / 上传） */
async function ensureAdapter() {
  if (!adapter) {
    try {
      await initData();
    } catch {
      /* 下面统一报错 */
    }
  }
  if (!adapter) throw new AppError('数据还没准备好，稍等一秒再试一下');
  return adapter;
}

function normalizeRow(r) {
  return {
    id: r.id,
    createdAt: new Date(r.created_at),
    seed: Number(r.seed) || 0.5,
    isPublic: !!r.is_public,
    nickname: r.nickname || '',
    blessing: r.blessing || '',
    pubPath: r.pub_path || '',
    blurPath: r.blur_path || '',
    encPath: r.enc_path || '',
    iv: r.iv || '',
    width: r.width || 0,
    height: r.height || 0,
    url: r.is_public && r.pub_path ? adapter.fileUrl(r.pub_path) : '',
    blurUrl: r.blur_path ? adapter.fileUrl(r.blur_path) : '',
    isMine: !!r.is_mine,
    isOwner: !!r.is_owner,
  };
}

export async function refreshPhotos() {
  await ensureAdapter();
  const st = store.state;
  let rows = [];
  try {
    rows = await adapter.listRows(st.uploaderId, st.verifier || null);
  } catch (e) {
    console.error('[refreshPhotos]', e);
    rows = [];
    throw e;
  }
  const photos = (rows || []).map(normalizeRow);
  // 清理已不存在的解密缓存
  const ids = new Set(photos.map((p) => p.id));
  for (const [id, url] of decryptedCache) {
    if (!ids.has(id)) {
      URL.revokeObjectURL(url);
      decryptedCache.delete(id);
    }
  }
  store.set({ photos });
  return photos;
}

/** 当前用户能否管理这张照片 */
export function canManage(photo) {
  const st = store.state;
  if (st.admin) return true;
  if (photo.isOwner && st.unlocked) return true;
  if (photo.isMine) return true;
  return false;
}

// ---------- 口令 ----------

async function ensureVault(passcode) {
  const pc = normalizePasscode(passcode);
  if (pc.length < CFG.passcodeMin) throw new AppError(`口令至少 ${CFG.passcodeMin} 位`);
  const verifier = await computeVerifier(pc);
  const existing = await adapter.getVault(verifier);
  let salt;
  if (existing?.salt) {
    salt = existing.salt;
  } else {
    salt = newVaultSalt();
    await adapter.createVault(verifier, salt);
  }
  const key = await deriveVaultKey(pc, salt);
  return { verifier, key, salt };
}

/**
 * 输入口令解锁：
 *  - 返回 { status: 'ok', admin, hasVault } 表示解锁成功
 *  - 返回 { status: 'not_found', verifier } 表示这个口令既不是管理员、也没传过私密照
 */
export async function unlock(passcode) {
  await ensureAdapter();
  const pc = normalizePasscode(passcode);
  if (!pc) throw new AppError('请输入口令');
  const verifier = await computeVerifier(pc);
  const [admin, vault] = await Promise.all([adapter.isAdmin(verifier), adapter.getVault(verifier)]);
  if (!admin && !vault) return { status: 'not_found', verifier };
  const key = vault ? await deriveVaultKey(pc, vault.salt) : null;
  store.set({ verifier, vaultSalt: vault?.salt || null, key, unlocked: true, admin });
  await refreshPhotos();
  return { status: 'ok', admin, hasVault: !!vault };
}

/** 把一个从没用过的新口令认领为自己的口令（建立 vault） */
export async function claimPasscode(passcode) {
  await ensureAdapter();
  const { verifier, key, salt } = await ensureVault(passcode);
  const admin = await adapter.isAdmin(verifier);
  store.set({ verifier, vaultSalt: salt, key, unlocked: true, admin });
  await refreshPhotos();
  return { verifier };
}

export function relock() {
  for (const url of decryptedCache.values()) URL.revokeObjectURL(url);
  decryptedCache.clear();
  store.lockVault();
}

// ---------- 解密 ----------

/** 解密自己的私密照片，返回 objectURL（带缓存）；没权限会抛错 */
export async function decryptPhoto(photo) {
  const st = store.state;
  if (!st.unlocked || !st.key) throw new AppError('请先输入口令');
  if (!photo.isOwner) throw new AppError('这个口令不是这张照片的主人');
  if (decryptedCache.has(photo.id)) return decryptedCache.get(photo.id);
  const bytes = await adapter.fetchBytes(photo.encPath);
  let plain;
  try {
    plain = await decryptBytes(st.key, photo.iv, bytes);
  } catch {
    throw new AppError('解密失败：口令不匹配或文件已损坏');
  }
  const url = URL.createObjectURL(new Blob([plain], { type: 'image/jpeg' }));
  decryptedCache.set(photo.id, url);
  return url;
}

// ---------- 上传 ----------

export async function uploadPhoto({ file, nickname = '', blessing = '', isPublic = true, passcode = '', onProgress }) {
  await ensureAdapter();
  const st = store.state;
  if (!file) throw new AppError('先选一张照片吧');
  if (file.size > CFG.maxRawFileMB * 1024 * 1024) {
    throw new AppError(`原图超过 ${CFG.maxRawFileMB}MB 了，换一张小一点的吧`);
  }
  if (!/^image\//.test(file.type || '') && !/\.(jpe?g|png|webp|gif|bmp|avif|heic)$/i.test(file.name || '')) {
    throw new AppError('只能上传图片文件哦');
  }
  onProgress?.(8, '正在压缩照片…');
  let compressed;
  try {
    compressed = await compressImage(file, { maxDim: CFG.maxDim, maxBytes: CFG.maxUploadBytes });
  } catch {
    throw new AppError('这张图片打不开，换一张试试（HEIC 格式建议先转成 JPG）');
  }
  const { blob, width, height } = compressed;
  const stamp = uid().replace(/-/g, '').slice(0, 20);
  const cleanNick = String(nickname || '').trim().slice(0, CFG.nicknameMax);
  const cleanBless = String(blessing || '').trim().slice(0, CFG.blessingMax);
  const seed = Math.random();

  if (isPublic) {
    onProgress?.(35, '正在上传照片…');
    const pubPath = `pub/${stamp}.jpg`;
    await adapter.uploadObject(pubPath, blob, 'image/jpeg');
    onProgress?.(75, '正在挂上圣诞树…');
    let created;
    try {
      created = await adapter.createPhoto({
        seed,
        is_public: true,
        uploader_id: st.uploaderId,
        owner_hash: st.unlocked && st.verifier ? st.verifier : null,
        nickname: cleanNick,
        blessing: cleanBless,
        pub_path: pubPath,
        width,
        height,
      });
    } catch (e) {
      await adapter.removeObjects([pubPath]);
      throw e;
    }
    onProgress?.(100, '挂好啦');
    await refreshPhotos();
    return created;
  }

  // —— 私密照片：端到端加密 ——
  let verifier = st.verifier;
  let key = st.key;
  if (!st.unlocked || !key || !verifier) {
    onProgress?.(20, '正在生成专属密钥…');
    const v = await ensureVault(passcode);
    verifier = v.verifier;
    key = v.key;
    const admin = await adapter.isAdmin(verifier);
    store.set({ verifier, vaultSalt: v.salt, key, unlocked: true, admin });
  }

  onProgress?.(40, '正在加密照片…');
  const plainBuf = await blob.arrayBuffer();
  const { ivB64, cipher } = await encryptBytes(key, plainBuf);
  const blur = await makeBlurPreview(blob, 22);

  const encPath = `enc/${stamp}.bin`;
  const blurPath = `blur/${stamp}.jpg`;
  onProgress?.(62, '正在上传密文…');
  await adapter.uploadObject(encPath, new Blob([cipher], { type: 'application/octet-stream' }), 'application/octet-stream');
  await adapter.uploadObject(blurPath, blur.blob, 'image/jpeg');
  onProgress?.(82, '正在挂上圣诞树…');
  let createdP;
  try {
    createdP = await adapter.createPhoto({
      seed,
      is_public: false,
      uploader_id: st.uploaderId,
      owner_hash: verifier,
      nickname: cleanNick,
      blessing: cleanBless,
      enc_path: encPath,
      blur_path: blurPath,
      iv: ivB64,
      width,
      height,
    });
  } catch (e) {
    await adapter.removeObjects([encPath, blurPath]);
    throw e;
  }
  onProgress?.(100, '挂好啦');
  await refreshPhotos();
  return createdP;
}

// ---------- 删除 ----------

export async function deletePhoto(photo) {
  await ensureAdapter();
  const st = store.state;
  let auth = null;
  if (st.admin) auth = { verifier: st.verifier };
  else if (photo.isOwner && st.unlocked) auth = { verifier: st.verifier };
  else if (photo.isMine) auth = { uploaderId: st.uploaderId };
  if (!auth) throw new AppError('这张照片不归你管哦');
  const res = await adapter.deletePhoto(photo.id, auth);
  if (!res?.ok) throw new AppError('删除失败：没有权限或照片已不存在');
  const cached = decryptedCache.get(photo.id);
  if (cached) {
    URL.revokeObjectURL(cached);
    decryptedCache.delete(photo.id);
  }
  await refreshPhotos();
}

// ---------- 公开 / 私密切换 ----------

export async function setVisibility(photo, target, passcode = '') {
  await ensureAdapter();
  const st = store.state;
  const already = (target === 'public') === photo.isPublic;
  if (already) return;
  if (!canManage(photo)) throw new AppError('这张照片不归你管哦');
  const stamp = uid().replace(/-/g, '').slice(0, 20);

  if (target === 'private') {
    // 公开 → 私密：拿到原图字节，重新加密
    let verifier = st.verifier;
    let key = st.key;
    if (!st.unlocked || !key || !verifier || !photo.isOwner) {
      if (st.admin && !st.key) throw new AppError('管理员口令不能作为照片口令，请先用自己的口令上传');
      const v = await ensureVault(passcode);
      verifier = v.verifier;
      key = v.key;
      const admin = await adapter.isAdmin(verifier);
      store.set({ verifier, vaultSalt: v.salt, key, unlocked: true, admin });
    }
    const bytes = await adapter.fetchBytes(photo.pubPath);
    const { ivB64, cipher } = await encryptBytes(key, bytes);
    const blur = await makeBlurPreview(new Blob([bytes], { type: 'image/jpeg' }), 22);
    const encPath = `enc/${stamp}.bin`;
    const blurPath = `blur/${stamp}.jpg`;
    await adapter.uploadObject(encPath, new Blob([cipher], { type: 'application/octet-stream' }), 'application/octet-stream');
    await adapter.uploadObject(blurPath, blur.blob, 'image/jpeg');
    const res = await adapter.updateMedia(
      photo.id,
      { verifier, uploaderId: st.uploaderId },
      { isPublic: false, pubPath: null, blurPath, encPath, iv: ivB64, ownerHash: verifier }
    );
    if (!res?.ok) {
      await adapter.removeObjects([encPath, blurPath]);
      throw new AppError('设为私密失败，请重试');
    }
    const cached = decryptedCache.get(photo.id);
    if (cached) {
      URL.revokeObjectURL(cached);
      decryptedCache.delete(photo.id);
    }
    await refreshPhotos();
    return;
  }

  // 私密 → 公开：需要先解密
  if (!st.unlocked || !st.key || !photo.isOwner) throw new AppError('请先输入照片的口令再设为公开');
  const bytes = await adapter.fetchBytes(photo.encPath);
  let plain;
  try {
    plain = await decryptBytes(st.key, photo.iv, bytes);
  } catch {
    throw new AppError('解密失败，无法设为公开');
  }
  const pubPath = `pub/${stamp}.jpg`;
  await adapter.uploadObject(pubPath, new Blob([plain], { type: 'image/jpeg' }), 'image/jpeg');
  const res = await adapter.updateMedia(
    photo.id,
    { verifier: st.verifier },
    { isPublic: true, pubPath, blurPath: null, encPath: null, iv: null, ownerHash: st.verifier }
  );
  if (!res?.ok) {
    await adapter.removeObjects([pubPath]);
    throw new AppError('设为公开失败，请重试');
  }
  await refreshPhotos();
}

export { bytesToSize };
