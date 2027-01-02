# 资源加载 · assets

[模块索引](README.md) · [目标目录](../../../src/assets/) · [架构契约](../architecture.md)

公开入口为 `src/assets/index.ts`（目标协议）。允许直接依赖：data。

| 契约 | 约束 |
| --- | --- |
| 输入 | 资源 ID、清单和加载能力 |
| 输出 | 可释放的资源引用 |
| 独占状态 | 加载进度、缓存与引用计数 |
| 副作用与清理 | 异步加载、按预算淘汰，迟到结果释放 |
| 验收场景 | 单个角色销毁不能释放共享图集 |

资源租约 `acquire(rigSources, report?)` 可通过 `report(stage, done, total)` 接收本次加载进度。art 按并行素材任务计数，clips 按角色动作图集计数。释放租约后停止通知，最终结果由 ready 返回。

## 内部目录

`atlases/`、`cache/`、`loading/`、`textures/`。仅供本领域内部组织实现。

## 资源租期

网页启动时调用 `const bundle = createAssetLibrary().acquire()`，等待 `bundle.ready`。多场景独立加载时复用同一个 library，每个场景分别 acquire。图片以完整网址为键合并请求。释放一方不会终止其他使用方的请求，最后一次 `bundle.release()` 取消未完成的请求，释放后的结果不能挂回页面。失败条目可以重试。可选参数为闲置图片字节预算，按解码宽高乘四估算，默认零。超预算时按最近使用顺序先淘汰最早闲置的图片。GPU 纹理由 graphics 独立释放。普通离场释放，进入浏览器往返缓存时保留。

每个资源库先按 URL 去重，同时最多读取 16 张不同的图。未拿到名额的角色、装备与场景贴图按申请顺序等待，此时不创建 `Image`，也不启动单图的 15 秒计时。开始读取后仍可能受浏览器排队和网络延迟影响。成功、失败和中断都会把名额交给下一张图。最后一份租约在排队中或刚拿到名额时释放，该图不再发起请求。不同资源库各自排队。[图片缓存回归](../../../tests/integration/image-cache.test.mjs)覆盖 350 张图、共享租约、重试与离场取消。

### 体型与底模

```mermaid
flowchart LR
  A[正式配方] --> B[体型与共享适配或个人比例]
  C[切换体型] --> D[previewBody 中性配方]
  D --> E[骨架与底模四组]
  B --> E
  E --> F[七槽与动作]
```

正式游戏、角色工厂和角色评分通过 `loadActorAppearance(texture, data)` 取得同一组 `{ assembly, production }`。一次加载同时读取配方与正式图集，缺图时报告错误。只检查原子件数据的离线工具仍可单独调用 `loadAssembly`。

通过 assets 公开入口调用 `previewBody(lib, cell, 'male', slots)`，格号只承载渲染资源。正式角色通过 withRecipe 绑定，禁止更改身份和体型。fit 可引用同体型的 female-town、male-town、sturdy-town，显式 proportions 优先。loadAssembly 为正式配方准备底模纹理并校验五向父骨和图层。临时替换先加载，再创建独立配方。

```ts
const anatomy = { arms: 'F1', legs: 'tall' } as const
await lib.prepareAnatomy('female', anatomy)
const next = withRecipe(lib, cell, { ...lib.cells[cell], anatomy })
```

### 角色七槽引用

```mermaid
flowchart LR
  A[部件 PNG 与五向挂点] --> D[开发服与在线工作台]
  C[角色与装备的槽位 ID] --> D
  A --> P[发布与离线打包]
  C --> P
  D -->|源图与原始 UV| L[loadAssembly]
  P -->|WebP 与打包 UV| L
  L --> R[按当前动作逐帧拼装]
```

角色与装备通过槽位和款式 ID 共用部件。[本地服务](../../../.agents/skills/pixel-character-factory/scripts/live-parts.mjs)按目录生成带有 `sourcePages` 标记的索引，只提供登记的 PNG。改动源图、挂点、角色搭配或装备映射后刷新页面即可。工作台也可点刷新重新加载。每个拼装库按页合并读取请求，换装复用已有纹理。素体与动作仍使用发布包。发布前需重建角色包并核对[源图与发布包的挂点和引用](../../../tests/integration/live-parts.test.mjs)。

### 分层烘焙图集

[图集登记表](../../../src/assets/atlases/clips.ts) 的每项包含角色格号 cell、源角色 actorId、相对 public/assets 的 image，以及静态导入的 attachments.json 数组 manifest。加载器从同一资源批次取得图像并随批次释放。每个角色每种动作只能登记一份。缺图时沿用现有图集，身份、矩形、时长、脚底或挂点不合法时拒绝发布该资源包。未审核的示例不会进入正式登记表。

[端到端数据测试](../../../tests/integration/clip-playback.test.mjs) 将三视图分层稿实际烘焙并交给 loadActorClips。读取方只取得按动作查询的接口，不能改动索引和已采样的坐标。

### Web 敌人与掉落图标

资源批次持有敌人图集和居民共享部件。史莱姆、哥布林的高清图解码失败时尝试兼容图，渲染方使用相同逻辑尺寸和脚底。调用方通过 `drawPickup(ctx, kind, x, y)` 传入已计算起伏的落点。资源模块只绘制，类型由 data 的 PickupKind 限定，拾取与消失时间仍由游戏控制。见 [Web 动作验收](../../art/web-animation-review.md)。

loading/bossSheets.ts 根据 FIELD_BOSSES 与构建期 PNG 文件名取交集。未注册的候选素材不发请求。可选图缺失时沿用基础怪，正式验收须核对 sprites 上的实际图片。

### 人形身份与部件

`resident-identities.json` 固定地图身份和旧工程所需格号。`bindResidentLibrary(base)` 共享握点和武器，`loadAssembly(texture,data)` 加载体型、部件与搭配。游戏和 Studio 使用相同资源。缺件时保留其余槽位，五向不全的款式整套停用，避免转身闪烁。身份冲突与必需图集损坏会报告错误。

## 会话接入与生命周期

格号 0、1 为主角装束，2 至 24 为 23 位居民。`townRigs` 从同一父子拓扑生成手势包，通过工坊相同的校验器加载。默认 `greet` 不接管行走。工坊可显式传入另一套包，资源租期彼此独立。

美术加载在同一离屏加工阶段生成独立 16×16 冰弹贴图 `icebolt`。场景按快照元素选择它或原火球，生命周期跟随资源包，不创建额外游戏画布或网络请求。依赖不变。

公开资源 `icons` 从 `assets/ui/icons.png` 加载。离线脚本 `scripts/asset-icons.mjs` 按每格 16×16、8 列 3 行绘制，画布与触控层使用同一图片。发布校验拒绝尺寸不符、格号越界或操作图标冲突。

Assets.sprites.forest_wolf 加载 monsters/forest_wolf.png。使用 16×4 帧和固定脚底 84/96，Canvas 不额外施加起伏。

银鬃狼王使用 `monsterSheetKey('forest_wolf', true)` 选择 `Assets.sprites.wolf_king`。加载例程通过同一图片缓存读取 `monsters/wolf_king.png`，缺图时沿用灰狼图。普通灰狼和裂爪灰狼始终选 `forest_wolf`。两张表共用 16 列、4 行、72×96 源格与 24×32 逻辑格，脚底固定在 84/96，腾空由原图表达。

### 野外首领

构建时检测 public/assets/monsters 下的 slime_king.png、stone_guardian.png，交接后重新构建。缺图回退基础怪。每格 72×96，脚底 84，行序下上左右，列 0–3 走、4–5 待机、6–9 攻击、10–13 蓄力、14–15 受击。图集不绘制范围。

四种林缘湖岸普通怪按 WildKind 同名加载必需图集，固定锚点 y=84。蝙蝠使用投影中心对齐地面坐标。

### 河谷狩猎

河谷六种图集沿用 72×96 四向十六列，固定脚底或投影 84。

### 室内图片

浏览器调用 `createAssetLibrary(0, INTERIOR_ART_SOURCES)`。世界模块为酒馆、公会、铁匠铺和魔法塔各提供一份 `RoomSource`。例如 `{path:'assets/ai/interiors/morningstar-guild/', ids:required, optionalIds:['rug_blue']}`。两组 ID 共用该房间的 `room-art.json` 和同名 WebP。只请求已列出的图，重复时必需项优先。

- 清单不可用或 `ids` 中任一项缺失、文件名不符或解码失败时，当前房间不可用。室外和其他房间继续加载。`Assets.innArt` 仍引用酒馆的 `Assets.roomArt` 条目。
- `optionalIds` 仅用于有独立回退画法的装饰。缺图、文件名不符、尺寸或锚点无效、解码失败均省略该键。画笔读取 `images[id]`，缺失时仅在原矩形绘制原装饰。门、地面和交互依赖继续列入必需项。
- 图片复用批次缓存，释放通过原租期中止读取。共享图片的其他活跃租期仍可完成。见[加载回归](../../../tests/integration/room-loading.test.mjs)。

### 异形怪分层资源

工厂审核后用 `pnpm art:factory stage-creatures <批次名>` 更新制作端基础工程，用 `node tools/art/chapter-one.mjs` 合成八向动作。游戏和 Studio 读取[正式登记表](../../../src/assets/atlases/creatures.json)中的文件名与摘要，按身份读取 `public/assets/chapter-one/<id>.json` 和对应纹理。缺包或索引错配时不加载该蒙皮。

`creatureSkin(assets.sprites, 'cave_bat')` 返回只读骨架和图片，查无注册、解码失败或分件超出图片边界时返回 undefined。资产批次持有图片租约，场景和回放直接复用。添加同类新蒙皮只需登记数据，战斗逻辑不依赖图片。以登记表为准加载分件，同一身份只加载当前登记包。

[渲染器验证](../../../tests/e2e/renderer-monsters.mjs) 以登记表确定哥布林王、擦除团的预期上传路径，追踪实际 WebGPU 队列收到的原图或转存画布。未登记时验证程序帧及缓存复用。已有登记时追加独立页面，拦截指定图片并返回无效图像，再验证原有程序帧上传。

断剑与穗带分层解码。画室图像以世界模块公布的 ATELIER_ART_SOURCES 为准，缺图时切区失败，调用方保留当前场景。

主角在 `bindHero` 加载时从两套既有骨骼图各取一次亮度与透明度，预制银鬃、星火两套材质。`skin.dress(part, look)` 只读取原图及映射区域，缺失或不可读时沿用原件。两个材质区共 288 行，角色释放时随原纹理释放。居民沿用自己的绑定。

### 同族武器持握

`atlases/hero-parts.ts` 按 `WEAPONS` 顺序为主角与居民三视图生成独立格，前三旧格不动。弓默认继承家族弓形及握点 (7,24)。原创持握纹理在 `bowArt` 按武器 ID 追加 `{ rows, palette, tipLength }`。rows 为 46 行、每行 15 个单字符，点号透明，其他字符必须有调色板颜色，零基第 24 行第 7 列须不透明。tipLength 为握点到弓尖的像素距离，范围 (0,24]。未登记走家族默认，非法登记报错。背包图标仍使用武器定义的 icon 索引。纹理不参与伤害或射程计算。

### 对话近景

`chapterArt().portrait(id + '-dialogue')` 按已登记的身份读取高清近景，生命周期归当前图像批次所有。动画层读取 `dialogueFaces`，按字幕时间和独立眨眼时钟绘制局部表情。图像未就绪时沿用同身份表情或原头像。近景只进入对话框与角色工厂，不替换 HUD 静态头像。参见[生图、重建与检查](../../../.agents/skills/pixel-character-factory/references/pipeline.md)。

### 角色生产包

```mermaid
flowchart LR
  A[art-source 原画与独立轨道] --> B[角色工厂校验与烘焙]
  B --> E[public/assets 与 src/assets/atlases]
  E --> F[游戏]
  E --> G[Studio 正式预览]
```

基础体型在 actors/bodies 下。catalog.json 索引基础衣装和按批次生成的附加图集。cast.json 每个身份仅一条搭配。原画仅用于生产和对比。actorProduction 保留精调轨道和装备替换，武器和衣装按挂点绑定。`chapterGear(id)` 和 `chapterPortrait(id)` 查询装备与对白资源。

## 工厂预览调用

loadRoom、loadEnvAssets 只要求各自用到的加载依赖。调用方传入取消信号和加载函数，持有返回的图像。CreatureRig.views 可补 se、ne，西侧可镜像东侧视角。 [调用样例与反例](../../../tools/workbench/submissions.md)

[角色工厂 Skill](../../../.agents/skills/pixel-character-factory/SKILL.md)维护生产脚本。

```mermaid
flowchart LR
  Skill[角色工厂] --> Registry[cast.json 与身份表]
  Skill --> Files[共享素体与部件索引]
  Motion[独立动作源] --> Bake[动作矩阵与精调表]
  Bake --> Assets
  Gear[装备 ID 到槽位] --> Files
  Pages[扩展纹理页] -->|按需| Assets
  Registry --> Assets[loadAssembly]
  Files --> Assets
  Assets --> Render[sampleActorRig]
  Render --> Game[游戏]
  Render --> Studio[Studio]
  Render --> Story[assembleStory]
```

### 人形搭配
`loadAssembly(texture, data)` 载入两套基础骨架、共享部件和正式 cast.json。调用 `withRecipe(lib, cell, recipe)` 得到独立预览，身份、体型或槽位无效时抛错。原数据及角色存档保持不变。正式配置由角色工厂脚本应用。

[目录与数据流](../../decisions/021.md)。从 src/assets/index.ts 使用 loadAssembly、equippedSlots。资源库持有基础包和页缓存。prepare 按槽位预取，ready 合并同页请求，missing 报告无效引用和加载失败。更换装束只传稳定 ID，离开场景释放资源租约。美术源和编译脚本均不参与运行时加载。

DOT 场景图集由 `node tools/scenes/publish-dot.mjs` 从场景源工程生成。通过 assets 的 dotFrames 读取帧与锚点，加载失败时 assets.dot 为空。角色衣装的 elbow 记录上臂图块内的肘点，restAngle 记录绘入素材的静止角，overlay 与主件共用纹理。
