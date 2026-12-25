import { uid } from './utils.js';

const UPLOADER_KEY = 'xmas_star_uploader_id_v1';
const MUSIC_KEY = 'xmas_star_music_v1';

function getUploaderId() {
  try {
    let id = localStorage.getItem(UPLOADER_KEY);
    if (!id) {
      id = uid();
      localStorage.setItem(UPLOADER_KEY, id);
    }
    return id;
  } catch {
    return uid();
  }
}

export const store = {
  state: {
    mode: 'local', // 'cloud' | 'local'
    ready: false,
    photos: [], // 全站照片（含私密，私密只有密文路径和模糊图）
    uploaderId: getUploaderId(),
    // 口令会话
    verifier: null,
    vaultSalt: null,
    key: null, // CryptoKey
    unlocked: false,
    admin: false,
    // 全局
    musicWanted: (() => {
      try {
        return localStorage.getItem(MUSIC_KEY) !== '0';
      } catch {
        return true;
      }
    })(),
  },
  _listeners: new Set(),
  set(patch) {
    Object.assign(this.state, patch);
    for (const fn of this._listeners) fn(this.state);
  },
  on(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  },
  setMusicWanted(v) {
    this.state.musicWanted = v;
    try {
      localStorage.setItem(MUSIC_KEY, v ? '1' : '0');
    } catch {
      /* ignore */
    }
  },
  lockVault() {
    this.set({ verifier: null, vaultSalt: null, key: null, unlocked: false, admin: false });
  },
};
