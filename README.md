# 圣诞星光树 ✦

> 把回忆，藏进一树星光。送给所有人的圣诞礼物。

一个可以**滚动驱散星尘、聚成一棵圣诞树**的互动多页面网站：点树上的发光 **＋** 上传自己的照片，照片会变成一颗颗金色发光星星挂上树冠，所有人打开链接都能看到；上传时可以填昵称和一句祝福，也可以选择**仅自己可见**（树上只显示模糊星星剪影，输入提取口令才看得到原图）。

- 在线地址（部署后）：`https://<你的 GitHub 用户名>.github.io/<仓库名>/`
- 技术栈：Vite（多页面构建）+ 原生 JS/CSS（Canvas 2D 场景）+ Supabase（Postgres + Storage）+ GitHub Pages

![封面](./public/og-cover.png)

---

## 页面结构（多页面 MPA）

每个顶栏菜单都是一个**独立的 html 文件**，点击整页跳转，不是在单页里平滑滚动：

| 菜单 | 文件 | 内容 |
| --- | --- | --- |
| 封面 | `index.html` | 主文案 + 一棵完整亮起的圣诞树（会随风轻摆、星光闪烁）；向下滑 / 手指上滑 → 余下的照片星星逐个亮起（点星星可直接看大图） |
| 圣诞树 | `tree.html` | 滚动驱动：星尘散落 → 聚成圣诞树 → 照片星星亮起；有发光 **＋** 上传按钮 |
| 照片墙 | `wall.html` | 所有公开照片的卡片墙，点卡片看大图 |
| 祝福墙 | `bless.html` | 所有带祝福语的公开照片，按祝福语卡片展示 |

---

## 功能一览

| 模块 | 说明 |
| --- | --- |
| 星空场景 | Canvas 绘制雪夜冷杉：分层夜空、闪烁星空、星云、流星、逐针生长的高冷杉、冰蓝/暖金螺旋灯带、雪地礼盒、树顶金星、飘雪 |
| 滚动驱动（圣诞树页） | 页面撑出约 2 屏滚动行程：起始是四散星尘，向下滑动（手机就是手指上滑）→ 星尘汇聚、冷杉逐针长成、灯带绕上、照片星星逐个亮起；长成后树会极轻微随风摇摆 |
| 封面滚动点亮 | 封面进页面就是长成、亮灯的树 + 一部分照片星星；再向下滑约一屏 → 余下照片星星从树上逐个弹出亮起，直到挂满 |
| 照片星星 | 每张照片被裁成五角星挂在树冠上：亮金描边 + 常驻呼吸光晕 + 右上角闪烁星芒；自动分配位置避开重叠 |
| 上传照片 | 点树上漂浮的发光 **＋** 或封面按钮：选图 / 拖拽、自动压缩到 2MB 内、填昵称（≤16 字）和祝福（≤50 字） |
| 公开照片 | 挂在树上，所有人可见；出现在「照片墙」和「祝福墙」 |
| 仅自己可见 | 照片在浏览器里用口令（AES-GCM 256）加密后才上传，云端只有密文；树上只显示模糊星星 + 小锁，输对口令才在本地解开原图 |
| 提取口令 | 第一次用口令上传私密照时自动建立「口令库」；之后在任意设备输入这个口令，就能查看、删除、公开/隐藏你的全部私密照片 |
| 我的照片 | 右上角 ✦ 图标 → 输入口令 → 管理面板：查看 / 删除 / 公开⇄私密 切换 |
| 管理员口令 | 另一个口令，解锁后能删除任何照片（防止有人传不合适的图），但解不开别人的私密原图 |
| 背景音乐 | Web Audio 现场合成的八音盒版《Jingle Bells》，无音频文件、无版权问题；首次交互后自动响起，右上角可开关 |
| 分享卡片 | `index.html` 里带 og / twitter 卡片 meta，发微信/QQ 链接会显示标题、描述和封面图 |

---

## 目录结构

```
xmas-star-tree/
├─ index.html                 # 封面页入口
├─ tree.html                  # 圣诞树页入口（滚动驱动）
├─ wall.html                  # 照片墙页入口
├─ bless.html                 # 祝福墙页入口
├─ package.json
├─ vite.config.js             # 多页面 input（index/tree/wall/bless）+ base: './'
├─ .env.example               # Supabase 配置样例（复制成 .env.production）
├─ .github/workflows/deploy.yml  # 推到 main 自动构建并发布 GitHub Pages
├─ public/
│  ├─ favicon.svg
│  ├─ og-cover.png            # 分享卡片封面
│  └─ .nojekyll
├─ scripts/
│  └─ admin-hash.mjs          # 生成/校验管理员口令哈希的小脚本
├─ supabase/
│  └─ schema.sql              # 建表 + RLS + RPC 函数 + 存储桶，一次粘贴执行
└─ src/
   ├─ pages/                  # 四个页面各自的入口（各自 import 需要的样式）
   │  ├─ index.js             # 封面：整棵亮灯的树 + 滚动点亮余下星星（p0 0.82 → p1 0.985）+ 照片点击
   │  ├─ tree.js              # 圣诞树：滚动进度、＋球定位、上传面板
   │  ├─ wall.js / bless.js   # 照片墙 / 祝福墙：渲染卡片
   │  └─ sky.js               # 内页的轻量星空 + 飘雪背景
   ├─ core/
   │  ├─ config.js            # 文案与所有上限配置
   │  ├─ chrome.js            # 4 个页面共用的外壳：菜单高亮、页脚、口令/音乐按钮
   │  ├─ store.js             # 极简全局状态 + 订阅
   │  ├─ crypto.js            # 口令→校验哈希、口令+盐→AES-GCM 密钥、加解密
   │  ├─ image.js             # 图片压缩、模糊剪影生成
   │  └─ utils.js             # 工具函数
   ├─ scene/
   │  ├─ firScene.js          # 高质感冷杉场景：夜空、逐针生长、灯带、照片星星、星星光晕、礼盒、飘雪
   │  ├─ scene.js             # TreeView：rAF 主循环、滚动进度、命中检测、悬停提示
   │  ├─ geometry.js          # 圣诞树尺寸与位置（封面 / 内页两种布局）
   │  └─ starfield.js         # 星空 / 星云 / 流星 / 飘雪
   ├─ data/
   │  ├─ service.js           # 业务层：上传/加密/解锁/删除/切换可见性
   │  ├─ cloudAdapter.js      # Supabase 适配器（全部走 RPC）
   │  ├─ localAdapter.js      # 本地演示适配器（localStorage）
   │  └─ demoSeed.js          # 演示模式下的 8 张示例明信片
   ├─ ui/
   │  ├─ uploadPanel.js       # 上传面板
   │  ├─ lightbox.js          # 看大图 / 解密 / 管理按钮
   │  ├─ passcode.js          # 口令弹窗 + 我的照片面板
   │  ├─ cards.js             # 照片墙卡片 / 祝福墙卡片 DOM
   │  ├─ music.js             # 八音盒合成器
   │  ├─ modal.js             # 弹层 / Esc 栈 / 按钮忙碌态
   │  ├─ toast.js / icons.js
   └─ styles/
      ├─ base.css             # 变量、重置、顶栏与菜单、按钮
      ├─ hero.css             # 封面页文案排版（index.html）
      ├─ pages.css            # 圣诞树页 / 照片墙 / 祝福墙 / 卡片 / 页脚
      └─ components.css       # ＋球、上传面板、看大图、口令面板、toast
```

---

## 本地运行

需要 Node.js 18+。

```bash
npm install
npm run dev        # http://127.0.0.1:5173
```

**没配置 Supabase 时会自动进入「本地演示模式」**：数据存在浏览器 localStorage 里，并自动生成 8 张示例明信片，树一打开就是亮的，方便直接看效果（页脚会出现一个小小的「本地演示模式」标记）。本地模式下同样可以完整体验上传、私密口令、我的照片、管理员删除。

---

## 接入 Supabase（约 5 分钟）

1. 打开 <https://supabase.com> 注册 / 登录（可用 GitHub 账号），**New project**：
   - 名字随意，比如 `xmas-star-tree`
   - Region 建议 **Southeast Asia (Singapore)** 或 **Northeast Asia (Tokyo)**
   - 设置数据库密码并记好，等 1~2 分钟项目就绪
2. 左侧 **SQL Editor → New query**，把 `supabase/schema.sql` 全文粘贴进去 → **Run**。
   成功后会建好 `photos` / `vaults` / `app_config` 三张表、7 个 RPC 函数、`photos` 存储桶和访问策略。
3. 左下 **Project Settings → API**（新版在 **Project Settings → Data API**），复制：
   - **Project URL** → `VITE_SUPABASE_URL`
   - **anon public** key → `VITE_SUPABASE_ANON_KEY`
4. 在项目根目录新建 `.env.production`（可从 `.env.example` 复制）：

   ```env
   VITE_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
   ```

   > anon key 是设计上公开的密钥，真正的权限由 `schema.sql` 里的 RLS + RPC 控制，提交进仓库没问题。
5. `npm run build`，`.env.production` 里的值会在构建时注入。

---

## 发布到 GitHub Pages

仓库已带好 `.github/workflows/deploy.yml`：推送到 `main` 分支后自动 `npm ci && npm run build` 并发布到 Pages。

```bash
git init -b main
git add .
git commit -m "feat: 圣诞星光树"
git remote add origin https://github.com/<你的用户名>/<仓库名>.git
git push -u origin main
```

然后到仓库 **Settings → Pages → Build and deployment → Source** 选 **GitHub Actions**（只需一次）。
等 Action 跑完（约 1 分钟），访问：

```
https://<你的用户名>.github.io/<仓库名>/
```

> 想用自定义域名：Settings → Pages → Custom domain 填上即可；`vite.config.js` 用的是相对路径 `base: './'`，不用改。
> 也可以把 `index.html` 里 `og:image` / `og:url` 改成最终线上地址，分享卡片会更准确。

---

## 口令与隐私说明

- **提取口令**：上传私密照时自己设定（≥4 位）。浏览器里做两件事：
  1. `PBKDF2(口令)` → 校验哈希 `verifier`（用来认出"这是同一个口令"，无法反推口令）；
  2. `PBKDF2(口令, 随机盐)` → AES-GCM 256 密钥，照片压缩后的字节用它在浏览器里加密，云端只存密文。
- **云端看不到原图**：私密照仅上传加密后的 `.bin` 和一张 22px 宽的模糊剪影；数据库里也不存口令。
- **模糊剪影**：按你的要求，私密照片在树上会显示一颗模糊的小星星 + 小锁，别人点开提示需要口令，猜不出口令就看不到原图。
- **跨设备**：在任意设备输入同一口令 → 校验哈希命中 → 取回盐 → 本地派生密钥 → 解密原图、管理全部私密照。
- **忘记口令无法找回**（没有服务器端后门），请自行牢记。
- **管理员口令**：见项目根目录 `ADMIN-PASSCODE.txt`（已被 `.gitignore` 忽略，**不会**提交到 GitHub，别误传）。
  管理员模式可删除任意照片，但不能解密别人的私密原图。想换口令：`node scripts/admin-hash.mjs 新口令` 得到新哈希，替换 `supabase/schema.sql` 与 `src/core/config.js` 中的值，并在 SQL Editor 执行：
  ```sql
  update public.app_config set value = '新哈希' where key = 'admin_hash';
  ```
- **已知取舍**（小型礼品站点的简化）：
  - 删除存储对象依赖 `storage.objects` 的删除策略，极端情况下（记录删了、文件没删掉）只会留下孤立文件，不影响使用；
  - 由于 `anon key` 公开，恶意用户理论上可以直接调用 RPC 刷上限内的照片；已内置全站 200 张 / 每浏览器 30 张的限制，管理员可随时删除。
  - 口令的校验哈希会作为 RPC 参数传输（HTTPS 加密）；如果有人拿到数据库且口令很弱，存在离线爆破风险，建议口令用 6 位以上、别用 `1234`。

---

## 常用自定义

全部集中在 `src/core/config.js`、各页面 `.html` 和 `firScene.js`：

| 想改什么 | 改哪里 |
| --- | --- |
| 页面标题 / 菜单文案 | `index.html`、`tree.html`、`wall.html`、`bless.html` 顶栏里的 `.mainnav` 与 `<title>` |
| 主标题 / 副标题 / 描述 | `index.html` 里 `.hero-title`、`.hero-sub`、`.hero-desc`，以及 `<meta>` |
| 分享卡片标题、描述 | `index.html` 的 `og:title`、`og:description`，图片替换 `public/og-cover.png` |
| 昵称 / 祝福字数上限 | `config.js` 的 `nicknameMax`、`blessingMax`（同步改 `schema.sql` 的 `left(..., 24/100)` 截断长度） |
| 照片上限 | `config.js` 的 `maxTotal`、`perUploader`（同步改 `schema.sql` 中 `create_photo` 的 220 / 35） |
| 压缩尺寸 / 体积 | `config.js` 的 `maxDim`、`maxUploadBytes` |
| 圣诞树大小 / 位置 | `src/scene/geometry.js` 的 `computeLayout` |
| 树光效强弱 / 星星大小 | `src/scene/firScene.js` 里的透明度数值、`buildOrnamentSprite` 的 `rim`/`gold`、`setPhotos` 的 `19 * (0.64 + 0.6 * t)` |
| 星星光晕 / 星芒 | `firScene.js` 的 `_drawOrnaments` 里 `halo` / `gr` 与星芒段 |
| 封面滚动点亮 | `src/pages/index.js` 里 `TreeView` 的 `p0` / `p1`（0.82 = 初始已长成并亮起约六成照片星星，0.985 = 全部亮起），滚动行程由 `hero.css` 的 `.hero-page { height: 200vh }` 决定；照片星星的出现时间在 `firScene.js` `setPhotos` 的 `birth` |
| 音乐旋律 | `src/ui/music.js` 的 `MELODY`、`CHORDS`、`_beat`（每拍秒数） |
| 示例照片 | `src/data/demoSeed.js` |

---

## 常见问题

**Q：打开后页面提示「数据库还没初始化」？**
A：说明 `.env.production` 里 URL / key 填对了，但 `supabase/schema.sql` 还没在 SQL Editor 里执行，或执行时报错中断了。重新整段执行一次即可（脚本可重复执行）。

**Q：上传报「上传失败」/ 403？**
A：检查 Storage 的 `photos` 桶是否存在且为 public。`schema.sql` 末尾会自动创建桶和策略；如果你手动建过同名桶，把桶设为 Public 并再执行一次脚本末尾的策略段。

**Q：私密照片为什么显示模糊？**
A：这是设计：别人只能看到模糊剪影，只有输对提取口令的人（在「看大图」里点「输入口令查看原图」，或右上角 ✦ 解锁后）才会在本地解密出原图。

**Q：手机上滑动不流畅 / 卡顿？**
A：场景会按屏幕尺寸自动减少星点数量，DPR 上限 2。低端机可把 `src/scene/starfield.js` 的星点密度调小，或在 `src/scene/scene.js` 里把 `dpr` 上限从 2 改成 1.5。

**Q：想清空所有线上数据？**
A：在 SQL Editor 执行 `delete from public.photos; delete from public.vaults;`，再到 Storage 的 `photos` 桶里把 `pub/ blur/ enc/` 目录清空（或直接 `delete from storage.objects where bucket_id = 'photos';`）。

---

## 许可

仅用于个人节日分享。示例文案来自短视频模板，字体使用各系统自带宋体/黑体，音乐为公共领域旋律的现场合成，无第三方版权素材。
