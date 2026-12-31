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

### 分层烘焙图集

[图集登记表](../../../src/assets/atlases/clips.ts) 的每项包含角色格号 cell、源角色 actorId、相对 public/assets 的 image，以及静态导入的 attachments.json 数组 manifest。加载器从同一资源批次取得图像并随批次释放。每个角色每种动作只能登记一份。缺图时沿用现有图集，身份、矩形、时长、脚底或挂点不合法时拒绝发布该资源包。未审核的示例不会进入正式登记表。

[端到端数据测试](../../../tests/integration/clip-playback.test.mjs) 将三视图分层稿实际烘焙并交给 loadActorClips。读取方只取得按动作查询的接口，不能改动索引和已采样的坐标。

### Web 敌人与掉落图标

资源批次持有敌人图集和居民步态条。高清图解码失败时顺序尝试兼容图，渲染方使用相同逻辑尺寸和脚底。居民步态逐格裁剪，防止邻格污染。调用方通过 `drawPickup(ctx, kind, x, y)` 传入已计算起伏的落点。资源模块只绘制，类型由 data 的 PickupKind 限定，拾取与消失时间仍由游戏控制。见 [Web 动作验收](../../art/web-animation-review.md)。

loading/bossSheets.ts 根据 FIELD_BOSSES 与构建期 PNG 文件名取交集。未注册的候选素材不发请求。可选图缺失时沿用基础怪，正式验收须核对 sprites 上的实际图片。

### 主角皮肤与居民专属步态

资产批次为两套主角装束分别执行一次 `bindHero(source)`，返回共享只读部件描述、纹理与脚底阴影。部件从 96 像素格提取，枢轴相对部件左上角。帧循环只读取图集，不重新拆件。14 位居民通过 clips 登记，单张图解码失败不影响其他角色。哥布林王使用同域的离散关节曲线生成绘制参数，缓存仍由 animation 持有。[部件和源文件](../../art/character-rigs.md)

### 居民战斗皮肤

`ActorClipSource.parts` 可选，指向本角色 720×144 部件源。加载器按 cell 登记 `HumanoidSkin`，日常走路仍先选用八步图集。缺少单个部件源时仅该角色回退。新增同类居民只改绑定参数、重烘焙并登记素材。资产域持有纹理与枢轴，动作曲线属于 animation，游戏规则属于 combat。见[重建说明](../../art/character-rigs.md)。

[骨骼工坊](../../art/rig-studio.md) 使用 `custom:<id>` 登记命名动作，id 允许字母、数字、下划线与短横线。loadActorClips 以格号和动作组合隔离片段，同一格可同时登记多个不同动作。输入为 game-clip.json 及调用方提供的图片加载器。加载器返回独立只读索引，无须改写角色状态或覆盖待机槽。

完整角色包的 `target.actorId` 对应地图 spawn.id，`target.cell` 独立于基础皮肤。仅当新格号、`resident: true` 与已加载的待机动作同时成立时，`residentCell(actors, npc)` 才命中该居民。先查烘焙登记，再查实时骨骼，最后使用原头像格号和默认格 12。单个加载批次内同一格号的动作须属于同一角色，居民 ID 不得重复。加载时复制并冻结 framing 的倍率和基准线，保留旧清单兼容。

`createAssetLibrary().acquire(rigSources)` 接收审核后的 `ActorRigSource[]`。批次持有图片，调用方在结束时执行 `lease.release()`。也可调用 `loadActorRigs(sources, skins, loadImage, clips)` 绑定已有资源。加载器验证父子拓扑、三视图、动作与引用、图像选区和跨登记冲突。额外分件追加到独立画布，合成尺寸不超过 4096×4096。无新增贴图时共享原皮肤，缺少皮肤或贴图时跳过该角色。返回的库仅提供 find 与 residentCell，动作曲线只读，播放时钟归调用方。见[加载契约](../../../tests/integration/rig-loading.test.mjs)。

原格号的角色 ID 在生成器、清单、步态和手势之间保持一致。米拉为 `mira / 2`，罗莎为 `rosa / 6`。同格号的实时手势与已登记的行走图集可以共存。原格号的手势不重定向地图居民，其他身份占用该格会被拒绝。

`drawMonsterSprite(ctx, assets.sprites, monster, options)` 在资源批次内复用两张 288×288 的画布，先画原色，再整张处理夜色、闪白或蓄力。画布按需分配，批次释放时清空。外部只持有绘制能力，不持有画布引用。无滤镜时直接绘制。软件 Canvas 地牢测试覆盖多帧复用与离页释放。

## 会话接入与生命周期

格号 0、1 为主角装束，2 至 15 为 14 位居民。`townRigs` 从同一父子拓扑生成手势包，通过工坊相同的校验器加载。默认 `greet` 不接管行走。工坊可显式传入另一套包，资源租期彼此独立。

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

工厂审片并核对命中后执行 `pnpm art:factory stage-creatures <批次名>`。该命令核验文件摘要、实战命中和骨架协议，按野怪种类更新 [本地登记表](../../../src/assets/atlases/creatures.json)，把分件图写入 `public/assets/monsters/rigs/`。文件名含内容摘要。仅更新该批次的种类，保留旧图集。此操作不部署。首批配方为 [creatures.json](../../../scripts/art-factory/recipes/creatures.json)。

`creatureSkin(assets.sprites, 'cave_bat')` 返回只读骨架和图片，查无注册、解码失败或分件超出图片边界时返回 undefined。资产批次持有图片租约，场景和回放直接复用。添加同类新蒙皮只需登记数据，战斗逻辑不依赖图片。以登记表为准加载分件，旧图集继续作为回退。

[渲染器验证](../../../tests/e2e/renderer-monsters.mjs) 以登记表确定哥布林王、擦除团的预期上传路径，追踪实际 WebGPU 队列收到的原图或转存画布。未登记时验证程序帧及缓存复用。已有登记时追加独立页面，拦截指定图片并返回无效图像，再验证原有程序帧上传。

断剑与穗带分层解码。画室图像以世界模块公布的 ATELIER_ART_SOURCES 为准，缺图时切区失败，调用方保留当前场景。

主角在 `bindHero` 加载时从两套既有骨骼图各取一次亮度与透明度，预制银鬃、星火两套材质。`skin.dress(part, look)` 只读取原图及映射区域，缺失或不可读时沿用原件。两个材质区共 288 行，角色释放时随原纹理释放。居民沿用自己的绑定。

### 同族武器持握

`atlases/hero-parts.ts` 按 `WEAPONS` 顺序为主角与居民三视图生成独立格，前三旧格不动。弓默认继承家族弓形及握点 (7,24)。原创持握纹理在 `bowArt` 按武器 ID 追加 `{ rows, palette, tipLength }`。rows 为 46 行、每行 15 个单字符，点号透明，其他字符必须有调色板颜色，零基第 24 行第 7 列须不透明。tipLength 为握点到弓尖的像素距离，范围 (0,24]。未登记走家族默认，非法登记报错。背包图标仍使用武器定义的 icon 索引。纹理不参与伤害或射程计算。

## 铁剑开发预览

开发服带 `ironPreview` 序号时，加载同源工坊清单，校验 192 像素帧格、图片尺寸和三个挂点序列后返回可选的 `ActorSheets.ironPreview`。清单损坏或图片解码失败时整套回退。正式构建和默认地址不读取工坊产物。

### 角色生产包

actorProduction 提供动作轨道和分件矩形。ActorSheets.production 由同一图像批次加载和释放，缺失时允许原绑定继续绘制。运行 node tools/art/hero-four/publish.mjs 从 MZ Animate 骨骼与定稿网格步态同步生成 production.json 和 production.webp，二者一起提交。


Studio 通过公开入口按需读取角色资源。居民按 `actorClips` 的 cell 选择动作表，通过 `loadActorClips` 和 `loadActorRigs` 绑定。旧冒险装沿用 `royalSheet`。怪物使用只读 `creatureIds` 和 `loadCreatureSheets(base, loadImage, id)`，只请求选中身份的纹理。游戏省略 id 时沿用整批加载。加载器返回的图集由调用方持有，切换角色时由工作台丢弃过期结果。

## 工厂预览调用

loadRoom、loadEnvAssets 只要求各自用到的加载依赖。调用方传入取消信号和加载函数，持有返回的图像。CreatureRig.views 可补 se、ne，旧图集继续可用。 [调用样例与反例](../../../tools/workbench/submissions.md)
