// 用法：node scripts/admin-hash.mjs <口令>  → 打印管理员口令的校验哈希（写进 supabase/schema.sql 与 src/core/config.js）
import { pbkdf2Sync, randomBytes } from 'node:crypto';

const passcode = process.argv[2];
if (!passcode) {
  console.error('用法: node scripts/admin-hash.mjs <口令>');
  process.exit(1);
}
const iterations = 210000;
const salt = Buffer.from('xmas-star-tree|verify|v1', 'utf8');
const hash = pbkdf2Sync(passcode.normalize('NFKC').trim(), salt, iterations, 32, 'sha256').toString('hex');
console.log(hash);

// 附赠：生成一个随机管理员口令（可选）
if (process.argv.includes('--gen')) {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(12);
  let s = '';
  for (let i = 0; i < 12; i++) {
    if (i === 4 || i === 8) s += '-';
    s += alphabet[bytes[i] % alphabet.length];
  }
  console.log('随机口令:', s);
}
