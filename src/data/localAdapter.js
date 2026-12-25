// 本地演示适配器：没有配置 Supabase 时，把"云端"换成 localStorage，接口与云端完全一致
// 方便直接 npm run dev 就能看效果；正式上线请配置 .env 切到云端
import { CFG } from '../core/config.js';
import { uid } from '../core/utils.js';

const DB_KEY = 'xmas_star_local_db_v1';

function emptyDb() {
  return { photos: [], vaults: {}, files: {}, seeded: false };
}

function readDb() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) return emptyDb();
    const db = JSON.parse(raw);
    return { ...emptyDb(), ...db };
  } catch {
    return emptyDb();
  }
}

function writeDb(db) {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    const err = new Error('LOCAL_QUOTA');
    throw err;
  }
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(new Error('读取文件失败'));
    fr.readAsDataURL(blob);
  });
}

function dataUrlToBuffer(dataUrl) {
  const idx = dataUrl.indexOf(',');
  const b64 = dataUrl.slice(idx + 1);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

export function createAdapter() {
  function publicUrl(path) {
    const db = readDb();
    return db.files[path] || '';
  }

  return {
    mode: 'local',
    async init() {},

    async listRows(uploaderId, verifier) {
      const db = readDb();
      return db.photos
        .slice()
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .map((p) => ({
          id: p.id,
          created_at: p.created_at,
          seed: p.seed,
          is_public: p.is_public,
          nickname: p.nickname,
          blessing: p.blessing,
          pub_path: p.pub_path,
          blur_path: p.blur_path,
          enc_path: p.enc_path,
          iv: p.iv,
          width: p.width,
          height: p.height,
          is_mine: !!uploaderId && p.uploader_id === uploaderId,
          is_owner: !!(verifier && p.owner_hash && p.owner_hash === verifier),
        }));
    },

    fileUrl(path) {
      return publicUrl(path);
    },

    async uploadObject(path, blob) {
      const db = readDb();
      db.files[path] = await blobToDataUrl(blob);
      writeDb(db);
    },

    async fetchBytes(path) {
      const db = readDb();
      const data = db.files[path];
      if (!data) throw new Error('NOT_FOUND');
      return dataUrlToBuffer(data);
    },

    async createPhoto(f) {
      const db = readDb();
      if (db.photos.length >= CFG.maxTotal) throw new Error('WALL_FULL');
      if (db.photos.filter((p) => p.uploader_id === f.uploader_id).length >= CFG.perUploader) {
        throw new Error('LIMIT_REACHED');
      }
      if (f.is_public && !f.pub_path) throw new Error('BAD_REQUEST');
      if (!f.is_public && (!f.enc_path || !f.blur_path || !f.iv || !f.owner_hash)) throw new Error('BAD_REQUEST');

      const row = {
        id: uid(),
        created_at: new Date().toISOString(),
        seed: f.seed ?? Math.random(),
        is_public: !!f.is_public,
        uploader_id: f.uploader_id,
        owner_hash: f.owner_hash || null,
        nickname: (f.nickname || '').slice(0, 24),
        blessing: (f.blessing || '').slice(0, 100),
        pub_path: f.is_public ? f.pub_path : null,
        blur_path: f.blur_path || null,
        enc_path: f.is_public ? null : f.enc_path,
        iv: f.is_public ? null : f.iv,
        width: f.width || 0,
        height: f.height || 0,
      };
      db.photos.push(row);
      writeDb(db);
      return {
        id: row.id,
        created_at: row.created_at,
        seed: row.seed,
        is_public: row.is_public,
        nickname: row.nickname,
        blessing: row.blessing,
        pub_path: row.pub_path,
        blur_path: row.blur_path,
        enc_path: row.enc_path,
        iv: row.iv,
        width: row.width,
        height: row.height,
        is_mine: true,
        is_owner: !!row.owner_hash,
      };
    },

    _auth(row, auth = {}) {
      if (auth.verifier) {
        if (auth.verifier === CFG.adminVerifier && auth.verifier !== '__ADMIN_VERIFIER__') return true;
        if (row.owner_hash && row.owner_hash === auth.verifier) return true;
      }
      if (auth.uploaderId && row.uploader_id === auth.uploaderId) return true;
      return false;
    },

    async deletePhoto(id, auth = {}) {
      const db = readDb();
      const idx = db.photos.findIndex((p) => p.id === id);
      if (idx < 0) return { ok: false, paths: [] };
      const row = db.photos[idx];
      if (!this._auth(row, auth)) return { ok: false, paths: [] };
      const paths = [row.pub_path, row.blur_path, row.enc_path].filter(Boolean);
      db.photos.splice(idx, 1);
      for (const p of paths) delete db.files[p];
      writeDb(db);
      return { ok: true, paths };
    },

    async updateMedia(id, auth = {}, patch = {}) {
      const db = readDb();
      const row = db.photos.find((p) => p.id === id);
      if (!row) return { ok: false, oldPaths: [] };
      if (!this._auth(row, auth)) return { ok: false, oldPaths: [] };
      if (patch.isPublic && !patch.pubPath) return { ok: false, oldPaths: [] };
      if (!patch.isPublic && (!patch.encPath || !patch.blurPath || !patch.iv || !patch.ownerHash)) {
        return { ok: false, oldPaths: [] };
      }
      const oldPaths = [row.pub_path, row.blur_path, row.enc_path].filter(Boolean);
      row.is_public = !!patch.isPublic;
      row.pub_path = patch.isPublic ? patch.pubPath : null;
      row.blur_path = patch.blurPath || null;
      row.enc_path = patch.isPublic ? null : patch.encPath;
      row.iv = patch.isPublic ? null : patch.iv;
      row.owner_hash = patch.ownerHash || null;
      for (const p of oldPaths) delete db.files[p];
      writeDb(db);
      return { ok: true, oldPaths };
    },

    async getVault(verifier) {
      const db = readDb();
      const v = db.vaults[verifier];
      return v ? { salt: v.salt } : null;
    },

    async createVault(verifier, salt) {
      const db = readDb();
      if (!db.vaults[verifier]) db.vaults[verifier] = { salt };
      writeDb(db);
      return true;
    },

    async isAdmin(verifier) {
      return verifier === CFG.adminVerifier && CFG.adminVerifier !== '__ADMIN_VERIFIER__';
    },

    async removeObjects(paths) {
      if (!paths?.length) return;
      const db = readDb();
      for (const p of paths) delete db.files[p];
      writeDb(db);
    },

    /** 仅本地演示用：重置所有数据 */
    async resetAll() {
      localStorage.removeItem(DB_KEY);
    },
  };
}
