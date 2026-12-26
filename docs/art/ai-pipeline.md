# 《像素尽头》AI 美术管线（豆包 Seedream 5.0 Flash · 高清 3×）

本目录负责两类 AI 生图记录与后处理，以及 2026-12-21 高清升级后的验收脚本。

> **2026-12-21 高清升级要点**：豆包原始 2048×2048 图不再压到 24×32 / 16×16 / 40×40；统一按 **HD = 3× 逻辑像素** 从原图重新采样。
> - 精灵帧 `24×32 → 72×96`，sheet `384×128 → 1152×384`（仍是 16 列 × 4 行、行序/列语义/脚底基线不变，基线逻辑 28 → 资产 84）。
> - 地形瓦片 `16×16 → 48×48`，tileset `128×64 → 384×192`（仍是 8×4、24 个索引语义不变）。
> - 标题全景 `480×270 → 1440×810`；建筑/道具由 HD 纹理 + HD 部件在 3× 缓冲上拼装，运行时按 `naturalWidth / env.hdScale` 还原逻辑尺寸并保持逻辑锚点。
> - 对话头像新增 `public/assets/ai/portraits-hd/<id>.png`（512×512 透明头肩像，9 位角色），对话以 80×80 逻辑像素（3× 下 240×240 物理像素）显示；旧 40×40 表仅保留作小图标/缺图回退。
> - 主角新增 `public/assets/ai/hero-fullbody.png`（404×1024 透明 PNG，≤32 色），行囊新增「4 角色」页展示立绘 + 属性/装备摘要。
> - 采样：原图 → HSV 色键/去溢色/连通域去噪 → 面积均值缩小（质量优先）→ alpha 二值化 → median-cut + Lloyd k-means 限色（角色 ≤32 色；环境瓦片/部件/建筑 ≤64，标题 160，材质 40）→ 运行时 `imageSmoothingEnabled=false` 1:1 / 整数倍最近邻输出（对话头像/立绘按插画高质量缩放）。

## A0. 第一幕现代幕 + 现代装主角 hero-civil（v1.2，2026-12-22）

> 本节为 v1.2 新增；角色/环境旧管线（下方 A/B/C）保持不变。`pnpm assets` 只重画程序化回退，不写 `public/assets/ai/`。

| 文件 | 作用 |
|---|---|
| `modern.json` | 第一幕现代幕 key art 的提示词、来源、裁切参数（phone/canvas/window）、`hero-civil` 说明与生成日期 |
| `modern-generate.mjs`（`pnpm ai-modern:generate`） | 串行调用 `pnpm doubao:image --prompt … --out-dir … --new-chat`（execFile 参数数组）；原始图 `.verify/ai-modern/raw-keyart.png`（2848×1600，不入库）；额度耗尽立即报错停止，不自动走付费 CodeBuddy |
| `modern-build.mjs`（`pnpm ai-modern:build`） | 用 macOS `sips` 将 keyart 缩到 **1920×1080**、按 `modern.json` 裁切 phone（512）/canvas（611×640）/window（896×640），输出 `public/assets/ai/modern/` 与 `scripts/ai-art/modern-manifest.json`（sha256/尺寸/提示词/来源） |
| `generation-log.json`（`.verify/ai-modern/`） | 豆包生成日志（URL/耗时/字节/hash） |
| `characters.json` → `hero-civil` | 现代装主角描述（深蓝短发、无发带、无剑；灰橙拼色冲锋衣 + 深色卫衣 + 牛仔裤 + 运动鞋；绿底）与 raw/walk/faces 路径；经 `generate.mjs --only hero-civil` 生成 2048 原图，再 `build.mjs --only hero-civil` 输出 `public/assets/ai/sprites/hero-civil.png`（1152×384，72×96/帧，≤32 色）与 `public/assets/ai/portraits-hd/hero-civil.png`（512×512） |

- 提示词（keyart）：精致二次元厚涂插画，16:9 横幅，现代都市深夜出租画室/卧室一角，暖黄台灯 vs 冷蓝雨夜城市；右侧木书桌显示器里是未画完像素画（晨星镇红蓝屋顶/星辉塔/蓝斗篷小人），桌上有数位板/数位笔/速写本/咖啡罐/泡面/缴费单/便签；左侧床头柜亮屏手机（聊天气泡）；大窗雨雾城市零星灯火；椅背灰橙拼色现代冲锋衣 + 灰色卫衣/牛仔裤；无人物正脸、无文字/水印/logo/招牌，安静疲惫有一点温暖。（全文见 `modern.json`）
- 裁切特写（不另耗生图额度）：phone `{x:220,y:1030,w:380,h:380}`；canvas `{x:1980,y:250,w:840,h:880}`；window `{x:120,y:0,w:1260,h:900}`（坐标基于 2848×1600 原始图）。
- `hero-civil` 提示词：16-bit pixel art RPG sprite sheet 4×4 + 4×2 表情表；young modern freelance illustrator man、short messy dark navy-blue hair、**absolutely no headband / no hairband / no sword or weapon**、grey and orange color-block windbreaker with hood down over dark charcoal hoodie、blue denim jeans、grey-white sneakers；`#00FF00` 纯绿底；chibi ~2.5 头身、2–3px 深色描边、≤24 色。
- 运行顺序（本机 CAH 豆包链路）：
  ```bash
  pnpm ai-modern:generate                 # 仅 keyart；额度不足会报错并停（已生成 raw 时跳过）
  pnpm ai-modern:build                    # 1920×1080 + 3 张特写 + modern-manifest.json
  node scripts/ai-art/generate.mjs --only hero-civil --asset walk
  node scripts/ai-art/generate.mjs --only hero-civil --asset faces
  node scripts/ai-art/build.mjs --only hero-civil
  ```
- 额度记录：2026-12-21 23:58 CST 探测时豆包提示「今日图片生成免费额度已用完」；2026-12-22 00:00 后额度恢复，成功生成 keyart + hero-civil walk/faces（均走豆包，无 CodeBuddy 兜底）。
- 运行时切换：`src/assets.ts` 加载 `modern.{keyart,phone,canvas,window}`、`heroCivil`（及可选 `hero-civil-fullbody`）与 `portraits-hd/hero-civil.png`（对话头像索引 16）；`src/game.ts` 的 `heroSheet()/heroPortrait()` 按 `equipment.cloak` 切换现代/冒险装。`modern` 缺失时序章回退旧程序化出租屋；`heroCivil` 缺失时回退 `hero.png`。

## A. 角色美术（2026-12-21，高清重切）

| 文件 | 作用 |
|---|---|
| `characters.json` | 9 位角色的描述、背景色（品红/纯绿）、原始源图路径、表情格选择、HD 规格（`hd.scale=3`、帧 72×96、头像 512、立绘高 1024）、`extras` 立绘提示词；只含文本配置，不含大图 |
| `generate.mjs` | 串行调用 `pnpm doubao:image --new-chat`（`execFile` 参数数组，不做 shell 拼接）；拒图时同一 prompt 立刻兜底 `pnpm codebuddy:image`；原始图复制到 `.verify/ai-art/raw/<id>-<asset>.png`，日志 `.verify/ai-art/generation-log.json` |
| `generate-extra.mjs` | 串行生成 `extras`（主角全身立绘 `hero-fullbody` 等）→ `.verify/ai-art/raw/<id>.png`，日志 `.verify/ai-art/extra-generation-log.json`；沿用同一豆包/兜底规则 |
| `--asset actions`（v1.6） | 用 `characters.json` 的 `actionPromptTemplate` 生成 4×4 动作表（行=down/up/left/right，列=普攻 1/2/3 段 + 跳斩）→ `.verify/ai-art/raw/{hero,hero-civil}-actions.png`；`build.mjs` 的 `buildActionSheet` 切片/量化输出 `public/assets/ai/sprites/{hero,hero-civil}-actions.png`（288×384，72×96/帧，≤32 色），并记录到 `manifest.json` / `build-report.json` |
| `build-scene-portraits.mjs` | 生成非角色说话者（旧卷轴 12 / 世界边缘 13）的 512×512 高清像素徽记 `portraits-hd/scene-12.png`、`scene-13.png`（程序化，不调用 AI），避免对话回退 40×40 小表 |
| `build.mjs` | 可复跑后处理：HSV chroma key → 清阴影/毛边 → 连通域去噪 → 边缘去溢色 → 4×4 / 4×2 切格校验 → **面积均值缩到 72×96 帧 / 512×512 头像**（不再裁脸，按完整 bbox 居中入方图）→ ≤32 色量化 → **1152×384 精灵表** + `portraits.png`（旧 40×40 表）+ `portraits-hd/*.png` + `hero-fullbody.png` → 联系表、`manifest.json`、`build-report.json` |
| `verify-shots.mjs` | 旧版 2026-12-21 早间角色实机截图脚本（历史记录，仍可运行） |
| `verify-hd-shots.mjs` | **高清验收入口**：Playwright 抓 `.shots/hd-*.png`（标题、白天/夜晚、战斗/施法、米拉/露娜/艾拉/世界边缘对话、行囊 4 页签与角色立绘页、暂停/操作说明/槽位/锚点/终章、触屏 844×390）× 键盘鼠标 + 触屏各一套，并校验 canvas backing（1440×810 / 1920×1080 / 2880×1620 / 触摸 1358×764）与触屏点击热区；生成 `hd-compare.png`、`hd-style-sample.png`，报告 `.verify/hd-report.json` |
| `manifest.json` | 角色最终清单：来源路径/sha256、提示词、HD 精灵表/头像/立绘路径、调色板色数、校验结果、采样规则 |

## B. 环境美术（2026-12-21，高清 3×）

| 文件 | 作用 |
|---|---|
| `env.json` | 11 张环境源图的提示词/原始路径/类别（宏观世界概念稿、标题全景、4 张 4×2 地形表、1 张 4×2 材质表、4 张 4×2 部件表）与配色约定 |
| `env-kit.json` | 拼装配方表：24 个 tile 索引映射、8 种屋顶/墙材质、32 个部件切图逻辑尺寸、11 栋建筑配方、摊位颜色、道具锚点（ox/oy，逻辑像素）与 HD 调色板上限（瓦片 64 / 部件 64 / 建筑 64 / 道具 48 / 材质 40） |
| `env-generate.mjs` | 与角色生成同一约定：串行 `pnpm doubao:image --new-chat`，拒图时同 prompt 兜底 `codebuddy:image`；原始大图复制到 `.verify/ai-env/raw/`，日志 `.verify/ai-env/generation-log.json`（不入库） |
| `env-build.mjs` | 可复跑后处理/拼装（**HD=3×**）：地形表切格 → 面积均值 48×48 → 中心 24×24 镜像无缝（void 格不镜像）→ ≤64 色拼 **384×192** tileset；标题裁 16:9 → 面积均值 **1440×810**（≤160 色）；材质表 → 96×96（逻辑 32×32）；部件表 chroma key/去溢/去噪 → 裁 bbox → 缩到 `spec×3` → 共用 ≤64 色调色板；随后按配方在 3× 像素缓冲上用 HD 纹理 + HD 部件拼装建筑/道具（屋顶梯形、墙/石基、门窗/招牌/盾徽/旗帜/烟囱、魔法塔锥顶+水晶、地牢岩丘+石拱、摊位染色遮阳棚等）→ 2px 靛蓝描边 + ≤48–64 色量化 → 输出 HD PNG、运行时 `env.json`（含 `hdScale:3`、逻辑 `ox/oy`）、`env-manifest.json`、联系表 `.shots/ai-env-contact-sheet.png`、报告 `.verify/ai-env/build-report.json` |
| `verify-env-shots.mjs` | 环境实机验收（历史脚本）：标题、广场白天/夜晚、公会/铁匠铺/酒馆/魔法塔/遗迹/传送门/地牢/世界边缘/池塘木桥/药草园，导出世界总览；HD 升级后由 `verify-hd-shots.mjs` 一并复验 |

### 环境命令

```bash
node scripts/ai-art/env-generate.mjs            # 或 pnpm ai-env:generate（已有 raw 会跳过；--force 重出）
node scripts/ai-art/env-build.mjs               # 或 pnpm ai-env:build（确定性，可重复跑；--strict 时缺件即失败）
node scripts/ai-art/verify-env-shots.mjs http://localhost:5184   # 历史环境验收
```

- **瓦片拼装策略**：地形不直接拿整张大图当游戏地面；4 张 4×2 地形表切格后重采样为 48×48 原生 HD 图块并保留原 24 个 `T` 索引（布局/碰撞/小地图数据完全不动）。`src/world.ts` 用 `tileSrcPx = naturalWidth/8` 读取源瓦片，在 3× HD 分块预渲染画布上 1:1 输出。
- **建筑/道具拼装**：主体由 AI 部件与材质在 3× 缓冲上拼装；逻辑尺寸与锚点不变；运行时 `drawEnvSprite` 按 `naturalWidth / env.hdScale` 还原逻辑尺寸（3× ctx 变换下 1:1）。
- **静态世界**：`src/world.ts` 不再创建 1536×1536 逻辑整图，而是按 16×16 瓦片分块（768×768 3× 缓冲）按需预渲染 + LRU 缓存（最多 12 块），避免移动端大画布内存问题；每帧只画可见分块。
- **`pnpm assets` 不会冲掉环境 AI**：`generate-assets.mjs` 只写 `public/assets/{sprites,ui,tiles}` 与 `src/asset-meta.json`，不触碰 `public/assets/ai/`。
- **回退项**：程序化 tileset/建筑/道具/敌人/地牢内部/序章/特效函数保留作缺图回退；AI 资源缺失时自动回退。
- 原始 2048×2048（标题 2848×1600）豆包图只留在 `.verify/ai-env/raw/`（`.gitignore`），不入库；仓库保留成品 + 配置 + 配方 + 预览。
- 已知限制：HD 环境建筑的结构几何（屋檐/檐口/墙面轮廓）仍由配方以逻辑像素网格生成（每逻辑像素 = 3×3 资产像素），而屋顶/墙面纹理与门窗部件来自 48/96px HD 重采样——远看精细、近看轮廓仍保持像素块风格；地牢内部、敌人、序章仍为旧程序化资产。

## C. 运行时渲染与字体（`src/main.ts` / `src/ui.ts` / `src/style.css`）

- 逻辑坐标恒为 **480×270**；canvas backing 由 `main.ts` 按 `CSS 显示尺寸 × devicePixelRatio` 动态设置，上限 **6× / 2880×1620**（`Math.min(6, physW/480, physH/270)`）。
  - 1440×810 DPR1 → 1440×810（3×）；1920×1080 DPR1 → 1920×1080（4×）；1440×810 DPR2 → 2880×1620（6× 上限）；触屏 844×390 DPR2 → CSS 679×382、backing 1358×764（由 backing/480 得约 2.83× 变换，保持 16:9）。
- 所有绘制通过 `ctx.setTransform(scale,0,0,scale,0,0)` 使用 480×270 逻辑坐标；`imageSmoothingEnabled=false` 用于像素美术 drawImage（HD 精灵/瓦片/建筑/标题在 R=3 时 1:1，在 R=4/6 时最近邻整数/非整数放大）；**对话头像与全身立绘**使用 `imageSmoothingEnabled=true` + `imageSmoothingQuality='high'` 缩小 512/1024 透明明细图，避免 nearest 丢笔画。
- **文字原生栅格化**：文字不再画在 480×270 低清 canvas 上再被 CSS 放大；`style.css` 已移除 `image-rendering: pixelated/crisp-edges`（改 `auto`，因 backing 已匹配物理像素）。正文/对话/提示/按钮/行囊属性提升到 10–12px（标题 15–34px），行高/换行/面板尺寸相应调整；长句自动换行不裁切。
- 触屏弹窗（dialogue / panel / help / shop / anchor / slots / ending）通过 `body[data-game-mode]` 隐藏会遮字的虚拟摇杆/攻击键，全部支持画布点击热区：对话轻点推进、行囊 4 页签可点、右上角「关闭」、背包页点击旧卷轴提示条阅读、帮助页轻点返回、交易/锚点行可点、点击面板外离开、槽位/终章按钮可点。`pause` / `title` / `play` / `prologue` 保留触屏控件。

## 命令

```bash
# 1) 生成（需要 CAH 仓库的豆包链路，串行、一次一个请求；已有 raw 默认跳过）
node scripts/ai-art/generate.mjs                # 或 pnpm ai-art:generate
node scripts/ai-art/generate-extra.mjs          # 立绘等 extras（hero-fullbody）
node scripts/ai-art/generate.mjs --only hero,hero-civil --asset actions  # v1.6 动作表（豆包）
# 2) 后处理（确定性、可重复跑）
node scripts/ai-art/build.mjs                   # 或 pnpm ai-art:build（精灵表 3× + 512 头像 + 立绘）
node scripts/ai-art/build-scene-portraits.mjs   # 场景头像 512（旧卷轴/世界边缘）
node scripts/ai-art/env-build.mjs               # 或 pnpm ai-env:build（HD 3× 环境）
# 3) 验收
pnpm typecheck && pnpm build
node scripts/playtest.mjs http://localhost:5184
node scripts/ai-art/verify-hd-shots.mjs http://localhost:5184
```

## 规格与验收口径（HD 升级后）

- 精灵表：`1152×384 = 16 列 × 4 行`，单帧 `72×96`；行顺序 `down / up / left / right`；列 `0–3` 行走、`4–5` 待机、`6–9` 攻击（逻辑前冲 0/1/2/1 ×3）、`10–13` 施法（前方光球）、`14–15` 受击；脚底基线 `y=84`（逻辑 `28×3`），水平居中 `x=36`。
- 左行由右行水平镜像；每张表 ≤32 色；alpha 只有 0/255；量化后背景色残留为 0；网格/bbox/基线校验全部通过。
- 高清对话头像：`portraits-hd/<id>.png` 512×512，透明背景，从 4×2 表情表选 `pick=1`（smile）格，按完整 bbox 等比入方图（留 3.5% 边距），**不裁脸/不裁帽子/不裁肩**；米拉/露娜此前的 40×40 裁切问题已修复。另有 `scene-12/13.png` 512 像素徽记。
- 主角全身立绘：`.verify/ai-art/raw/hero-fullbody.png`（2048）→ `public/assets/ai/hero-fullbody.png`（404×1024，≤32 色，透明底）。
- 环境：tileset 384×192（48×48/格，24 格，≤64 色）；title 1440×810（≤160 色）；建筑/道具为逻辑尺寸 ×3 的 HD PNG；`env.json` 保留逻辑 `ox/oy` 并带 `hdScale:3`。
- 验收：`pnpm typecheck`、`pnpm build`、`node scripts/playtest.mjs` 98 项全过 + 0 console/page errors；`verify-hd-shots.mjs` 20 项检查全过、33 张截图；证据 `.verify/hd-report.json`、`.shots/hd-*.png`。

## 三视图局部重绘与图集烘焙

[actor-bake.mjs](../../scripts/ai-art/actor-bake.mjs) 接收已解码的独立 RGBA 图层，复用 animation 公开入口校验保护区和采样骨骼。原图、遮罩定义、姿势曲线、手工挂点与候选小图由美术方分别保留。只对有分层标注的 96×96 源帧执行，不猜测成品图集的关节位置。

```js
import { bakeAtlas, writeAtlas } from './scripts/ai-art/actor-bake.mjs';
const frameId = 'uniform/down/walk/0';
const region = { x: 40, y: 80, width: 12, height: 10 };
const frame = {
  image: originalRGBA,
  definition: { frameId, protectedHead, masks: { legs: region } },
  pose: { dir: 'down', time: 0, phase: 0, stride: 0, moving: true },
  anchors: { nearHand: { x: 61, y: 72 } },
  patches: [{ frameId, part: 'legs', region, sourceId: 'boots' }],
};
writeAtlas(maskDirectory, bakeAtlas([frame]));
writeAtlas(reviewDirectory, bakeAtlas([frame], new Map([['boots', bootsRGBA]])));
```

第一次生成 editable.png 供局部重绘。第二次读取与矩形尺寸完全一致的候选图，透明像素也会覆盖旧像素。输出 atlas.png、三倍最近邻 preview.png、实际替换区域 applied.png 与逐帧 attachments.json。目录必须是新路径，避免覆盖人工修正版。错帧、来源缺失、越界和侵入保护区的候选进入 rejected，保留原像素。缺少手工挂点时输出骨骼推算值，发布前仍需逐帧核对。使用 `node --test tests/integration/actor-bake.test.mjs` 复验三视图、透明像素、挂点与保护区。

## 分层三视图 CLI 与挂点契约

`node scripts/ai-art/bake-rig.mjs rig.json walk.json 新目录` 输出独立八列图集。每行 768×96，依次为 down、right、up，向左由调用方镜像 right。保留原四列接口和发布素材。

`attachments.json` 仍为逐帧数组。每条的 `frameId` 为 `角色或装束ID/down/walk/0` 形式，`x,y` 是帧矩形在图集的左上角，`width,height` 均为 96。`nearHand,farHand,cast,foot` 均为未镜像的帧内整数 `{x,y}`，脚底固定为 (48,94)。手部来自源稿显式标注，随对应图层一起平移，缺失拒绝烘焙。施法点来自公开骨骼的 spell。运行时先减 foot，再镜像、缩放并平移。另含 actorId、action、dir、view（front/side/back）、index、durationMs、loop、protectedHead、applied 和 rejected。

### 离线复验

在仓库根目录执行，两个子目录必须尚不存在。脚本用项目像素图元创建原创测试角色，含独立脸、帽、披风、外套、双臂、靴子及一张透明边缘的靴饰候选。这里没有正式角色的分层原稿，也没有调用生成服务。

```sh
work=$(mktemp -d)
node tools/art/rig-example.mjs "$work/source"
node scripts/ai-art/bake-rig.mjs "$work/source/rig.json" "$work/source/walk.json" "$work/out"
node --test tests/unit/rig-bake.test.mjs tests/integration/actor-bake.test.mjs tests/integration/rig.test.mjs
```

查看 `$work/out/atlas.png`（768×288）、`preview.png`（最近邻 2304×864）、`editable.png`、`applied.png` 和 `attachments.json`。样例在第二行首帧替换 5×2 像素，预期 24 帧、0 个拒绝。检查第 0、4 帧交换支撑腿，以及第 7 帧回到第 0 帧的接缝。真实素材仍需在游戏显示尺寸复核关节遮挡、步幅和调色板。

### 输入约定

- `rig.json` 的 `actorId` 标识角色或装束，`sources` 把图层和候选 ID 映射到相对该文件的本地 PNG 路径。使用裁好的 8 位 RGBA、非交错、最大 96×96 的 PNG，部件 alpha 取 0 或 255。三个 `views.down/right/up` 各自提供 `layers` 和 `anchors`，可共用 PNG。
- 每层如 `{"id":"near","bone":"nearHand","source":"near","pivot":{"x":4,"y":23}}`。pivot 是图层内对准关节的像素。整张部件必须落在帧内。按数组从后景向前景叠放，坐标取公开骨骼绝对位置加脚底后取整，再减去 pivot。可绑定 root、pelvis、chest、head、nearShoulder、farShoulder、nearHand、farHand、hip0/1、knee0/1、toe0/1、weapon、spell。仅平移，武器转角需要单独绘制。所有 head 图层的外接矩形随帧保护，头饰和脸的前后关系由层序确定。
- `anchors` 如 `{"nearHand":{"layer":"near","x":5,"y":23},"farHand":{"layer":"far","x":3,"y":23}}`。点在指定手部图层内，允许偏离枢轴。清单里的 placements 保存实际层序和每层左上角，pose 保存采样输入。
- 动作 JSON 含 `action`、布尔值 `loop` 和 `frames`。每帧至少提供正整数 `durationMs`，可加 `pose` 指定公开骨骼输入。walk 固定八帧，默认 stride 从 2/8 开始依次循环，覆盖接触、承重、经过、抬升及换腿。手工 stride 必须覆盖 0/8 到 7/8 各一次。其他动作每行列数等于帧数，例如 `{"action":"cast","loop":false,"frames":[{"durationMs":150,"pose":{"cast":0.3}},{"durationMs":60,"pose":{"cast":0.8}}]}`。动作名必须与采样结果一致。
- `views.right.edits.walk[0]` 等可选逐帧配置支持 `order`（全部图层 ID 的排列）、`masks` 和 `patches`。遮罩和候选使用上节帧内矩形协议，允许 nearArm、farArm、legs、hem。先只填 masks 导出可编辑范围，再添加 patches 和候选 sources 重烘焙到另一新目录。保护区从可编辑范围扣除，跨入保护区的候选整张拒绝。候选缺失会记入 rejected，必需图层缺失、图片损坏或候选尺寸不符会停止导出。

脚本调用方可直接将解码后的 `Map<string, {w,h,data:Uint8Array}>` 传给 `bakeRig(rig, clip, images)`，再用 `writeAtlas(newDirectory, result)` 写盘。旧 `bakeAtlas` 继续适用于已有完整帧，分层入口额外要求手工绑定。

## 实战人形姿势引导

在项目根目录执行下列命令，需要本机 Chrome。工具仅启动本地 Vite 和隔离的无头页面，不调用生图服务、不上传素材。它读取与游戏相同的三视图皮肤，复用实时关节、武器和层级，去掉残影与高光，避免将临时特效烘入角色。

```sh
node scripts/ai-art/pose-guide.mjs --cell 2 --action strike3 --phase 0 --dir right --out .verify/guides/mira
node scripts/ai-art/pose-guide.mjs --cell 6 --action guard --phase 1 --out .verify/guides/rosa
node scripts/ai-art/pose-guide.mjs --cell 0 --action strike2 --phase=-0.32 --out .verify/guides/hero
```

每次导出一帧。方向用 down、up、right、left。strike1、strike2、strike3 接受 −1 到 1，其他动作 idle、walk、guard、dodge、jump、dash、cast 接受 0 到 1。武器用 `--weapon` 指定 apprentice_sword、iron_sword 或 gale_dualblade。

| 文件 | 用途 |
| --- | --- |
| image.png | 128×128 RGBA 姿势与衣装参考 |
| pose.png | 黑底彩色关节引导图。近远肢区分颜色，黄色为持剑手至剑尖 |
| mask.png | 白色为允许重绘的手臂、手套和衣摆像素，透明处锁定 |
| protectedMask.png | 白色为头、脸、头饰保护区 |
| frame.json | 格号、方向、动作、相位、武器、关节坐标和源图版本 |
| preview.png | 各层两倍并排校样 |

给图像工具的提示可写成「沿用角色原脸、帽饰、配色和现有轮廓，参照骨架的肩肘与手腕位置，只修复白色遮罩内的袖口、握柄接缝和衣褶，透明背景，像素硬边」。骨架图使用项目自己的关节约定。接入要求固定关键点顺序的模型前，应先做映射。没有经过指定模型实测时，不保证它能直接识别关节格式。

保留原始 frame.json，候选图使用相同画布的 8 位 RGBA PNG。下例使用原图自回贴测试，实际修图时将 patch 指向候选图。

```sh
node scripts/ai-art/pose-guide.mjs --cell 2 --action strike3 --phase 0 --dir right \
  --identity .verify/guides/mira/frame.json --patch .verify/guides/mira/image.png --out .verify/guides/replay
```

回贴检查帧身份、参考图与遮罩版本，仅在允许区域内合成。result.png 是待审稿，不自动覆盖正式图集或修改实时部件。只有通过接缝与动作连续性检查后才应发布。
