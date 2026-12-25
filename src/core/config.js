// 站点文案与限制配置（改文案、改上限都在这里）
export const CFG = {
  siteName: '圣诞星光树',
  titleLines: ['把回忆，', '藏进一树星光。'],
  subtitle: '送给所有人的圣诞礼物',
  desc: '点一下圣诞树上的 ＋，把你的照片挂上去。',

  // ── 上传限制 ──
  nicknameMax: 16, // 昵称最多几个字
  blessingMax: 50, // 祝福语最多几个字
  passcodeMin: 4, // 提取口令最少几位
  maxTotal: 220, // 全站照片上限（含私密）
  perUploader: 35, // 同一浏览器上传上限
  maxUploadBytes: 2 * 1024 * 1024, // 压缩后的目标大小
  maxDim: 1440, // 压缩后最长边像素
  maxRawFileMB: 30, // 选择的原图最大体积

  // ── 加密参数 ──
  kdfVerifyIterations: 210000,
  kdfKeyIterations: 210000,

  // ── 管理员口令的校验哈希（只能校验，反推不出口令；口令本身不写进代码）──
  adminVerifier: 'e222c5597a5ddce4fddf51985784c51f8d7228adfb13f7492bc38e89c8e11f0d',

  // ── Supabase（在 .env.production 里配置；没配就自动进入本地演示模式）──
  supabaseUrl: (import.meta.env.VITE_SUPABASE_URL || '').trim(),
  supabaseAnonKey: (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim(),
  bucket: 'photos',
};

export const isCloudMode = () => Boolean(CFG.supabaseUrl && CFG.supabaseAnonKey);
