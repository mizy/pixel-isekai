# 素材清单（asset-manifest）

## Web 当前版本

优先读取 `public/assets/monsters/{slime,goblin}.png`。两张均为 1152×384 透明图，每格 72×96。行按下、上、左、右排列，列按走 4、待机 2、攻击 4、施法 4、受击 2 排列。源文件为 `scripts/enemy-sprites.mjs`，由 `pnpm assets` 一并生成。旧版 `sprites` 下同名文件保留解码失败回退。

首领、擦除者和五类掉落图标由 `src/assets/atlases/` 绘制。地牢静态陈设由 `src/world/dungeons/` 绘制。完整复查见[Web 美术与动作验收](web-animation-review.md)。以下按原发布版本保留历史记录。


> **来源分三类（2026-12-21 高清升级）**：
> 1. **AI 生成角色美术**：9 位角色 + 现代装主角 hero-civil（共 10 张）的 **3× 精灵表（72×96/帧，1152×384）**、**512×512 高清对话头像**与主角 **404×1024 全身立绘**由 **豆包网页版 · Seedream 5.0 Flash**（`pnpm doubao:image --new-chat`）生成，再经仓库内 `scripts/ai-art/build.mjs` 从 2048 原图重新采样：HSV 色键、去溢色/去噪、网格校验、面积均值缩放、≤32 色量化后落盘至 `public/assets/ai/`（详见 §0-HD 与 §0）。配置/提示词见 `scripts/ai-art/characters.json`，成品清单见 `scripts/ai-art/manifest.json`，流程说明见 `docs/art/ai-pipeline.md`。**AI disclosure：这部分角色图由 AI 生成**（非手绘、非程序化）；原始 2048px 生成图体积大，只留在 `.verify/ai-art/raw/`（`.gitignore`）不入库。
> 2. **AI 生成环境美术（2026-12-21，高清 3×）**：24 格 **48×48** 地形 tileset（384×192）、11 栋建筑（冒险者公会/铁匠铺/醉月鹿酒馆/星辉魔法塔/6 民居/腐朽地牢入口）、4 个集市摊位、12 类场景道具与 **1440×810** 标题全景（HD 建筑/道具为逻辑尺寸 ×3），由 **豆包网页版 · Seedream 5.0 Flash** 生成宏观概念稿/标题全景/地形表/材质表/部件表共 11 张源图，再由 `scripts/ai-art/env-build.mjs` 按 `scripts/ai-art/env-kit.json` 配方拼装（镜像无缝、HSV 色键、裁切缩放、调色板量化、部件合成）落盘至 `public/assets/ai/env/`。提示词与来源见 `scripts/ai-art/env.json`、`scripts/ai-art/env-manifest.json`，流程见 `docs/art/ai-pipeline.md`。**AI disclosure：这部分环境美术由 AI 生成并拼装**；原始图只留 `.verify/ai-env/raw/`（`.gitignore`）不入库。详见 §0B。
> 3. **程序化原创美术**：9-slice 面板、图标、地块（16×16 回退）、旧 40×40 头像底表（仅小图标/缺图回退）、`portraits-hd/scene-12/13.png`（512 旧卷轴/世界边缘徽记）、史莱姆/哥布林精灵表（24×32 帧，3× 最近邻放大）、建筑/世界/标题背景（AI 缺图回退）、现代序章回退（key art 缺图回退）、地牢内部、擦除团/哥布林王、运行时特效与音频，仍由 `scripts/generate-assets.mjs` 与源码内 Canvas/WebAudio 程序化绘制/合成（无外部素材、无新增依赖）。
>
> 许可证随项目：可自由用于本项目及后续修改（Original / Project-owned；AI 生成部分按所用服务条款，项目不声称排他版权）。
> 重新生成：`pnpm assets` 重画程序化素材（确定性，无网络）；`pnpm ai-art:build` 重切 AI 角色成品（读取 `.verify/ai-art/raw/`）；`pnpm ai-env:build` 重切/拼装 AI 环境成品（读取 `.verify/ai-env/raw/`）；`pnpm ai-art:generate` / `pnpm ai-env:generate` 串行重新生图（需 CAH 豆包链路）。**`pnpm assets` 不触碰 `public/assets/ai/`，不会冲掉 AI 角色/环境成品。**

> **v1.2 新增（2026-12-22）**：第一幕现代幕 `public/assets/ai/modern/{keyart,phone,canvas,window}.png`（豆包 Seedream 5.0 Flash）与现代装主角 `sprites/hero-civil.png` / `portraits-hd/hero-civil.png`；原始图 `.verify/ai-modern/`、`.verify/ai-art/raw/hero-civil-*`，配置 `scripts/ai-art/modern.json`、`characters.json`（`hero-civil`），清单 `scripts/ai-art/modern-manifest.json`、`manifest.json`。详见文末 **§0-V12**。
>
> **v1.6 新增（2026-12-23）**：主角动作表 `public/assets/ai/sprites/hero-actions.png` 与 `hero-civil-actions.png`（4×4，288×384，72×96/帧，≤32 色；行=down/up/left/right，列=普攻 1/2/3 段 + 跳斩），由豆包 Seedream 5.0 Flash 生成（`--asset actions`）并经 `build.mjs` 切片；原始 2048 图在 `.verify/ai-art/raw/{hero,hero-civil}-actions.png`（不入库）；配置见 `characters.json`（`actionPromptTemplate`/`actions`），清单见 `manifest.json`，布局见 `src/asset-meta.json#actionSheet`。**AI disclosure：动作表由 AI 生成**。基础瓦片（草地/土路/石板/水面/森林/遗迹/木地板 + 墙体/屋顶材质）继续使用 2026-12-21 豆包 env 管线产出的 `public/assets/ai/env/tileset.png`（24 格，384×192）。

## 0-HD. 高清渲染 / 资产 / 字体升级（2026-12-21 晚，当前生效口径）

- **逻辑分辨率与渲染**：逻辑坐标仍 **480×270**；`src/main.ts` 按「CSS 显示尺寸 × devicePixelRatio」动态设置 canvas backing，上限 **6× / 2880×1620**，随后 `ctx.setTransform(scale,0,0,scale,0,0)`。
  - 1440×810 DPR1 → backing **1440×810（3×）**；1920×1080 DPR1 → **1920×1080（4×）**；1440×810 DPR2 → **2880×1620（6× 上限）**；触屏 844×390 DPR2 → CSS 679×382、backing **1358×764（≈2.83×，保持 16:9）**。
  - CSS 移除 `image-rendering: pixelated/crisp-edges`（改 `auto`）；文字不再在 480×270 低清画布上栅格化后放大，而是在最终物理像素上原生抗锯齿渲染。
  - 像素美术 `imageSmoothingEnabled=false`（3× 资产在 3× backing 下 1:1，4×/6× 下最近邻整数/非整数放大）；对话头像与全身立绘使用 `imageSmoothingEnabled=true; imageSmoothingQuality="high"` 缩小 512/1024 插画，避免 nearest 丢笔画。
- **角色高清重切（`scripts/ai-art/build.mjs`，HD=3）**：
  - 精灵表 **1152×384**（16 列 × 4 行，**72×96/帧**，脚底基线 y=84，水平居中 x=36），行序/列语义/镜像/动作派生规则不变；每张 ≤**32 色**；alpha 0/255；背景残留 0。
  - 高清对话头像 `public/assets/ai/portraits-hd/<id>.png`：**512×512** 透明 PNG，9 位角色（hero/mira/balo/lily/luna/rosa/aila/roland/geln），取 4×2 表情表 `pick=1`（smile）格，**按完整人物 bbox 等比入 512 方图（留 3.5% 边距）**，不再裁脸/裁帽/裁肩（米拉/露娜已修复）；每张 ≤32 色。
  - 场景头像 `portraits-hd/scene-12.png`（旧卷轴）与 `scene-13.png`（世界边缘）：**512×512** 程序化高清像素徽记（由 `scripts/ai-art/build-scene-portraits.mjs` 生成），对话不再回退 40×40 小表。
  - 旧 `public/assets/ai/portraits.png`（160×160 / 40×40 格）与 `ui/portraits.png` 保留作小图标/非常规索引回退，**对话不用于 9 位主要角色与旧卷轴/世界边缘**。
  - 主角全身立绘：豆包源图 `.verify/ai-art/raw/hero-fullbody.png`（2048×2048）→ `public/assets/ai/hero-fullbody.png`（**404×1024**，透明 PNG，≤32 色）；行囊「4 角色」页显示在 142×188 逻辑展示框内（约 70×178 逻辑像素，3× 下约 210×534 物理像素），不拉伸不遮挡。
  - 采样方法：2048 原图 → HSV chroma key（品红/纯绿）+ 暗部阴影 catch + 2px 去溢色 + 连通域去噪 → 面积均值缩小（保细节）→ alpha 二值化 → median-cut + Lloyd k-means ≤32 色。
- **环境高清重切（`scripts/ai-art/env-build.mjs`，HD=3）**：
  - tileset **384×192**（8×4，**48×48/格**，24 格语义不变，≤64 色）；中心 24×24 镜像实现无缝（void 格不镜像）。
  - title **1440×810**（480×270 ×3，≤160 色）；材质 96×96（逻辑 32×32，≤40 色）；部件从原格重采样到 `spec×3`（≤64 色）；建筑/道具在 3× 像素缓冲上用 HD 纹理/HD 部件拼装 + 2px 靛蓝描边 + ≤48–64 色量化。示例尺寸：guild **576×630**、tower **288×732**、house_0 **336×420**、tree_0 **102×126**、fountain **168×192**、stall_0 **144×108**。
  - `public/assets/ai/env/env.json`：`hdScale: 3` + 逻辑 `ox/oy` 锚点（占地/碰撞/门位/小地图数据不变）。`src/world.ts` 改为 **16×16 瓦片分块 HD 预渲染**（每块 768×768 3× 缓冲，LRU 最多 12 块），每帧只画可见块；`drawEnvSprite` 按 `naturalWidth / hdScale` 还原逻辑尺寸。
- **对话头像与行囊 UI**：
  - 对话框 `(8,174) 464×90`：**80×80 逻辑像素高清头像**（3× 下 240×240 物理像素；512 源图高质量缩小），12px 名牌 + 12px 正文（>4 行自动降 11px×5 行），长句自动换行；19 个语音/节拍提示；不再使用 40×40 图放大。
  - 行囊面板 `(24,4) 432×262`：**4 页签**（1 背包 / 2 技能 / 3 装备 / 4 角色；1–4 或 Q/E）；角色页左立绘 + 右属性摘要/装备槽；右上角「关闭」热区；触屏绘制「关闭」按钮。
- **文字大小**：正文/对话/提示/按钮/行囊属性 10–12px（对话 12px，必要时 11px×5 行；Toast 10px×2 行；帮助 10 行 10px；标题 15–34px）；文本色 `#f5f3ea`、暗文 `#c6cce8`；行高/内边距/面板尺寸同步调整，长句自动换行不裁切。
- **触屏弹窗**：`body[data-game-mode]` 在 dialogue/panel/help/shop/anchor/slots/ending 时隐藏虚拟摇杆/按键，改用画布热区（对话轻点推进；行囊点页签/技能行/右上角关闭/点提示条读卷轴；帮助轻点返回；交易/锚点点行、点面板外离开；槽位/终章按钮点击）；pause/title/play/prologue 保留控件。
- **验收证据**：`node scripts/ai-art/verify-hd-shots.mjs http://localhost:5184` → **20 项检查全过、33 张截图**（`.shots/hd-*.png`、`.shots/hd-compare.png`、`.shots/hd-style-sample.png`），报告 `.verify/hd-report.json`；`node scripts/playtest.mjs http://localhost:5184` **98/98**、0 console/page errors。完整参数/色数/尺寸见 `.verify/hd-report.json` 与 `scripts/ai-art/manifest.json`、`env-manifest.json`。

## 0. AI 角色美术（2026-12-21，优先级 1 全部 9 位）

- 模型：**豆包 · Seedream 5.0 Flash**（网页版，`pnpm doubao:image --new-chat`；无参考图，纯文本提示词）；所有生成均为 `provider=doubao`，本次未触发拒图、未调用 CodeBuddy 兜底、未用 HF/千问。
- 生成日期：2026-12-21。提示词：`scripts/ai-art/characters.json` 内 `walkPromptTemplate` / `facePromptTemplate` + 各角色 `description` 与 `bg`；每角色实际 prompt、原始文件相对路径/sha256、最终文件、镜像策略、调色板与校验结果见 `scripts/ai-art/manifest.json`（生成日志 `.verify/ai-art/generation-log.json` 不入库）。
- 切片/后处理脚本：`scripts/ai-art/build.mjs`（HD 3×，可复跑、确定性；校验失败不使用坏图覆盖已有成品）；立绘生成：`scripts/ai-art/generate-extra.mjs`；场景头像：`scripts/ai-art/build-scene-portraits.mjs`；复核脚本：`scripts/ai-art/verify-hd-shots.mjs`（当前）与 `verify-shots.mjs`（历史）。
- 规格（HD 3×）：`1152×384`、透明底、`16 列 × 4 行`、单帧 `72×96`（逻辑 24×32 ×3）；行顺序 `0 down / 1 up / 2 left / 3 right`（`left` 由 `right` 水平镜像，保证左右一致）；列 `0–3` 行走 4 帧、`4–5` 待机（walk 0/2）、`6–9` 攻击（walk 0–3 + 水平朝向前冲位移）、`10–13` 施法（walk 0/2/0/2 + 前方光球）、`14–15` 受击（walk 0 + 红 tint）。脚底基线 `y=84`：全部 64 帧最底不透明行严格为 `y=83`（逻辑 27×3），水平居中 `x=36`。
- 每张精灵表独立量化 ≤**32 色**，高清对话头像 ≤**32 色**、全身立绘 ≤**32 色**（median-cut + Lloyd 迭代，无抖动）；alpha 仅 0/255；量化后强背景色残留检查为 0。
- 16 格行走网格全部通过：每格有前景、bbox 不触格边、水平居中（偏移 ≤16% 格宽）、高度占比 28%–97%；9 角色共 144/144 格通过。失败重出记录：露娜首张 walk 表法杖横向触格边（12/16 格校验失败），弃用并保留在 `.verify/ai-art/raw/rejected-luna-walk-1.png`；补充“法杖竖持、格内留白”提示重生后 16/16 通过。
- 色键策略：按边框像素估计背景色相（品红 ≈307° / 纯绿 ≈120°）→ HSV 色相+亮度 key（含暗部地面阴影偏色）→ 连通域去噪 → 边缘 2px 去溢色/清毛边。艾拉带品红/青故障像素，用纯绿 `#00FF00` 背景；红/紫/绿系角色也分别选用不冲突的绿/品红背景（见下表）。
- 头像（HD）：4×2 表情表（neutral / smile / grin / surprised / worried / determined / hurt / angry），取 `pick=1`（smile）格 → 完整人物 bbox 等比入 512×512 透明方图（不再 40×40 裁脸）→ `public/assets/ai/portraits-hd/<id>.png`；索引 `0,1,2,4,5,6,8,9,10` 对应 9 位角色，`12/13` 对应程序化场景徽记 `scene-12/13.png`。旧 `public/assets/ai/portraits.png`（160×160，40×40 格）仍写入并保留作小图标/非常规索引回退。
- 主角全身立绘：`public/assets/ai/hero-fullbody.png`（404×1024，透明，≤32 色），来源 `.verify/ai-art/raw/hero-fullbody.png`（豆包 Seedream 5.0 Flash，`extra-generation-log.json`）。

| 角色 | AI 精灵表（`public/assets/ai/sprites/`） | 运行时映射 | 背景 key | 头像索引 | 备注 |
|---|---|---|---|---|---|
| 主角 hero | `hero.png` | 玩家 `hero` | 品红 `#FF00FF` | 0 | 深蓝短发+青头带、蓝斗篷青边、短剑；walk 源复用已验证样张 `/tmp/cah-art/doubao-result-1.png` |
| 米拉 mira | `mira.png` | `mira`（`world.ts` 已改，独立 sprite） | 品红 | 8 | 蓝宽檐帽+金羽、无胡子、蓝金制服 |
| 巴洛 balo | `balo.png` | `balo`（独立 sprite） | 品红 | 9 | 绿帽金羽+小胡子、厚外套/行囊 |
| 莉莉 lily | `lily.png` | `lily`（独立 sprite） | 绿 `#00FF00` | 10 | 红帽米色羽、无胡子、米色围裙 |
| 露娜 luna | `mage.png` | `mage` | 绿 | 4 | 紫尖顶帽/长袍、发光法杖；重生一次 |
| 罗莎 rosa | `innkeeper.png` | `innkeeper`（老皮复用） | 绿 | 5 | 发髻、红裙+米色围裙 |
| 艾拉 aila | `awakened.png` | `awakened` | 绿（避免品红被 key） | 6 | 白蓝发、兜帽、青色发光眼、衣角品红/青故障像素、法杖 |
| 罗兰 roland | `guard.png` | `guard`（芬/贝恩复用） | 绿 | 2 | 钢盔、红罩袍金边、长矛 |
| 格伦 geln | `villager.png` | `villager`（薇拉/托姆/妮可复用） | 品红 | 1 | 棕发/胡须/深色皮围裙黑铁匠；未单开 sprite，保留 villager 共享 |

- 加载优先级（`src/assets.ts`）：上述 sprite name 先加载 `assets/ai/sprites/<name>.png`（HD 表按 naturalWidth/16 自动识别源帧 72×96；程序化表按 24×32），缺失回退 `assets/sprites/<name>.png`（`mira/balo/lily` 再回退 `merchant.png`）；对话头像优先加载 `assets/ai/portraits-hd/<id>.png`（512），场景徽记 `scene-12/13.png`，仅非常规索引回退 `assets/ai/portraits.png` / `assets/ui/portraits.png`；主角立绘加载 `assets/ai/hero-fullbody.png`（缺失时角色页显示占位）。因此 `pnpm assets` 重画程序化素材后 AI 美术仍生效。
- 保留程序化：`merchant.png`（运行时无 NPC 使用）、`slime.png`、`goblin.png` 与全部旧程序化原图作为回退；程序化角色原图仍是 `pnpm assets` 的输出。优先级 2（敌人 goblin/slime 精灵表、哥布林王、擦除团 AI 化）本轮未做，仍为程序化。
- 已知限制：攻击/施法列仍由行走帧 + 前冲位移/前方光球衍生（未单独生成 action sheet）；主角全身立绘仅主角 1 张（米拉/艾拉等 NPC 高清立绘留作可选后续）；敌人 goblin/slime 仍为程序化 24×32 表，由 ctx 3× 最近邻放大，观感较 HD 角色略粗；原始生成图不入库，脱离 `.verify/ai-art/raw/` 时只能重跑生图或使用现有成品。
- 实机与构建验收（2026-12-21 高清升级后）：`pnpm typecheck`、`pnpm build` 通过；`node scripts/playtest.mjs http://localhost:5184` **98/98 检查通过**、console/page errors 为空；`node scripts/ai-art/verify-hd-shots.mjs http://localhost:5184` **20 项检查/33 张截图全过**（`.verify/hd-report.json`：9 张 512 头像 + 2 张场景徽记、1152×384 精灵表、384×192 tileset、1440×810 标题、404×1024 立绘、4 种 canvas backing 实测、触屏热区实测）；历史 `verify-shots.mjs` 保持可用。`pnpm assets` 不写 `public/assets/ai/`，`pnpm ai-art:build` / `pnpm ai-env:build` 幂等可重复跑。

## 0B. AI 环境美术（2026-12-21 追加，全部生效，无单项回退）

- 模型：**豆包 · Seedream 5.0 Flash**（网页版 `pnpm doubao:image --new-chat`，无参考图）；生成日期 **2026-12-21**；11 次调用全部 `provider=doubao`，未拒图、未触发 CodeBuddy、未用 HF。
- 源图（只留 `.verify/ai-env/raw/`，不入库；sha256/尺寸/提示词见 `scripts/ai-art/env-manifest.json` 与 `.verify/ai-env/generation-log.json`）：
  - `concept-world.png`（2048×2048）：世界全图宏观概念稿（晨星镇偏西中部、东森林+地牢、东南池塘、南侧月影河+木桥、西北遗迹、东北传送门、四周未加载棋盘格）——**只做美术蓝图，不作为游戏地面**。
  - `title-panorama.png`（2848×1600 → 裁 16:9 2844×1600 → 面积均值 **1440×810**）：标题全景关键视觉（左侧公会/魔法塔/暖窗/喷泉水晶剑，右侧森林与未加载故障消散）。
  - `tiles-grass/ground/stone/water.png`（4×2=8 格/张）：地形表，切格→面积均值 **48×48**→中心 24×24 镜像无缝→映射回原 24 个 `T` 骰引（`voidA/voidB/voidEdge` 不镜像，保留棋盘/故障语义）。
  - `textures.png`（4×2）：8 种屋顶/墙面材质（蓝瓦/赤陶瓦/木瓦/紫瓦/青瓦/蓝灰石砖/灰泥木骨架/粗石）。
  - `parts-town/town2/nature.png`（品红 `#FF00FF` 底）与 `parts-arcane.png`（纯绿 `#00FF00` 底），各 4×2=8 个独立部件：门×2、暖窗/暗窗、铁砧招牌/醉月鹿招牌、遮阳棚、木桶；木箱/铁砧/公会盾徽/公会旗/石烟囱/摊位柜台/手推车/提灯；橡树/松树/小树/灌木/栅栏段/路牌/苔石/魔法灯；断柱/古代石碑/水井/传送门石柱/魔晶/喷泉石盆/地牢石拱/水晶剑。
- 拼装与落盘：
  - `public/assets/ai/env/tileset.png`：**384×192 = 8×4，48×48/格（逻辑 16×16 ×3），24 格**，索引语义与程序化 tileset 完全一致（`T` 常量未改）；共用 ≤64 色调色板。世界地面/碰撞/小地图数据仍来自 `src/world.ts` 原有 `ground` 数组。
  - `public/assets/ai/env/title.png`：**1440×810**（480×270 ×3），≤160 色。
  - `public/assets/ai/env/buildings/`（均为逻辑尺寸 ×3 HD 像素）：`guild.png` 576×630、`smithy.png` 432×534、`tavern.png` 528×534、`tower.png` 288×732、`dungeon.png` 336×324、`house_0..5.png`（336×420 / 336×372 / 288×372 等，不同屋顶材质+窗型+烟囱方向+花箱色）；`env.json` 锚点 `ox/oy` 仍为逻辑像素（如 tower `oy=-108`），运行时按 `hdScale=3` 还原逻辑尺寸绘制。
  - `public/assets/ai/env/props/`：`stall_0..3.png`（四色遮阳棚由 AI 中性条纹按 `#c94a4a/#3f68b8/#4a8f52/#c99a3f` 染色）、`tree_0..2`、`pillar_0..3`（3=传送门晶柱）、`fence`、`barrel`、`crate`、`anvil`、`sign`、`well`、`grave`、`fountain`（AI 石盆+AI 水晶剑）、`board`（木板/告示纸代码补画）、`lamp`（AI 灯柱）、`portal`（AI 材质石台+符文盘代码补画），另有备用 `bush/handcart/boulder`。
  - `public/assets/ai/env/env.json`：运行时清单（文件 + 逻辑 `ox/oy` 锚点 + `hdScale:3` + `logicalTileSize:16`）；`src/assets.ts` 读取后加载，`src/world.ts` 仅替换 `drawBuilding/drawStall/drawProp/灯杆/传送门底座` 外观（静态世界改为 16×16 瓦片分块 3× 预渲染 + LRU 缓存），`src/ui.ts` 标题优先绘制该全景后仍叠画标题字/菜单/右缘未加载棋盘/主角/史莱姆/萤火；**建筑占地、碰撞、NPC 坐标、任务点、门位、小地图生成逻辑均未改**。
  - 实机/系统叠加仍程序化：夜间暗幕与灯晕、水面闪光、传送门旋涡、裂隙故障像素、萤火、HUD/菜单/对话/提示。
- 拼装校验：`env-build.mjs` 逐格输出报告 `.verify/ai-env/build-report.json`（4 张地形表共 32 格 → 24 个 tile 索引、8 格材质、32 个部件格全部切格/色键成功；0 警告、0 缺件）；联系表 `.shots/ai-env-contact-sheet.png`（1640×4200：HD tileset 1.5× 预览、8 个 8×8 平铺预览、标题 0.5× 预览、概念稿、建筑/道具/部件 1× 原生 HD）。
- 实机验收（2026-12-21 高清升级后）：`node scripts/ai-art/verify-hd-shots.mjs http://localhost:5184` 20 项检查 / 33 张截图全过（含白天/夜晚镇景、触屏 844×390、1920×1080、DPR2 6× 上限；`.verify/hd-report.json`）；`node scripts/playtest.mjs http://localhost:5184` **98/98 通过**、console/page errors 为空；`env-build.mjs` 复跑确定性输出一致。历史 `verify-env-shots.mjs` 记录保留。
- 已知限制：48×48 无缝用中心 24×24 镜像，局部仍有轻微四向对称；建筑/道具结构轮廓仍由配方按逻辑像素网格生成（每逻辑像素 = 3×3 资产像素），HD 纹理/门窗部件提供细节；建筑/道具全部由同一批部件组合（无逐建筑整图），摊位/民居差异靠染色、换屋顶材质与窗型；地牢**内部**（`src/dungeon.ts`）、敌人与序章仍为程序化旧分辨率。

## 1. 角色精灵表 `public/assets/sprites/*.png`（程序化原图 / 回退）

> 下表为 v1.0 程序化原图（仍在仓库并作为回退；`pnpm assets` 会重画它们）；主角/米拉/巴洛/莉莉/格伦/罗兰/露娜/罗莎/艾拉的运行时实际外观见 §0 的 `public/assets/ai/sprites/`。`merchant`、`slime`、`goblin` 仍直接使用本节程序化文件。

## 1. 角色精灵表 `public/assets/sprites/*.png`

- 统一规格：**24×32 px/帧，16 列 × 4 行 = 384×128 px**，透明背景。
- 行顺序（`src/asset-meta.json` 同步）：`0 down（下）/ 1 up（上）/ 2 left（左）/ 3 right（右）`。
- 列分段：`0–3` 行走循环（4 帧）；`4–5` 待机（2 帧，呼吸）；`6–9` 攻击（4 帧：蓄力→横扫→下劈→收势）；`10–13` 施法（4 帧，光球渐大）；`14–15` 受击（2 帧，红色叠加）。
- 锚点：脚底基线在帧内 y=28（`SPRITE_FEET_Y`），帧宽中心 x=12；引擎以 `(x-12, y-28)` 绘制，保证行走/攻击/待机不抖动。
- 左朝向由右朝向逐帧水平镜像生成，保证左右完全一致。

| 文件 | 尺寸/字节 | SHA-256(12) | 绘制内容 | 状态 |
|---|---|---|---|---|
| `sprites/hero.png` | 384×128 / 5205 | `8d4755cf826b` | 主角：深蓝发+青色头带、蓝斗篷青镶边、学徒短剑 | 4 向行走+待机+攻击+施法+受击 |
| `sprites/villager.png` | 384×128 / 4756 | `cd4972db1d7c` | 村民（棕发/绿衣/褐裤）；铁匠·格伦、草药师·薇拉、托姆、妮可复用 | 同上（无手持物） |
| `sprites/guard.png` | 384×128 / 5358 | `51fef560b3b6` | 卫兵：钢盔、红罩袍金边、长矛；罗兰、芬、贝恩复用 | 同上（长矛攻击） |
| `sprites/merchant.png` | 384×128 / 4994 | `6cfe89d62eb7` | 商人：红帽红羽、小胡子、紫衣；米拉、巴洛、莉莉复用 | 同上 |
| `sprites/mage.png` | 384×128 / 6037 | `ac2a5f68783c` | 法师：尖顶紫帽、长袍、发光法杖；露娜 | 同上（法杖攻击/施法） |
| `sprites/innkeeper.png` | 384×128 / 5098 | `e93d24d3ccb2` | 老板娘：发髻、红裙、米色围裙；罗莎、老皮复用 | 同上 |
| `sprites/awakened.png` | 384×128 / 5690 | `9210acf81c6f` | 觉醒者：白蓝发、兜帽、青色发光眼、衣角品红/青色故障像素、法杖 | 同上 |
| `sprites/goblin.png` | 384×128 / 5197 | `791871a96307` | 哥布林：绿皮、尖耳、红眼、獠牙、皮甲、木棒 | 同上 |
| `sprites/slime.png` | 384×128 / 2715 | `a2407ea65839` | 史莱姆：绿色果冻体、白底黑瞳、高光；行走=挤压弹跳 | 4 向行走+待机+攻击+施法+受击 |

人工修改说明：初版即由脚本按上述规格绘制，无二次手工修图；生成后通过 `.shots/preview-hero.png`、`.shots/preview-characters.png`、`.shots/preview-slime.png`（最近邻放大 2×/3×）逐帧检查：对齐、基线、配色、透明边缘均正常（无背景色残留、无紫边）。

## 2. 头像表 `public/assets/ui/portraits.png`（程序化底表）与 `public/assets/ai/portraits.png`（运行时 AI 合成表）

- 运行时加载 `public/assets/ai/portraits.png`：以程序化 `ui/portraits.png` 为底，替换索引 `0(hero)/1(geln villager)/2(roland guard)/4(luna mage)/5(rosa innkeeper)/6(aila awakened)/8(mira)/9(balo)/10(lily)` 为豆包生成头像（透明底 40×40，见 §0）；其余索引保留程序化像素。
- 程序化底表规格：**40×40 px/格，4 列 × 4 行 = 160×160 px**，透明背景，由脚本 `portraitDefs` + 场景头像绘制段程序化绘制（背景色 + 肩部 + 头部 + 发型/帽盔 + 眼睛 + 嘴；场景头像为拱门/石碑/棋盘格/盾徽/池塘）。
- 索引：
  - `0 hero（主角）`、`1 villager（村民/铁匠/草药师）`、`2 guard（卫兵）`、`3 merchant（通用商人）`、`4 mage（露娜）`、`5 innkeeper（罗莎）`、`6 awakened（艾拉）`、`7 goblin（备用）`。
  - `8 mira（米拉：蓝帽金羽、无胡子）`、`9 balo（巴洛：绿帽金羽、有胡子）`、`10 lily（莉莉：红帽米色羽、无胡子）`。
  - `11 dungeon（腐朽地牢：石拱 + 紫符文 + 幽光）`、`12 stele（古代石碑：石板 + 青符文 + 青苔）`、`13 rift（世界边缘裂隙：未加载棋盘格 + 故障像素）`、`14 guild（冒险者公会蓝金盾徽，用于公会门/告示板）`、`15 pond（月影池塘：双月 + 水面倒影）`。
- 重新生成后通过 `.shots/preview-portraits.png`（4×）目视核对：16 格均独立、无占位白块、与精灵/场景配色一致。

## 3. 图标表 `public/assets/ui/icons.png`

- 规格：**16×16 px/格，8 列 × 2 行 = 128×32 px**，透明背景；每格自带深色底与 1px 高光边。
- 索引：`0 心(HP)`、`1 魔力水滴(MP)`、`2 经验星(EXP)`、`3 金币`、`4 剑`、`5 盾`、`6 回复药水`、`7 月光草`、`8 史莱姆凝胶`、`9 哥布林耳`、`10 卷轴`、`11 旅人靴`、`12 勇者斗篷`、`13 法杖光球`、`14 钥匙`、`15 罗盘`。
- 字节 994，SHA-256(12) `f6eb86440815`；预览 `.shots/preview-icons.png`（4×）。

## 4. 9-slice 面板 `public/assets/ui/panel.png`

- 规格：**24×24 px**，边框 8px（角 8×8 不拉伸、边与中心拉伸），外黑边 + 双层金描边 + 深蓝底 + 角落铆钉/青色宝石 + 中心细抖动纹理；中心区域可平铺。
- 引擎内 `drawPanel()`（`src/ui.ts`）按 8px 九宫格绘制到任意尺寸。
- 字节 219，SHA-256(12) `4922100ed6bc`；预览 `.shots/preview-panel.png`（8×）。

## 5. 地块 tileset `public/assets/tiles/tileset.png`（程序化原图 / 回退）与 `public/assets/ai/env/tileset.png`（运行时 AI 成品）

- 运行时加载 `public/assets/ai/env/tileset.png`（豆包 4 张地形表切格拼装，尺寸/索引语义与本节完全一致，见 §0B）；缺失时回退本节程序化图。`pnpm assets` 只重画本节回退图，不覆盖 AI tileset。
- 规格：程序化回退为 **16×16 px/格，8 列 × 4 行 = 128×64 px**，不透明；运行时实际加载的 AI 成品见 §0B（**48×48/格，384×192**）。
- 索引（`T` 常量，`src/world.ts` 与 `src/asset-meta.json` 同步）：
  `0 草地 / 1 草丛 / 2 花草地 / 3 森林腐叶 / 4 土路 / 5 深土 / 6 石板 / 7 深石板 / 8 石砖 / 9 深石砖 / 10 浅水 / 11 深水 / 12 木桥 / 13 沙地 / 14 药圃土 / 15 月光草田 / 16 遗迹石板 / 17 木地板 / 18 未加载格 A / 19 未加载格 B / 20 麦田（备用）/ 21 花丛 / 22 符文格 / 23 未加载边缘格`。
- 字节 2344，SHA-256(12) `8982b647267b`；预览 `.shots/preview-tiles.png`（4×）。

## 6. 运行时程序化绘制（无独立文件）

> **2026-12-21 更新**：标题全景、地形 tileset、建筑（公会/铁匠铺/酒馆/魔法塔/6 民居/地牢入口）、集市摊位、树/断柱/栅栏/木桶/木箱/铁砧/告示板/路牌/水井/石碑/魔法灯杆/喷泉/传送门石台现有 AI 环境成品（`public/assets/ai/env/`，见 §0B）优先绘制；本节程序化实现保留为缺图回退。下列**特效、敌人、地牢内部、现代序章、UI 装饰、音频**仍为运行时程序化绘制。

以下美术不落盘，由 `src/world.ts` / `src/ui.ts` / `src/game.ts` 在低分辨率 Canvas 上实时绘制，同样属于本项目原创代码：

- 世界（AI 缺图回退）：6 类建筑（公会/铁匠铺/酒馆/魔法塔/民居/地牢岩丘石拱）、集市摊位、喷泉水晶剑、树木、断柱、栅栏、木桶、木箱、铁砧、告示板、路牌、水井、石碑、魔法灯杆、传送门石台。
- 特效：夜晚暗幕与加色光晕、传送门旋涡、萤火虫、水面闪光、挥剑弧光、火球拖尾、粒子与飘字、像素故障条纹、夜间魔物暖色轮廓光。
- UI 装饰：标题界面天空/月亮/远山/王都剪影/森林/山丘/未加载边缘；条形槽、页签高亮、常亮脉冲任务点、任务方向箭头、地点名称浮层、主线完成横幅、行商交易面板、返回标题确认。
- 音频（`src/audio.ts`，WebAudio 程序化合成，无文件、无外部素材）：挥剑/命中/受击/火球/爆炸/药水/拾取/金币/升级/对话/菜单/交易/任务/卷轴/死亡/重置音效 + A 小调五声循环 BGM。

## 7. 外部素材 / 开源素材 / 生图

- **没有使用任何外部开源素材**（Kenney / OpenGameArt / LPC 等均未下载），因此无第三方许可证需要登记。
- **AI 生图（2026-12-21 起）**：9 位主角/重要 NPC 的精灵表与表情头像（`scripts/ai-art/characters.json`、`manifest.json`，见 §0）以及环境美术的标题全景、地形图块、屋顶/墙面材质、建筑/道具部件（`scripts/ai-art/env.json`、`env-kit.json`、`env-manifest.json`，见 §0B）由**豆包（Seedream 5.0 Flash）**生成。未使用 HF、千问、CodeBuddy（仅当豆包拒图时才会用同一 prompt 兜底，本次均未触发）；原始 2048px 图不入库，分别放在 `.verify/ai-art/raw/` 与 `.verify/ai-env/raw/`。运行时最终像素资产由 `scripts/ai-art/build.mjs`（角色）与 `scripts/ai-art/env-build.mjs`（环境：镜像无缝/色键/裁切/量化/部件配方拼装）确定性生成。
- 其余像素资产仍由脚本确定性程序化绘制（无生图）：UI 面板/图标/角色场景头像/敌人/现代序章/地牢内部/运行时特效与程序化回退图，保证透明、对齐与风格一致。
- 字体：使用系统字体栈 `"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif`，在 480×270 画布内栅格化后整体放大，无字体文件分发。

## 8. 处理脚本与复现

| 脚本 | 作用 | 运行 |
|---|---|---|
| `scripts/generate-assets.mjs` | 纯 Node（无依赖）生成程序化 PNG（9 张回退精灵表、16 格程序化头像底表、图标、面板、地块）+ 预览图 + `src/asset-meta.json`；不写 `public/assets/ai/` | `node scripts/generate-assets.mjs` / `pnpm assets` |
| `scripts/ai-art/generate.mjs` | 串行调用 `pnpm doubao:image --new-chat`（`execFile` 参数数组，无 shell 拼接），拒图时同 prompt 调 `codebuddy:image`；复制原始图到 `.verify/ai-art/raw/` 并记日志 | `node scripts/ai-art/generate.mjs` / `pnpm ai-art:generate` |
| `scripts/ai-art/build.mjs` | 读取 `characters.json` + 原始图：HSV 色键/清阴影/去溢色/连通域去噪 → 切格校验 → **72×96 帧 / 512 头像 / 404×1024 立绘** → ≤32 色量化 → 拼 **1152×384** 精灵表 + `ai/portraits.png`（旧 40 表）+ `portraits-hd/*.png` + `hero-fullbody.png` + 联系表 + `manifest.json` + 构建报告 | `node scripts/ai-art/build.mjs` / `pnpm ai-art:build` |
| `scripts/ai-art/generate-extra.mjs` | 串行调用豆包/兜底生成立绘等 extras（`hero-fullbody`）→ `.verify/ai-art/raw/` | `node scripts/ai-art/generate-extra.mjs` |
| `scripts/ai-art/build-scene-portraits.mjs` | 程序化生成旧卷轴/世界边缘 512 高清像素徽记 | `node scripts/ai-art/build-scene-portraits.mjs` |
| `scripts/ai-art/verify-hd-shots.mjs` | Playwright 高清验收：4 种视口/DPR backing、HD 资产加载、触屏热区、`.shots/hd-*.png`、`hd-compare.png`、`hd-style-sample.png`、`.verify/hd-report.json` | `node scripts/ai-art/verify-hd-shots.mjs http://localhost:5184` |
| `scripts/ai-art/verify-shots.mjs` | Playwright 打开实际预览：标题、开局主角、米拉/露娜/艾拉/罗莎/罗兰/格伦对话、巴洛/莉莉商店与地图小人、战斗攻击/施法；校验 AI 资源请求与控制台错误 | `node scripts/ai-art/verify-shots.mjs http://localhost:5184` |
| `scripts/ai-art/env-generate.mjs` | 串行调用 `pnpm doubao:image --new-chat` 生成 11 张环境源图（概念稿/标题/4 地形表/材质表/4 部件表），拒图同 prompt 调 `codebuddy:image`；复制到 `.verify/ai-env/raw/` 并记日志；已有 raw 跳过（`--only` / `--force`） | `node scripts/ai-art/env-generate.mjs` / `pnpm ai-env:generate` |
| `scripts/ai-art/env-build.mjs` | HD 3×：地形切格→48×48 镜像无缝→拼 384×192 tileset（≤64 色）；标题→1440×810（≤160 色）；材质 96×96；部件缩到 spec×3 → 3× 缓冲配方拼装 HD 建筑/摊位/道具 → 逻辑锚点 + `hdScale:3` `env.json` + `env-manifest.json` + 联系表 + 报告 | `node scripts/ai-art/env-build.mjs` / `pnpm ai-env:build` |
| `scripts/ai-art/verify-env-shots.mjs` | Playwright 实机：标题、广场昼夜、公会/铁匠铺/酒馆/魔法塔/遗迹/传送门/地牢/世界边缘/池塘木桥/药草园 + 1536×1536 世界全图直出；校验 AI 环境请求、碰撞/布局抽查与控制台错误 | `node scripts/ai-art/verify-env-shots.mjs http://localhost:5184` / `pnpm ai-env:verify` |
| `scripts/playtest.mjs` | playwright-core 驱动本机 Chrome 无头试玩、截图、收集控制台错误 | `node scripts/playtest.mjs http://localhost:5184` / `pnpm playtest` |

## 9. 预览与验收截图（`.shots/`）

- 素材逐帧预览：`preview-hero.png`、`preview-characters.png`、`preview-slime.png`、`preview-portraits.png`、`preview-icons.png`、`preview-panel.png`、`preview-tiles.png`。
- 游戏内截图：`02-title.png`（标题）、`03-plaza-start.png`（广场开局 + 指引箭头 + 底栏）、`04b-early-rift.png`（阶段 0 裂隙暗示）、`05-prompt-mira.png`、`06-dialogue-mira.png`（头像对话，底栏已隐藏）、`06b-after-mira-guide.png`、`07-monster-approach.png`、`08-combat-slash.png`（挥剑弧光）、`10-fireball.png`、`10b-fireball-cooldown.png`（冷却提示）、`11-dungeon.png`、`11b-ruins.png`、`12-dialogue-aila.png`、`13-ruins-after-aila.png`（主线完成横幅）、`14-panel-bag.png`（已拥有物品 + 卷轴提示）、`14b-scroll-read.png`（旧卷轴阅读）、`15-panel-skills.png`、`16-panel-equip.png`、`16b/16c-shop-*.png`（行商交易）、`17-pause.png`、`17b-pause-confirm.png`、`18-help.png`、`19-portal-night.png`、`20-plaza-night.png`、`20b-night-monster.png`（夜间魔物对比度）、`21-plaza-day.png`、`22-rift-ending-dialogue.png`、`22/23-glitch-rift*.png`、`24-dialogue-rosa.png`、`25-herb-garden.png`、`26-levelup.png`。
- AI 角色美术验收：`.shots/ai-art-contact-sheet.png`（9 角色头像×3、四向行走首帧×4、下向行走 4 帧、攻击/施法/受击）；单角色 1x 拆图 `.shots/ai-art-<id>-sheet.png` / `.shots/ai-art-<id>-portrait.png`；放大表 `.shots/hero-sheet-x4.png`、`.shots/portraits-x4-hero.png`。
- **高清验收截图（`scripts/ai-art/verify-hd-shots.mjs`，当前）**：`.shots/hd-title.png`、`hd-town-day.png`、`hd-night.png`、`hd-combat.png`、`hd-cast.png`、`hd-dialogue-mira.png`、`hd-dialogue-luna.png`、`hd-dialogue-aila.png`、`hd-dialogue-worldedge.png`、`hd-inventory-bag.png`、`hd-inventory-skills.png`、`hd-inventory-equip.png`、`hd-inventory-character.png`、`hd-inventory-kbmouse-character.png`、`hd-inventory-character-touch.png`、`hd-text-title.png`、`hd-text-dialogue-mira.png`、`hd-text-dialogue-aila.png`、`hd-text-dialogue-worldedge.png`、`hd-text-inventory-character.png`、`hd-text-pause.png`、`hd-text-help.png`、`hd-text-slots.png`、`hd-text-anchor.png`、`hd-text-ending.png`、`hd-world-edge.png`、`hd-touch-title.png`、`hd-touch-play.png`、`hd-text-touch.png`、`hd-dialogue-mira-touch.png`、`hd-1920-town.png`、`hd-compare.png`（旧 480×270 模拟 + 旧 24×32/16×16/40×40 vs 新 3× 资产）、`hd-style-sample.png`（主角+米拉风格样张）；报告 `.verify/hd-report.json`。
- AI 角色实机截图（`scripts/ai-art/verify-shots.mjs`，历史）：`.shots/ai-art-title.png`、`ai-art-hero-opening.png`、`ai-art-town-day.png`、`ai-art-dialogue-mira-night.png`、`ai-art-dialogue-mira.png`、`ai-art-dialogue-luna.png`、`ai-art-dialogue-aila.png`、`ai-art-dialogue-rosa.png`、`ai-art-dialogue-roland.png`、`ai-art-dialogue-geln.png`、`ai-art-map-balo.png`、`ai-art-shop-balo.png`、`ai-art-map-lily.png`、`ai-art-shop-lily.png`、`ai-art-battle-attack.png`、`ai-art-battle-cast.png`；验证记录 `.verify/ai-art/verify-shots.json`（9 张 AI 精灵表 + AI 头像表 200/304 加载、console/page errors = []）、构建校验 `.verify/ai-art/build-report.json`、生成日志 `.verify/ai-art/generation-log.json`。
- AI 环境美术验收（`scripts/ai-art/env-build.mjs` / `verify-env-shots.mjs`）：联系表 `.shots/ai-env-contact-sheet.png`、概念稿 `.shots/ai-env-concept.png`、拼装世界全图 `.shots/ai-env-world-overview.png`（1536×1536）与 `-768.png`；实机截图 `.shots/ai-env-title.png`、`ai-env-town-day.png`、`ai-env-town-night.png`、`ai-env-guild.png`、`ai-env-smithy.png`、`ai-env-tavern-night.png`、`ai-env-tower-night.png`、`ai-env-ruins.png`、`ai-env-portal.png`、`ai-env-dungeon.png`、`ai-env-edge.png`、`ai-env-pond-bridge.png`、`ai-env-herb-garden.png`；验证记录 `.verify/ai-env/verify-shots.json`、构建报告 `.verify/ai-env/build-report.json`、生成日志 `.verify/ai-env/generation-log.json`、98 项试玩日志 `.verify/ai-env/playtest.log`。
- 机器可读报告：`.shots/playtest-report.json`。
- 玩家试玩 #1（优化前）证据：`.shots/player1-*.png`（197 张）与 `.shots/player1-*` 报告脚本（见 `docs/project/progress-log.md` Round 4 输入）。
- 玩家复验（优化后）证据：`.shots/player2-*.png`（81 张，含 crop/zoom/hires）与 `.shots/player2-report.json`、`.shots/player2-followup-report.json`、`.shots/player2-*.mjs` 脚本（见 `docs/project/progress-log.md` Round 6）。
- 历史原型截图 `v01.png` / `v01-moved.png` 保留作对照；`.shots/99-failure.png` 为 19:00 旧运行残留（后续运行未再生成失败截图）。

## 10. v1.0 新增运行时程序化美术（无新增文件）

> v1.0 发布时没有新增或修改任何 `public/assets/` 图片、没有修改 `scripts/generate-assets.mjs`、没有引入外部素材或依赖；以下美术全部在 480×270 画布上实时程序化绘制（原创、项目所有）。
> **2026-12-21 更新**：9 位主角/重要 NPC 的精灵表与头像改为豆包 Seedream 5.0 Flash 生成（见 §0 与 `public/assets/ai/`）；**环境美术（标题全景、24 格地形 tileset、建筑、集市摊位与场景道具）同样改为豆包生成+脚本拼装**（见 §0B 与 `public/assets/ai/env/`）；本节其余程序化敌人/地牢内部/现代序章/UI/特效不受影响，仍为运行时程序化绘制。

- **现代序章**（`src/prologue.ts`）：出租屋整体场景（墙纸/木地板/地毯/窗外城市夜景与楼群亮窗/月亮/床/床头柜/手机与通知气泡/书桌/显示器与屏幕里的像素画/键盘鼠标/书架/时钟 02:07/台灯与暖光/暗角）、现代主角（卫衣/乱发/拖鞋/行走）、章节卡、480×270 故障转场、终章闪回插图（暖灯、窗与城市、显示器里的画、数位板与手、故障扫线）。
- **腐朽地牢内部**（`src/dungeon.ts`）：32×20 格（512×320）静态预渲染——石板地面/砖缝/裂纹/青苔/墙体迎光边/岩壁噪点/王座台阶/符文圈/石拱/铁链/石柱/骸骨与瓦罐/壁挂火把/入口石阶；13 个动态火把/魔光光源与暗幕。
- **魔物**（`src/assets.ts` `drawMonsterSprite`）：擦除团（白灰橡皮块 + 品红/青故障拖尾 + 墨迹碎屑 + 定身星星）；哥布林王（哥布林精灵 2× 放大 + 猩红披风 + 金冠 + 红眼怒光 + 蓄力闪红 + 神位定身星星）。
- **墨锚与据点**（`src/game.ts`）：石座/立柱/墨滴（未落墨灰暗、已落墨墨蓝发光 + 纸页光点、2 级金环）、夜潮红圈与「!」警示、魔物 17s 重生逐块拼合动画、复活像素拼合、主角心声气泡、定稿后喷泉金色光点。
- **UI**（`src/ui.ts`、`src/ui-extra.ts`）：程序化墨滴道具图标、觉醒牌、HUD 地盘面板（3 行红色夜潮警）、标题二级菜单、行囊技能页（等级点/技能点/选择框/可加点提示）、存档槽位面板与确认框、墨锚面板、地牢 HUD（区域/房间、Boss 血条与 66%/33% 阶段刻度）、通关画面定稿小景/统计/制作名单/按钮。
- **触屏**（`src/touch.ts`、`src/style.css`）：仅新增 CSS 圆形按钮「改写」（第 7 键），无美术文件。
- **v1.0 验证产物**（`.shots/` 与 `.verify/` 均在 `.gitignore`）：`.shots/v1-01..51-*.png`、`.shots/playtest-v1-report.json`、`.shots/v1-touch-title.png`、`.shots/v1-touch-play.png`、`.verify/exported-save-slot1.json`、`.verify/playtest-run.log`。v0.3 的 `02-title.png` 等历史截图与 `playtest-report.json` 保留作对照（新脚本输出改为 `v1-*` 前缀与 `playtest-v1-report.json`）。


## 0-V12. v1.2 新增素材（2026-12-22 · 现代幕 key art / 特写 / hero-civil）

> **AI disclosure**：本节 `modern/*`、`sprites/hero-civil.png`、`portraits-hd/hero-civil.png` 均由**豆包网页版 · Seedream 5.0 Flash**（`pnpm doubao:image --new-chat`）生成，再经仓库脚本后处理（裁切/缩放/色键/量化）；提示词、来源与原始路径见 `scripts/ai-art/modern.json`、`scripts/ai-art/modern-manifest.json`、`scripts/ai-art/characters.json`（`hero-civil`）与 `scripts/ai-art/manifest.json`。原始大图（2848×1600 keyart、2048×2048 hero-civil 表/表情）只放 `.verify/ai-modern/` 与 `.verify/ai-art/raw/`（`.gitignore`），**不入库**。**`pnpm assets` 不写 `public/assets/ai/`，不会冲掉本节与旧 AI 成品。**

| 文件 | 来源/生成 | 尺寸 / 规格 | sha256（前 16 位） | 说明 |
|---|---|---|---|---|
| `public/assets/ai/modern/keyart.png` | 豆包 Seedream 5.0 Flash（`.verify/ai-modern/raw-keyart.png` 2848×1600 → `modern-build.mjs` 缩到 1920×1080） | 1920×1080 PNG | `5005c2200e9e5448` | 第一幕《没画完的稿》高清出租画室：暖灯 vs 冷蓝雨夜、显示器里未完成像素画（晨星镇/星辉塔/蓝斗篷小人）、数位板/速写本/咖啡罐/泡面/缴费单/便签/亮屏手机、椅背灰橙冲锋衣；无文字/水印/logo |
| `public/assets/ai/modern/phone.png` | 由 keyart 裁切（原始图 `{x:220,y:1030,w:380,h:380}`） | 512×512 PNG | `19f65da1c6708e72` | 床头手机消息特写（对话时右上 166×140 框显示） |
| `public/assets/ai/modern/canvas.png` | 由 keyart 裁切（`{x:1980,y:250,w:840,h:880}`） | 611×640 PNG | `4fc1ecc6093b675c` | 屏幕里没画完的像素画（晨星镇/星辉塔/蓝斗篷小人）特写 |
| `public/assets/ai/modern/window.png` | 由 keyart 裁切（`{x:120,y:0,w:1260,h:900}`） | 896×640 PNG | `e4b18e52db85c2c8` | 窗外雨夜城市与室内暖灯对比 |
| `public/assets/ai/sprites/hero-civil.png` | 豆包 4×4 行走表 `.verify/ai-art/raw/hero-civil-walk.png` → `scripts/ai-art/build.mjs --only hero-civil`（HSV 绿底色键/校验/≤32 色量化，面积均值缩到 72×96/帧） | **1152×384**（16 列×4 行，72×96/帧，脚底基线 y=84） | `febc9e8688ae8b9b` | 现代装主角：灰橙拼色冲锋衣 + 深色卫衣 + 牛仔裤 + 灰白运动鞋；深蓝短发、**无发带、无剑** |
| `public/assets/ai/portraits-hd/hero-civil.png` | 豆包 4×2 表情表 `.verify/ai-art/raw/hero-civil-faces.png` → `build.mjs --only hero-civil`（pick=1 smile，完整头肩入 512 方图，≤32 色） | **512×512** 透明 PNG | `564a509ab95954de` | 现代装主角高清对话头像（`PORTRAIT_ID_BY_INDEX[16]='hero-civil'`） |

- 提示词（keyart 全文见 `scripts/ai-art/modern.json`）：精致二次元厚涂插画，16:9 横幅，现代都市深夜出租画室/卧室一角，暖黄台灯 vs 冷蓝雨夜城市；右侧木书桌亮屏显示器里是未画完的像素画（晨星镇红蓝屋顶/星辉塔/蓝斗篷小人）；数位板/数位笔/速写本/咖啡罐/泡面/缴费单/便签；左侧床头柜亮屏手机（聊天气泡）；大窗雨雾楼群与零星灯火；椅背灰橙拼色现代冲锋衣 + 灰色卫衣/牛仔裤；无人物正脸、无文字/水印/logo、安静疲惫又有一点温暖。
- 提示词（hero-civil）：`16-bit pixel art RPG character sprite sheet … Same single character in every cell: a young modern freelance illustrator man, short messy dark navy-blue hair, absolutely no headband, no hairband and no sword or weapon, wearing a grey and orange color-block windbreaker jacket with the hood down over a dark charcoal hoodie, blue denim jeans, grey-white sneakers, unarmed empty hands … Solid flat chroma green background (#00FF00) …`（表情表为 4×2 8 格；完整文本见 `scripts/ai-art/generate.mjs` 日志与 `characters.json`）。
- 生成/后处理命令：`pnpm ai-modern:generate`（仅 keyart；额度耗尽会报错停止、不自动走付费 CodeBuddy）→ `pnpm ai-modern:build`；`node scripts/ai-art/generate.mjs --only hero-civil --asset walk|faces` → `pnpm ai-art:build -- --only hero-civil`。额度记录：2026-12-21 23:58 CST 仍提示当日免费额度用完；00:00 后恢复，keyart + hero-civil 两套表均成功生成，**未使用 CodeBuddy 兜底**。
- 运行时：`src/assets.ts` 加载 `modern.{keyart,phone,canvas,window}`（缺失→程序化出租屋回退）、`heroCivil`（`ai/sprites/hero-civil.png`，缺失回退 `hero.png`）与 `portraits-hd/hero-civil.png`；`src/game.ts` 在 `equipment.cloak=true`（已买旧冒险装）前让地图小人、对话头像（索引 16）、行囊角色立绘都使用现代装，换装后切回 `hero.png`/`portraits-hd/hero.png`/`hero-fullbody.png`，并在装备页/背包记录「现代冲锋衣（已换下）」。
- v1.2 新增/更新脚本：`scripts/ai-art/modern.json`、`modern-generate.mjs`、`modern-build.mjs`、`modern-manifest.json`；`characters.json` 新增 `hero-civil`；`manifest.json` 含 hero-civil 条目。

## v1.7.0 守住这一页

复用现有已记录的高清 tileset、角色、建筑和道具。岸线、草簇、路缘、投影、火光、引路灯和刻名碑均为本项目在 Canvas 2D 中用代码原创绘制，世界坐标对齐，近邻采样。无新增外部素材、模型调用或生成脚本。

## v1.7.1 启动图集
沿用项目原有 ai/env/title.png 与 ai/modern 的四张 PNG，使用 cwebp -q 91 原尺寸转码至 public/assets/web/，原图保留，离线缓存仅收录这五张 WebP 运行副本。

## v1.8.0 角色
- public/assets/web/cast.webp 为本次使用 OpenAI 内置生图创建的原创 4×4 对话头像图集，1254×1254，cwebp -q 94 转码。创作要求为深蓝背景、冷色轮廓光、像素赛璐璐、统一肩像比例。按行排列为现代主角、冒险主角、米拉、罗兰 / 格伦、露娜、罗莎、艾拉 / 巴洛、莉莉、薇拉、芬 / 托姆、老皮、妮可、贝恩。游戏按 CAST_CELL 选格。沿用生成服务使用条款。
- src/actors.ts 为本项目编写的实时像素绘制代码。角色头部按方向和眨眼状态缓存，步态和武器动作实时计算。头像包不可用时对话回退到同一角色的程序化形象。原角色 PNG 保留为制作参考，不再预缓存。

### 1.9.0 晨星镇
OpenAI image_gen 原创图集，提示词见 docs/art/dawn-prompts.json。前两张参考项目 cast.webp 的 600px 缩略图，skill 参考 hero。项目内使用，无第三方场景图片导入。打包脚本 scripts/pack-dawn.mjs，原稿本地 .verify/atlas。
a2d73cc2f4c265b5f116d6cfd81b2105b259bdc8e2c1e6bff5fd32e6b6b288cf  .verify/atlas/cast.png
253afc635d8032bd10d211fc497ca6e91354fc6631d341e4d5a07d93a52fc47c  .verify/atlas/decor.png
0762a5d43c3e20799d92871426e6d2f3c03dbdfa14541a3a696ccc6c7e85a083  .verify/atlas/hero.png
8a5566685dc8ef0b6896ed34007864b5c720b6ed2a8800d334f67f688dbc8f31  .verify/atlas/skill.png
2cfc11f84abb849b63cbbc1d1c768a5196153920cb08a40115f5de4fcd6b8a4f  public/assets/web/cast.webp

场景布局参考日本网络小说的广场公会和喷泉市集描写，仅提取空间关系，未使用站点图片或文字。
- https://ncode.syosetu.com/n2648kt/20/
- https://ncode.syosetu.com/n0188jf/37/

产物为 dawn-{cast,hero,skill,decor}.webp，前三张每格 96px，脚底 94px，装饰格 160px。动作按下、上、右、侧挥剑分行，左向镜像。skill 依次为朝下挥剑、朝上挥剑、施法、跳跃。手动校正原图分格、中心和脚底，角色以外的地形、怪物保留项目原资源。

### 1.10.0 晨星街巷
新增 lanes.webp 和 guild.webp，来源、打包和原稿哈希见 docs/art/lanes.txt，摊位和植被沿用 dawn-decor。

### 1.11.0 比例与地表
新增 paving.webp，来自 OpenAI image_gen。原始提示词、哈希及打包见 docs/art/paving.txt。

### 1.11.1 贴地与背面行走
新增 dawn-cast-back.webp：16 角色背面立绘（与 dawn-cast 同序，豆包 Seedream 5.0 Flash 参考正面图生图），来源、原稿哈希与打包见 docs/art/cast-back.txt，打包脚本 scripts/pack-cast-back.mjs。

### 1.12.0 对话半身像与背面图集
- `public/assets/ai/portraits-hd/{hero,hero-civil,mira,roland,geln,luna,rosa,aila,balo,lily,vera,ranger,tom,pip,nico,bain}.png`（16 张 512×512 RGBA 透明 PNG）：豆包网页版 Seedream 5.0 Flash（2026-12-25）参考 `public/assets/web/dawn-cast.webp` 放大铺品红底（1536×1536）生成 4×4 头肩像图集，经 `scripts/pack-cast-portraits.mjs` 品红去背、投影找格、各格 bbox 等比居中入 512 方图（3.5% 边距）。首轮误出全身稿弃用；采用原稿 SHA256 `cea07cf1ed1680681ffe22f06772fce60a078d6bf25bf06df971bebcce7d7378`，提示词、哈希见 `docs/art/cast-portraits.txt` 与 `docs/art/dawn-prompts.json#castPortraits`。`scene-12.png` / `scene-13.png` 保持原文件。**AI disclosure：16 张对话半身像由 AI 生成。**
- `public/assets/web/dawn-cast-back.webp` 由 `scripts/pack-cast-back.mjs` 重打包：按正面 `dawn-cast.webp` 同格可见身高（中位 72px）与脚底行（93/94，格 96，脚底锚 94）对齐；16 格身高差最大 0px、脚底差最大 0px。产物 SHA256 `fba507741e9300842bc75c409acbc81f59a1ed70a0b518db7635b21211b17cd5`，见 `docs/art/cast-back.txt`。
- 清理死素材：移除 `public/assets/ai/sprites/*`（12 张旧 12/21 四向表/动作表，共 968KB）；运行时自 v1.9 起改加载 `public/assets/web/dawn-*.webp`，src/scripts 无加载引用。`scripts/ai-art/*` 历史生成脚本、`src/asset-meta.json` 元数据与 `public/assets/ai/env/*` 缺图回退保留；`public/assets/ai/portraits.png` 旧 40×40 小表仍作非常规索引回退加载。
- `royalSheet`（`src/assets.ts`）换色收窄到中低明度青蓝衣料色域（色相 183–216°、S≥0.33、V≤0.6），不再染蓝青色高光与 dawn-skill 里的青色光效。
