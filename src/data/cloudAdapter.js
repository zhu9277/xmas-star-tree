// 云端适配器：对接 Supabase（Postgres + Storage），所有读写都走 schema.sql 里的 RPC 函数
import { createClient } from '@supabase/supabase-js';
import { CFG } from '../core/config.js';
import { uid } from '../core/utils.js';

export function createAdapter() {
  const supabase = createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const bucket = CFG.bucket;
  const baseUrl = `${CFG.supabaseUrl.replace(/\/$/, '')}/storage/v1/object/public/${bucket}/`;

  function rpcError(error) {
    const msg = String(error?.message || error || 'UNKNOWN');
    const known = ['WALL_FULL', 'LIMIT_REACHED', 'BAD_REQUEST'];
    for (const k of known) if (msg.includes(k)) return new Error(k);
    return new Error(msg);
  }

  async function call(fn, args) {
    const { data, error } = await supabase.rpc(fn, args);
    if (error) throw rpcError(error);
    return data;
  }

  return {
    mode: 'cloud',
    async init() {
      // 探测一下 RPC 是否已部署，给个更明确的报错
      try {
        const { error } = await supabase.rpc('list_photos', { p_uploader: null, p_verifier: null });
        if (error && /does not exist|schema/i.test(error.message || '')) {
          throw new Error('数据库还没初始化：请先在 Supabase SQL Editor 里执行 supabase/schema.sql');
        }
      } catch (e) {
        if (String(e.message).includes('数据库还没初始化')) throw e;
        // 网络类错误不阻塞首屏，后面会自然重试
      }
    },

    async listRows(uploaderId, verifier) {
      const data = await call('list_photos', { p_uploader: uploaderId || null, p_verifier: verifier || null });
      return Array.isArray(data) ? data : [];
    },

    fileUrl(path) {
      return path ? baseUrl + path : '';
    },

    async uploadObject(path, blob, contentType = 'image/jpeg') {
      const { error } = await supabase.storage.from(bucket).upload(path, blob, {
        contentType,
        cacheControl: '31536000',
        upsert: false,
      });
      if (error) throw new Error(`上传失败：${error.message || error}`);
    },

    async fetchBytes(path) {
      const res = await fetch(baseUrl + path);
      if (!res.ok) throw new Error('NOT_FOUND');
      return res.arrayBuffer();
    },

    async createPhoto(f) {
      const data = await call('create_photo', {
        p_seed: f.seed ?? Math.random(),
        p_is_public: !!f.is_public,
        p_uploader: f.uploader_id,
        p_owner_hash: f.owner_hash || null,
        p_nickname: f.nickname || '',
        p_blessing: f.blessing || '',
        p_pub_path: f.pub_path || null,
        p_blur_path: f.blur_path || null,
        p_enc_path: f.enc_path || null,
        p_iv: f.iv || null,
        p_width: f.width || 0,
        p_height: f.height || 0,
      });
      return data;
    },

    async deletePhoto(id, auth = {}) {
      const data = await call('delete_photo', {
        p_id: id,
        p_verifier: auth.verifier || null,
        p_uploader: auth.uploaderId || null,
      });
      const ok = !!data?.ok;
      const paths = data?.paths || [];
      if (ok && paths.length) {
        try {
          await supabase.storage.from(bucket).remove(paths);
        } catch {
          /* 文件删不掉不影响记录删除 */
        }
      }
      return { ok, paths };
    },

    async updateMedia(id, auth = {}, patch = {}) {
      const data = await call('update_photo_media', {
        p_id: id,
        p_verifier: auth.verifier || null,
        p_uploader: auth.uploaderId || null,
        p_is_public: !!patch.isPublic,
        p_pub_path: patch.pubPath || null,
        p_blur_path: patch.blurPath || null,
        p_enc_path: patch.encPath || null,
        p_iv: patch.iv || null,
        p_owner_hash: patch.ownerHash || null,
      });
      const ok = !!data?.ok;
      const oldPaths = data?.old_paths || [];
      if (ok && oldPaths.length) {
        try {
          await supabase.storage.from(bucket).remove(oldPaths);
        } catch {
          /* ignore */
        }
      }
      return { ok, oldPaths };
    },

    async getVault(verifier) {
      const data = await call('get_vault', { p_verifier: verifier });
      return data && data.salt ? { salt: data.salt } : null;
    },

    async createVault(verifier, salt) {
      await call('create_vault', { p_verifier: verifier, p_salt: salt });
      return true;
    },

    async isAdmin(verifier) {
      const data = await call('is_admin', { p_verifier: verifier });
      return !!data;
    },

    async removeObjects(paths) {
      if (!paths?.length) return;
      try {
        await supabase.storage.from(bucket).remove(paths);
      } catch {
        /* ignore */
      }
    },

    newId: uid,
  };
}
