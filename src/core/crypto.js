// 浏览器端加密工具：口令 → 校验哈希（verifier）；口令 + 盐 → AES-GCM 密钥
// 口令本身永远不会离开浏览器，云端只拿到哈希和密文
import { CFG } from '../core/config.js';

const te = new TextEncoder();

export function normalizePasscode(raw) {
  return String(raw ?? '').normalize('NFKC').trim();
}

export function toB64(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < u8.length; i += CH) {
    s += String.fromCharCode.apply(null, u8.subarray(i, i + CH));
  }
  return btoa(s);
}

export function fromB64(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function pbkdf2(password, saltBytes, iterations) {
  const base = await crypto.subtle.importKey('raw', te.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations, hash: 'SHA-256' },
    base,
    256
  );
  return new Uint8Array(bits);
}

/** 口令的确定性校验值：只用来判断"是不是同一个口令"，不能反推口令 */
export async function computeVerifier(passcode) {
  const bytes = await pbkdf2(normalizePasscode(passcode), te.encode('xmas-star-tree|verify|v1'), CFG.kdfVerifyIterations);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** 每条口令独立的随机盐（16 字节，base64） */
export function newVaultSalt() {
  return toB64(crypto.getRandomValues(new Uint8Array(16)));
}

/** 由口令和盐派生 AES-GCM 256 密钥 */
export async function deriveVaultKey(passcode, saltB64) {
  const bits = await pbkdf2(normalizePasscode(passcode), fromB64(saltB64), CFG.kdfKeyIterations);
  return crypto.subtle.importKey('raw', bits, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function encryptBytes(key, data) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data);
  return { ivB64: toB64(iv), cipher };
}

export async function decryptBytes(key, ivB64, cipher) {
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(ivB64) }, key, cipher);
}
