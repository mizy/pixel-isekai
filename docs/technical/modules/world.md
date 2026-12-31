# 世界模拟 · world

[模块索引](README.md) · [目标目录](../../../src/world/) · [架构契约](../architecture.md)

公开入口为 `src/world/index.ts`（目标协议）。允许直接依赖：data、memory、compute、assets。

| 契约 | 约束 |
| --- | --- |
| 输入 | 地图定义、时间步、已提交的位置变化 |
| 输出 | 通行、邻域、地形、据点与天气查询 |
| 独占状态 | 区域、空间索引、世界时间和据点进度 |
| 副作用与清理 | 更新区块与派生索引，不修改角色坐标 |
| 验收场景 | 越界查询安全，高速弹穿格不漏候选，离线不结算据点产出 |

## 内部目录

`buildings/`、`chunks/`、`collision/`、`collision/broadphase/`、`collision/narrowphase/`、`dungeons/`、`exploration/`、`generation/`、`navigation/`、`regions/`、`simulation/`、`spatial/`、`spatial/grid/`、`spatial/queries/`、`spatial/visibility/`、`streaming/`、`strongholds/`、`terrain/`、`time/`、`weather/`。仅供本领域内部组织实现。

## 场景物理与组件

`createPhysicsScene<Target, Credit>(capacity, ground?)` 通过 `src/world/index.ts` 创建。每个场景有自己的时钟、代际池、组件列、冷状态表、网格和订阅。`EntityId` 是原始只读令牌。序号仅供同场景画面和回放关联，伪造对象、已退场令牌、其他场景的同号令牌均无效。`spawn` 容量不足返回 `null`。`get` 和 `read` 返回冻结的值，不向外提供列、槽位或写权限。

```text
模板 → spawn → 静置 ── impulse / 质量 ──→ 飞行 ── 首次接触 → 退场
                  ↑                      │                   │
                  └──── 落地，可再施力 ───┘           受击体或物体结算
                  │
                  ├─ slide → 水平滑动 → 阻力、冻结或受阻 → 静置
                  ├─ expose → 湿润、冻结、点燃、导电
                  └─ 耐久耗尽、落地超时、remove、dispose → 回收
```

```ts
const scene = createPhysicsScene<Enemy, Credit>(32, map.tileKindAt)
const off = scene.on(event => record(event))
const crate = scene.spawn(BODIES.crate, { x: 180, y: 100 })
if (crate) scene.expose(crate, 'fire', credit)
const stone = scene.spawn(BODIES.stone, { x: 120, y: 100 })
if (stone) scene.impulse(stone, { x: 180, y: 0, z: 108 }, credit)
scene.advance(STEP_SECONDS, { actors, blocked, eligible, settle, area })
off()
scene.dispose()
```

- `components.ts` 以 `memory.createPool` 和 `createCpuArena` 保存位置、速度、质量、半径和重力。运动、落地寿命、耐久与材质状态按需挂接。运动对象落地后保留 24 秒，再次施力会取消超时。没有施力的场景初始物体留到清场或毁坏。
- `physics.ts` 在场景内累计秒数并按 60 Hz 调度。游戏和仿真逐步交付当前步的起止受击体。一次批量推进只适用于静态宿主或每步路径相同的情况。每步先冻结候选路径，空间网格初筛后按稳定顺序对相对运动做球体扫掠。地面和墙面优先拦截。投射物由原持有者比较地形、物体和角色中的最早接触点。物体不改地形和寻路。
- `sliding.ts` 处理贴地掩体。`impulse(ref, { x: 240, y: 0, z: 0 }, credit)` 给质量 4 的箱子增加 60 px/s 水平速度。表面受撞后的水平冲量取法向动量在地面的投影乘 `slide`。当前步先确定滑行轨迹，后收到的冲量从下一步移动。速度上限 180 px/s。滑体按实体序号逐一确定可行距离，遇固定障碍或另一掩体停止，不做刚体反弹、寻路修改或额外角色伤害。
- 只读 `ground(tx, ty)` 接收格坐标，返回 `TileKind`。每步取中心和四个边缘的 `GROUND_DRAG` 均值，缺省为干土。碰到可达水面会浸湿，湿物阻力取原值的 60%。墙和不可通行水域仍由 `blocked` 拦截。以 `v` 为速率、`a` 为阻力，步内积分时长为 `min(1/60, v/a)`，距离为 `vt − at²/2`。冻结消除速度，解冻后不会自行续滑。

- `ballistics.ts` 在地面坐标之外保留向上为正的高度 `z`。抛物线按固定步弦段求首次交点，再在接触时刻取双方速度。默认重力 360 px/s² 时，单条抛物线每步最大弦高差 0.0125 px。墙体查询沿路径每 ≤1 px 检查中心与四个边缘点。现有二维弹道取 `y-z` 投影。
- `trace(from, to)` 返回最早接触的只读凭据，`strike` 只接受当前场景、当前步签发且未消费的原凭据。箭与飞石对掩体的扫掠扣除同一步的真实位移，冲锋在滑动前读取当下速度。持续突进调用 `rush`，传入实际前后位置和碰撞体，对沿途每个新进入的表面结算一次。
- `impact.ts` 令 `u` 为正的相对法向速度，`m` 为物体质量，`k` 为材质传递率。基础伤害为 `min(32, round(8 m k (u/180)² × 部位倍率))`，头部 1.5、其余 1。水平击退为 `min(14, 7 m k u/180) × 水平法线长度`。无正向闭合速度不造成冲击。角色护甲、免疫、地形限制在原战斗路径处理。
- `reactions.ts` 以材质加当前状态判断响应。燃烧每 30 步损耗 2 点，共四次。水令燃烧熄灭，冻结持续 180 步，受撞时消耗冰层并使本次耐久损耗翻倍。破罐溅水及导电相邻距离为 36 px。一次放电有独立波次号和已访问集合，墙体隔断传播。`area` 交付波次，目标去重和扣血归战斗。
- `on/off` 和退订函数只作用于当前实例。`BodyEvent` 的 `created / impulse / rest / impact / reaction / destroyed / expired` 对应已提交的物体变化，`impact` 表示飞行物接触并退场。角色是否实际扣血看战斗命中通知。重入推进无效，销毁清空订阅与临时状态。

## 运行时调用

createTargetGrid 建立仅含中心点的派生索引。查询按最大半径扩展扫掠范围，contactTime 复核接触时间，同一时刻按稳定 ID 排序。visibleDecorations 只生成可见景物，按脚底深度交给图形层。

### 地理与探索查询

会话从 `world` 入口传入像素坐标和只读进度。查询不持有会话引用，不改变存档。会话按原有时序写入雾格、记录首次踏足、触发提示、结算奖励和存档。

- `regions/location.ts` 的 `regionNameAt(x, y, inDungeon)` 保留地牢优先、边缘及重叠区域的判定顺序。
- `exploration/discovery.ts` 的 `explorationRowsAt(x, y, rows)` 返回邻近九格中发生变化的行和合并后的位图。重复探索返回空数组。`nearbyUndiscoveredPois(x, y, found)` 按配置顺序返回中心距离不超过 76 像素的未发现 ID。`countFoundPois(found)` 只统计已配置的发现点。
- `spatial/queries/anchors.ts` 的 `nearestAnchor(x, y, onlyUncaptured, strongholds)` 按占领状态筛选，等距时保留配置靠前的墨锚，无匹配时返回 null。

```ts
const changes = explorationRowsAt(x, y, exploredRows);
for (const { row, bits } of changes) exploredRows[row] = bits;
const ids = nearbyUndiscoveredPois(x, y, poiFound);
```

### 空间与分块

`chunks/range.ts` 按右下开区间计算视口块范围。`streaming/terrain.ts` 将地形范围裁至地图内，按行加载并维护每实例的 12 块最近使用缓存。`spatial/visibility/scenery.ts` 保留越界景物边距，按首次遇到顺序去重，绘制与景物查询共用遮挡规则。`collision/broadphase/sweep.ts` 只遍历候选桶，超大扫掠改为遍历已占用桶。目标网格继续管理桶、复用和清空，窄阶段复核命中。

`createTerrainChunks(paint, schedule?)` 使用实例私有的请求代次。局部地图可调用 `createTerrainChunks(paint, 6, regionId)`，第二个参数传列数时沿用默认空闲调度。调用 `visible(x, y, width, height)` 同步补齐可见块并返回冻结的有序句柄列表，范围不变时复用。12 块 LRU 优先保留当前视口，剩余额度按移动前缘逐块预绘。大视口仍交付全部可见块，不预取额外块。调用方持有的画面可独立于 LRU 存活。

schedule 接收回调并返回取消函数，默认使用浏览器空闲回调，缺少能力时只按需绘制。换范围、清空和销毁时取消排队任务，绘制前后都核对代次，预取失败由下次可见请求重试。`world.clearTerrain()` 在切图时清空并允许重建，`world.disposeTerrain()` 后查询为空。缓存只持有美术资源，碰撞和据点收益始终使用领域数据。

## 无 DOM 区域查询

从 `src/world/index.ts` 调用 `createWorldQuery()` 和 `createDungeonQuery()`。每次创建独立布局，建议按区域实例复用。返回的 `WorldQuery`、`DungeonQuery` 只提供冻结的记录和查询函数，不暴露栅格、移动命令、画布或纹理。无订阅或外部资源，离场时释放引用即可。

```ts
const town = createWorldQuery();
const { x, y } = town.playerSpawn;
const canStand = !town.circleBlocked(x, y, 6);
const dungeon = createDungeonQuery();
const entrance = dungeon.roomAt(dungeon.spawn.x, dungeon.spawn.y);
```

- 两者的 `width`、`height`、`isSolidAt(x, y)`、`circleBlocked(x, y, r)` 使用世界像素。越界视作阻挡。碰撞沿用四角与四条边中点采样。旧绘制入口保留先 X 后 Y 的移动命令。
- 主世界 `tileKindAt(tx, tz)` 和 NPC、怪物出生记录使用格坐标。玩家出生点、`portal`、`tower`、`objectInteractables` 使用世界像素。传送门落点与交互中心有偏移，交互使用记录的半径。地牢 `spawn`、`exit`、`bossSpawn`、房间和怪物出生记录均使用世界像素。
- 主世界默认 `full` 包含店面、四门和城墙。`createWorld` 的第四个参数可选 `full`、`streets`（无完整城墙）、`base`（无附加店面、北门和城墙）。无图调用方可直接传入对应的 `TownLayout`，例如 `createWorldQuery('base')`。
- `generation/layout.ts` 先执行地形、聚落和出生点清场，再写入店面、城门和城墙占地，应用区域配方后生成碰撞与导航。绘制读取同一布局。地牢两个入口共用 `dungeons/layout.ts` 的房间和通道开凿结果。`buildings/placement.ts` 和 `buildings/fronts.ts` 分别提供清场前的建筑记录和清场后的店面、城墙占地。`navigation/clearance.ts` 只枚举可清理格，生成器负责移除道具和解除阻挡。两区共用 `navigation/passability.ts` 的像素查询和 `collision/tiles.ts` 的碰撞采样。图片透明度只用于绘制贴地和灯光偏移，碰撞没有像素掩码，无需预生成数据。

运行 `node --test tests/integration/{geography,world-query,terrain-worker}.test.mjs` 验证无 DOM 查询、布局分支、通行边界和只读约束。

### 第一章地表候选

[地图工厂](../../../tools/maps/README.md)通过 world 公开入口调用，依赖方向见 [ADR-014](../../decisions/014.md)。省略配方时使用 `chapterOnePlan`。外部输入先用 `readMapPlan(input)` 校验和冻结，无效的区域、越界路径、重复 ID 或超预算操作会抛错。

```ts
const plan = readMapPlan(candidate);
const query = createWorldQuery('full', plan);
const surface = query.surfaceAt(tx, tz);
const height = query.reliefAt(tx, tz);
const preview = createWorld(assets.tileset, assets.env, assets, 'full', plan);
// 切换候选或退出预览时
preview.disposeTerrain();
preview.navigation.dispose();
```

`surfaceAt` 按整数格返回地表编号，`reliefAt` 返回 0 至 255 的山体相对高度，界外返回 0。查询的 `buildings` 是冻结记录，建筑矩形以格为单位，门坐标为世界像素。`connectedTiles(blocked, columns)` 接受行优先的阻挡字节数组和列数，返回调用方持有的四邻域分区标签，0 为不可通行。每次计算使用独立编号，比较两版通行时比较实际阻挡或可达性。无画布查询仅需释放引用。预览的资源租约由创建方管理，关闭时归还。

## 据点

`createOccupation()` 持有每局据点状态。应用在落墨后压制附近普通魔物，按世界时钟调用 `strongholdIncome` 结算产出。

## 世界时钟

每个世界通过 createWorldClock 管理日期与小时。advance 只接受模拟秒，每 14 秒推进一个游戏小时，返回跨过的天数。休息、读档和剧情切换用 set 同步设置日期与小时。absolute 查询绝对游戏时间。暂停、离线和画面帧率均不会自行改变时钟。nightFactorAt 只读小时，计算晨昏系数。

## 地形并行准备

`prepareWorld()` 在素材加载时用独立 Worker 计算地表和阻挡网格。两块字节平面连同版本、尺寸和桥梁标记一次转移。缓冲由新区域独占，线上任务不转移仍有活跃视图的 Arena 页。地图实例化是消费期限。调用 create 或 query 时只取已经就绪且版本匹配的结果。Worker 不可用、失败、结果过期或版本错误时使用同一生成函数同步生成。消费和销毁都会终止准备任务，二次消费被拒绝。房屋、NPC、出生点和后续碰撞规则与同步路径共用。

`tests/integration/terrain-worker.test.mjs` 逐格对比 384×384 个地块，并检查提前消费、取消和失效。浏览器验收还检查运行中实际采纳的生成后端和关闭 Worker 时的兼容路径。

`simulation/income.ts` 读取据点占领状态和绝对时间，返回下次结算时刻和只读产出。首次安排不发放，迟到最多结算一次。应用在奖励命令完成后写回新期限。时钟只维护日期与小时，`weather/sky.ts` 按小时提供当前天光暗度曲线，色彩和渲染属于表现。此处没有新增雨雪玩法。生成准备与通用调度共用 compute 的单次截止结果，撤销时释放候选数组和 Worker 租期。

## NPC 目的地可达性

城镇道路、房屋与摊位碰撞烘焙完成后，应用调用 `world.navigation.start()`。世界将碰撞列的副本交给 Worker，按四邻域洪泛标记连通分量。一张地图只计算一次，搜索队列在各个分量间复用。普通游荡者选点时先查半径碰撞，再用 `reachable(fromX, fromY, x, y)` 排除隔墙孤岛。定时换班者仍走 data 中的人工路标。连通性判定不能代替逐步碰撞，也不生成逐格最短路径。

首次查询为截止时间。Worker 被禁用、输出长度错误或没有及时完成时，使用同一 CPU 函数同步计算。交付、取消或销毁均释放工作线程，销毁后的查询返回 false。无画面地图查询无需启动 Worker。单测见 tests/integration/navigation-worker.test.mjs，真实浏览器采用情况由 test:renderer 验证。

空间网格的 collisionView 仅在显式查询时复制并冻结网格占用和最近一次 CPU 扫掠候选。64 个展示上限不影响碰撞遍历和结算。跨场景先清空桶，导出的数值快照不持有目标对象。

## 会话接入与生命周期

据点由 `createOccupation()` 独占，恢复时复制存档，查询保留原视图身份。修复通过 `prepareRepair` 预检和回滚。可见装饰查询接受模拟时间与画质，静物按对象复用，水轮与晾衣绳按对象和循环帧复用，缓存上限 256。切场调用 `clearDecorationFrames()`。地形动效按可见区域采样，同一时刻重复绘制不推进世界。

## 地图身份和请求代次

createWorld 与 prepareWorld 的构造命令采用与 createWorldQuery 相同的 TownLayout，默认 full。显式指定地图版式时，查询和实际构造应传相同值。装饰图片解码结果只影响绘制。createTerrainChunks 的 visible 同步绘制和异步预取均校验请求代次，clear、dispose 或重入新请求后不得发布旧结果。重入保留最新可见列表，销毁后恒为空，缓存最多 12 块。碰撞、出生、传送与按绝对时间计算的据点收益与缓存命中无关。

## 空间索引与风动画

调用方每批执行 grid.begin()，逐目标 grid.update(id, x, y, radius)，最后 grid.end()。原格内只更新数值，跨格迁移，缺席目标移除。first 仍按时间与登记编号决胜，clear 清场。旧 collisionView 返回独立冻结值。

`world.visitMotion(emit, x, y, time, low, width, height)` 只遍历当前区域的水面、草叶与芦苇，按相位同步发出相对坐标和 0 到 19 的图案编号。公开 paintMotion 将指定图案写到调用方的离屏 8×8 区域。drawMotion 复用同一算法。世界域不持有 Pixi 资源，不更改碰撞和收益。

切图、清空及销毁先递增请求代次。外部预取取消函数抛错时记录错误，继续清空地形缓存。已销毁的 visible 返回空列表，旧任务乱序完成不能发布。接口和依赖不变。

### 地形清场

`clear()` 先清空可见列表和缓存，再撤销排队任务。清理期间的 `visible()` 返回空列表，清理结束后可以再次访问。每个预取回调最多执行一次。晚到的取消函数只撤销原请求，旧代次不能写入新缓存。销毁后永久返回空列表。碰撞、收益和依赖方向不变。

垂钓的 Scoped Cast 由 `createFishingCast()` 创建，私有累计模拟秒；`advance(dt)` 仅接受正且有限的步长，等待1.4秒进入咬钩，2秒有效窗口结束即错过，`reel()` 只接受咬钩时一次成功。只读冻结快照供展示，终态不再被推进，不持有奖励、场景、存档或输入。应用 owns cast 生命周期、重试、取消及成功后 POI 原有结算。

东部森林的林道断碑与藤蔓宝箱通过 data 的 `FOREST_TRAIL_POINTS` 共用实际地形路线。landscape 在树木等物件布置之前铺设两格宽的曲折旧土路；仅改草地/森林地块，保留道路、水域、据点、交互点与旧存档坐标。土路通过原有树木布置规则自然获得实际碰撞净空，并非额外导览系统；测试对每段中心与两格净宽使用同一世界碰撞查询验证。

## 第二页区域布局（P1，尚未接入正式传送）

从公开入口调用 `createValleyQuery(bridgeRestored = false)`，得到局部像素 1536×1536、区域 ID、冻结入口/出口/目标及两处过河端点，`tileKindAt` 用局部格坐标；碰撞和导航沿用现有世界 tileCollision/connectedTiles，没有另建碰撞引擎。导航是四邻域中心格连通查询，不替代人物半径；玩家路径验证必须另采样 `circleBlocked(...,6)`。生成一次的私有地面数组决定水和 void 的实体阻挡，不暴露数组或修改命令。修桥通过明确的只读构建参数重建区域，仅桥位 24 格改变；未修状态、已修状态和第一页实例互不污染。P1 不新增场景或存档状态。

`createValleyWorld(tileset, bridgeRestored, paving)` 将同一布局接入原 `terrainSurface`，提供 `{query,surface}`，其 surface 复用主世界瓦片细节、动态水/草、HD 分块、12块 LRU 与小地图；6×6区域分块，按区域/已修状态命名，不使用第一页 24×24 上界。主世界默认保持原分块ID、尺寸和 worker 协议，小区域导航使用同一 CPU 连通算法（原 worker 只接受384格）。 主世界西北遗迹地表通过同一个 `paintGroundArt` 绘制入口，在世界构建时预选干地且半径6不阻塞的固定单元，不新增深度对象、纹理缓存、动态绘制或地形状态。 河谷旧水墩以原已有阻塞水格为完整组门控，复用同一静态分块回调，区域可选 `occludesGroundMotion` 仅按水纹7×2像素轮廓与不透明石面相交抑制原水纹，未修改 tile/collision、连通或存档。P2 由 application 负责真实区域进出、资源失效和保存，不让 UI 直接切换查询。

独立无 DOM 验收 [valley.test.mjs](../../../tests/integration/valley.test.mjs) 检查 96格边界、精确路线 123→93格（半径6连续采样），只封南/北通道和同时封两通道、实体与地面一致以及缓存隔离。[valley-terrain.mjs](../../../tests/e2e/valley-terrain.mjs) 在本地 Chromium 使用实际项目 atlas/paving 对同机位修桥前后、南石道、入口和台地出图，不是可玩入口。

失色河谷 P2：`createValleyWorld` 为活动区域返回只读 query、复用的 terrain surface 与相同瓦片碰撞的 moveWithCollision；区域选择、真实切换与 v8 保存位于 application/saves。地图为 96×96，独立入口/出口与北桥、南石道两条拓扑，禁止将局部坐标解释为第一页坐标。

P3-B 北桥修复使用已有 createValleyWorld(..., true) 生成同一区域新地形、碰撞、导航与区块 ID (:restored)；application 的活动区域 owner 只替换该 visit 的 data，旧 :draft 视图不再使用。验证连续穿过整段 x44–51/z48–50，而不只是通过南路的总体可达性；南路始终独立通行。

东部森林灰狼出生格 (278,156)、(288,181，精英裂爪灰狼) 通过原有 monsterSpawns 输出，沿用出生点避障与清场规则。

银鬃狼王位于 (292,163)，按主世界精英规则生成。wolfKing 变体不触发地牢结局。

## 醉月鹿室内静态美术接口（分工交接）

`world/index.ts` 暴露 `MOON_DEER_ART_LAYOUT`、`MOON_DEER_ART_IDS`、`MOON_DEER_ART_PATH` 以及 `paintMoonDeerBase` / `paintMoonDeerFurnishings` / `paintMoonDeerForeground` / `paintMoonDeerInnArt`。该接口仅从统一的 `world/interiors/moon-deer-layout.json` 读取冻结的静态视觉布局，接受调用者已经解码的 `InteriorArtImages`（文件和锚点由 `public/assets/ai/interiors/moon-deer/room-art.json` 给出），也接受只读的 `InteriorArtActor` 绘制节点。家具、桌面摆件与调用方实际角色按地面 foot Y 排序，前景墙与局部灯光最后绘制。无 `Image` 初始化、副作用、玩家模拟、场景选择、碰撞、NPC 行为、对话、奖励、存档数据或楼层切换；不能用于判定阻挡，坐标为逻辑像素。现有资产 owner 负责解码和生命周期、区域 owner 负责真实的上下线/门口交还以及冻结的角色视图，场景 owner 负责相机和 HUD。

批准的视觉布局画布 288×240、地板 `(16,80,256,144)`、南门宽 48，玩家入门建议 `(120,205)`、罗莎服务前建议 `(211,180)`；原外部入口/罗莎/老皮坐标不改，建议返回已核验的外部门前安全落点。`node scripts/interior-isekai-stage-room.mjs` 从原 55 件不可删的完整美术库中选择本室实际使用 28 件，生成约 444KB 无损 WebP 及其清单；其余素材不进入运行包。真实接入必须沿 `createActiveArea` 的唯一选择、原存档规范与角色服务行为完成，必要时先明确过渡SOP；不能以当前静态接口替代真实区域状态。未改 `application` 或 `scenes`。

验收：`node --test tests/integration/moon-deer-art.test.mjs`；`node tests/e2e/moon-deer-native-art.mjs /tmp/moon-deer-native` 启独立 Chrome / Vite，解码已进入 public 的 28 资源、检查与源透明度逐像素一致和预乘色差≤3/255，使用真实 world export 绘制原角色图集站位，三屏两个视角与批准的 PNG 美术预览对比。PNG/WebP 浏览器解码的取整导致少数通道差 5/255，平均约 0.102/255，验收保留 max≤6、>4样本≤100、每通道平均<0.2；不要宣称实际游戏入口已通过。正式运行仍需自然旧/新档进店、实际服务复原 HP/MP、离店回镇、跨区存读、PWA 缓存与性能验证。

### 失色河谷真实往返的纹理依据（225–230）

`valley-route-hint-art.ts` 由原 `createValleyLifePainter` 消费同一地坪/碰撞及实际 `bridgeRestored`，使用4件原创32逻辑像素的纹理路标：每件统一铺在四个已存在可走干地格，只在每个真实tile内裁剪，北桥原断片/已修完整形状从西岔与东岔同源同步，南石道、返镇纹理始终保留。原路径、河面、门、缓存选择、碰撞与剧情均不改变。`paintValleyStory` 的可选只读 `EnvAssets` 参数经既有Codex分工明确授权，仅从原 scenePainting 一处传现有 `session.assets.env`，不改公共加载器。灯/记忆真实选择只在原东岸台地接近段画对应原创纹理，真正灯和两旗的动态采真实灯火玻璃/蓝布原图像素，固定材质锚点、保留原光晕，不以手抠几何像素冒充特效。无资源保留原静态绘制，原可交互目标、状态、奖励、save与选择逻辑保持由application独立持有。见 `tests/integration/valley-route-hint-art.test.mjs`、`tests/integration/valley-ferry-visual.test.mjs`、`tests/e2e/valley-route-textures.mjs` 和 `tests/e2e/valley-route-live.mjs`。 `tests/e2e/valley-route-cache-performance.mjs` 在同设备真实terrain factory，从四场实走记录重放相同摄像锚点；两桥态使用原 `surface.clearTerrain()` 后重建同机位画素一致，未改原缓存算法。原/新三轮中位与P95、压缩资源字节、解码RGBA估算及独立JS heap采样可核对，非实际全游戏或手机FPS。

### 四室交互焦点只读查询（201–206）

`world/index.ts` 公开 `interiorTargetAt(id: InteriorId, feet: Readonly<{x:number;y:number}>): InteriorTarget | null`。它只读取同一冻结布局、原服务半径与前侧条件；保留原门槛优先，其余按原每房间目标顺序。 `createInteriorRoom(id).target(feet)` 直接委托此函数，场景画师每帧用同一玩家脚点查询，既不持有选中 ID 也不推动行为。原碰撞格、区域 ID、入口、对话和存档不变。正确：`const focus = interiorTargetAt(id, playerFeet)`，传给画师的瞬时视觉输入；错误：独立算铃、炉或门的距离，或把画师焦点写入玩法和存档。原 346548 个整数脚点（四室含外围一像素）目标及半径5碰撞哈希与 6062b37 提取前逐位一致，额外验非整数半径、侧边及空地。

同一 visual focus 只装饰真实对应对象：吧台短边与原汤盅、接待铃、实际告示板页角、原锻造侧反光、露娜讲页、实际出口门槛；皮普/格伦由场景画师在原角色精灵的边缘短暂显出轮廓。静态对象、非命中服务点和空地不显示新增提示。局部材质反馈无新提示、碰撞、灯光来源或奖赏；原酒馆新增1张真正引用的透明原创蒸汽纹理，炉火/灯芯/桶水/晶体/原纸角直接使用原画局部纹理。既有低细节输入只冻结本域动效，保留原静态形状和真实焦点短边。生产场景不再独立判断距离，锻造炉的环境火粒不随目标变化。见 `tests/integration/interior-target-focus.test.mjs` 与实际触屏 `tests/e2e/interior-focus-201-206.mjs`。

### 四室前景与文字的局部避让（207–212）

`interior-bases.ts` 共享原四室的静态家具脚底尺寸，画师只读取原碰撞基脚，不改变实心点查询。`interiorOcclusionWindow(sprite, baseTop, feetY, playerFeet)` 只对家具上部与原玩家头身/足底阴影真实相交返回裁剪区，原物件基座、相邻物件及物理脚点保持；原深色椅背与塔书架优先确保脚底与阴影可见。前后层由原脚Y排序，只有玩家头与家具上部重叠才局部透明，非遮挡为原画素。`interiorLabelPoint` 与 `interiorFocusBounds` 只规划当帧原名字及原出口文字，避开玩家头部、实际当前材质焦点与彼此；若无任何安全位置，宁可不画重复场内文字，原HUD交互提示不变。错误：根据高亮写入服务或剧情，按玩家距离改变炉火强度，淡化整个室内家具，增加另一个互动标签。`tests/integration/interior-visibility.test.mjs` 验真实家具上部/碰撞基脚及文字反例；原服务、门和横屏遮挡通过 `FOCUS_EXTENDED=1 FOCUS_VISIBILITY=1 node tests/e2e/interior-focus-201-206.mjs` 走原触控路径验收。

### 遗忘画室：真实场地层与原美术画师（213–224）

`world/index.ts` 公开 `createAtelierRoom(key)` 与冻结 `ATELIER_LAYOUTS`。四个局部键仅表示场地（foyer/gallery/deep/finale），**不是 AreaId**。房间返回只读尺寸、原 `movementCollision`、`entryFrom(neighbor)` 与 `portalAt(feet)`。门查询只有真实布局中的相邻边，拒绝非相邻来源、墙外、非数和原脚底障碍；入门落脚退出触发范围，双向可达，不执行传送、存档、剧情或任务。外侧只有 foyer→valley 的候选原干地坐标，不授权创建真实区域入口。画师和走位共享同一 `layout.floor/props/doors`，L 廊采用真实地坪并集与脚基座，深厅保留中央及外围退路。正确：调用方建立一次房间、使用场地坐标和自己的移动/切区事务；错误：把临时 field key 当作区域 ID、从画师修改存档、凭图形猜入口或在动画帧反复构建场地。

`ATELIER_ART_SOURCES` 是29张真实资源的静态只读映射（原18图+11既有画室/展廊图），`atelierResourceIds(room)` 返回每厅稳定资源清单。调用方拥有加载/释放、canvas factory及原角色精灵回调；`prepareAtelierArt(room,images,factory)` 只在资源生命周期开始时烘焙固定地面/门墙与实际原画动画纹理帧，返回独立只读引用对象。`paintAtelierRoom(ctx,room,prepared,actors,{time,restored})` 只合成已准备场地层、原陈列纹理和按脚Y排序的原角色，按当前时间采原纹理帧，不逐帧重绘静态底层或滤镜采样。缺图/错场地明确失败；调用方释放整个prepared与原图即可，无全局可写缓存。展廊的挂带、纸角与绒布以真实PNG纹理、固定锚点与局部作者mask变形，原木架、腿和通路不动。展廊沿用每件 24 帧。窗玻璃和挂稿纸角各预烘焙 16 帧，按原图三倍像素采样，挂点与遮罩外像素不变。只有 deep 的外部只读 `restored` 使用原纸材质恢复外围淡色纹理与原陈列，中央留白在实际 Canvas 像素级一致；原地形/查询/任务不变，撤销后画面一致。七条有向门用原布局精确差集裁剪墙沿，门宽正/反例与入门脚点实际矩阵验证；南门近处原门楣剪层，头部透明源像素与实际合成检查，无假入口。两档真实场地销毁caller准备层引用、错厅拒绝、重新加载后同图；记录每厅源PNG压缩字节、准备canvas数和RGBA像素内存估算，非实际GPU/手机内存。场地夹具核对遮罩、复色、门洞和重建。游戏内路线由 [双档回归](../../../tests/e2e/thread-knight.mjs) 单独覆盖。场地测试见 `tests/integration/atelier-field.test.mjs`、`tests/e2e/atelier-field-render.mjs`。

### 醉月鹿首层可走区域

`createMoonDeerRoom()` 只读返回画幅尺寸、入口、交互目标和碰撞查询。地板、门宽、角色脚点与家具全部取自同一份布局。各家具仅按底部占地阻挡，柜台、墙面和桌面上缘可遮住后方角色。室外地格和室内家具分别提供实心点查询，共用 `movementCollision` 的八点采样与分轴移动。正常行走和室内存档恢复均使用半径 5。世界层不切换场景、不结算汤和任务。

### 晨星公会与共用室内美术、碰撞

公会真实局部布局为 416×256，地板 384×160、门48、入口(184,219)、接待(198,180)、告示(62,114)。`INTERIOR_ART_LAYOUTS`、`paintInteriorArt` 与 `createInteriorRoom(id)` 同时服务酒馆及公会，原酒馆入口 API 保持兼容。两室均以同一分轴移动与5px脚点碰撞、脚锚排序和家具透明前景合成；差异仅是静态布局、家具底部和原交互目标。world 不修改玩家、奖励、任务、区域选择或持久化。仅所需26个公会无损 WebP 被发布为运行资源，源80件保留。

### 晨星铁匠铺

第三间房复用同一美术/碰撞实现。原外部建筑(171,142,9×9)立面中心新增独立门目标(175,151.1)，原格伦(174.5,152.4)与室外熔炉(172.5,152.9)保留；外部门及接近点用实际世界碰撞查询验证不阻挡。内景画幅320×256、地板288×160、南门48px、入口(160,218)、格伦(168,172)、熔炉(71,166)。仅23个实际需要的无损资源新增，80件源库与之前酒馆、公会public资源内容不变。

星辉魔法塔首层使用同一室内布局及绘制规则（画幅320×256，地板288×160，入门160,218，讲台右侧露娜196,142，教学脚点196,178）。原外部塔门146.6,178.6和露娜151,179.2保持；两点单位为地图格而非像素。23件选用原生图从原93件源库严格按清单发布，80旧源和前三室原生图不改。没有尚不可达的假楼层入口。

createAtelierRoom(key) 提供冻结布局、entryFrom、portalAt 与碰撞查询。prepareAtelierArt 使用调用方的画布工厂，paintAtelierRoom 按脚点绘制角色。房间不读写剧情和存档。

## 实体查询和分区

```ts
const frame = createEntityFrame(tick, observations)
const hazards = frame.nearby('npc/tom', 80, { threat: true })
const home = frame.related('npc/tom', 'home')
const stream = createSpaceStream(load, 4)
const street = await stream.open('street')
if (street) await stream.cross(street.space, feet)
stream.dispose()
```

- `WorldEntity` 包含帧内唯一编号、空间、像素坐标、标量特征和具名关系。查询冻结值，距离含边界，邻域只看本空间，排序按编号。显示编号不能作为写入凭证。物理组件生命周期保持原协议。
- `generation/spaces.ts` 通过 `createWorldSpace(plan,gates)` 提供格心连通、角色碰撞、分步移动、目标门、地形邻接、脚点遮挡顺序。配置使用格，移动和门切换使用世界像素。输入只读。绘制以地面、脚点之前的物件、角色、脚点之后的物件为序。
- `streaming/spaces.ts` 的 `compileDistrict` 按实例生成双向门。`streaming/borders.ts` 的 `joinSpaceEdges(a,b,'east')` 或 `'south'` 返回追加了双向边界门的两个数据源，整边格数须相同。四区交点保留，不自动加门。只在移动或交互命令明确要求跨区时调用 cross。
- `load(id, signal)` 按需返回 SpaceSource。缓存按最近访问淘汰。open 返回当次激活的空间与落点，旧空间引用不可再次过门。cancel 只取消在途请求，dispose 同时清缓存。加载器响应 AbortSignal，迟到结果即使忽略取消也不会生效。

### 独立仿真与恢复

```mermaid
flowchart LR
  Before[只读帧] --> Rules[组合各条规则]
  Before --> Cmd[外部命令]
  Rules --> Merge{字段冲突或悬空关联}
  Cmd --> Merge
  Merge -->|有| Before
  Merge -->|无| Next[提交下一帧与空间索引]
  Next --> Save[序列化 tick 和 rows]
  Save --> Before
```

```ts
const sim = createEntitySimulation(space.frame, [movement, observe])
const frame = sim.read()
sim.step(frame, [{ id: 'tom', traits: { working: true, obsolete: null } }])
const saved = JSON.stringify(sim.snapshot())
sim.dispose()
const restored = createEntitySimulation(JSON.parse(saved), [movement, observe])
```

`simulation/steps.ts` 的 EntitySystem 是只读帧到 EntityChange 数组的纯函数。例中 tom 须已在帧内，movement 和 observe 分别由调用者提供。新规则只需声明读取条件与写入字段。所有系统及外部命令在步末统一生效。新增实体下一步才可被规则观察。删除实体时同一步解除全部引用。位置整体写入，特征与关系按键写入，null 删除。重复写入同一字段、过期帧、重入、悬空关联及无效坐标拒绝提交。规则的外部副作用无法回滚，不可在其中发奖励、写档或修改实机登记表。

`navigation/walking.ts` 以目的地反向建立四邻域路线，多个居民复用同一个门的结果。缓存按空间实例隔离，最多 16 个目标并按格数缩减。区域静态几何变更时重新创建空间。仿真快照保留编号、数值、关系与时刻，恢复需重新注入同版本的规则、地图和模拟时间。该机制仅面向激活分区与无渲染试验。大规模逐步复制有内存与 CPU 成本。
