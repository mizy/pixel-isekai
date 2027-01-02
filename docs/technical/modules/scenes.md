# 场景 · scenes

[模块索引](README.md) · [目标目录](../../../src/scenes/) · [架构契约](../architecture.md)

公开入口为 `src/scenes/index.ts`（目标协议）。允许直接依赖：ui、animation、effects、graphics、audio、world、characters、combat、dialogue、assets、data、input。

| 契约 | 约束 |
| --- | --- |
| 输入 | 模式、区域、游戏公开接口 |
| 输出 | 场景实例、退出结果 |
| 独占状态 | 标题、序章、大世界、地牢与结局各自的订阅和资源租期 |
| 副作用与清理 | 退出取消任务、退订、释放场景引用 |
| 验收场景 | 进出地牢两次，命中只播放一次 |

主角绘制、剑光与施法挂点共享 `heroPose()`。前摇与空挥取只读 `attackAim`，命中优先取 `swingContact.angle`，移动和停步取角色 `heading`。

## 内部目录

`dungeon/`、`ending/`、`overworld/`、`prologue/`、`title/`。仅供本领域内部组织实现。

## 物体快照

`sceneSnapshot().props` 只包含当前场景的只读外观、位置、高度和状态。地面阴影跟随脚点，飞行物投影在 `y-z`，状态图层随实际燃烧、湿润、冻结和电荷变化。视图不更新组件，不发伤害。

## 运行时调用

createSceneSnapshot 复制世界、地牢或失色河谷的相机、角色与投射物。buildWorldSceneInput 将快照、图集和区块查询转换为 SceneInput。场景只向渲染层交付画面描述，无法发出战斗事件。切换区域时先让旧命中订阅失效，再清理粒子、飘字、弧光、目标和待执行动作。图形宿主的首帧提交前重新查询当前场景，避免异步初始化完成后显示旧区域。

主世界和地牢共享 `monsterFrame(selection)` 查询。快照携带预警状态，场景将擦除团（eraser）和哥布林王的可用帧放入按深度排序的精灵列表。缺少查询或返回 null 时由原画布绘制，避免漏画和重复绘制。新增场景只需提供同一查询，无需拥有帧缓存或访问角色实例。

## 标题、地牢与终章的调用边界

首领快照保存原始锁点相对位置、姿势、阶段及技能时钟，显式读取名册访问器。它们变化时重新生成快照。骨架层与 Canvas 使用同一套[首领动作](animation.md#boss-clips)，程序帧换算留在缺图回退路径。地牢覆盖层只查询当前资源租约下的王皮肤，已绘制高清锤时禁止叠画旧锤。存活纸影在两种路径均为 48% 不透明度。

```text
击败成功 → 当步退出 actors 和战斗 → 会话复制脚点、朝向和片段参数
                                   ├→ exits      → death → 淡出
                                   └→ paperExit  → false_dissolve → 淡出
```

主世界、地牢、河谷和画室按脚点排列退场快照。WebGPU 深度层或 Canvas 只绘制一次，不附加名字、生命、锁定或碰撞体。动作读取未冻结的 `motionTime`，旧快照可回落到 `time`。展廊纸影被击破或随真身退场时沿用独立查询。纸影播放时长取自原片段（17 帧，28 fps），缺少骨骼图时用原图集淡出。暂停冻结游戏时间，切厅和读档不继承退场特效。

应用从 `src/scenes/index.ts` 导入以下接口。它持有会话、选择位置和确认框，每步只消费一次点击。场景函数使用当步参数，不保存回调或注册命中监听。

- `title/` 的 `titleMenu(selection, timestamps, summary)` 只为最新槽位查询摘要。同一时间优先首槽。应用先取 `titleKeys(pressed)`，再把按键和点击交给 `titleNavigation`。`slotNavigation` 返回按输入顺序执行的操作，确认框打开时只处理切换和确认或取消。`slotAction` 根据模式和占用情况决定读取、新建、提示或请求确认。读写、导入导出、音效和切换仍由应用执行。
- `prologue/` 的 `PrologueScene.dialogueReadout` 是由序章独占的只读冻结快照，提供说话人、完整文本、当前可见文本、是否可翻页。画布渲染和竖屏应用读取同一快照，不自行推进字符时间或重复持有场景状态；首次输入补全、再次翻页，回放防误触与自动继续由场景处理。验收见 [序章状态测试](../../../tests/integration/prologue-readout.test.mjs) 和 [真实入口试玩](../../../tests/e2e/prologue-onboarding.mjs)。
- `createArrival(world, checkpoint)` 在现代幕结束后接管广场演出。`stage()` 提供相机、骨骼姿态和只读演员投影。地形、景深、灯光、居民与断桥继续通过主世界 WebGPU 渲染。叠加层仅绘制特效和提示，自动对白复用 `drawDialogue`。交互命令、试笔、读档和公会登记由应用处理。演出工厂从公开入口调用同一场景。
- `dungeon/` 的 `sceneCamera(query)` 对主世界和地牢共用同一限位与像素对齐规则。应用写回视口并设置变换。`drawDungeonLevel(ctx, view, drawHero)` 只绘制当前帧，按背景、灯光、预警、屏障、深度排序实体的顺序执行。叠加层跳过静态画布查询和角色精灵，保留血条。应用随后绘制斩击、锁定、掉落、投射物、粒子和飘字，再用 `dungeonHud(facts)` 生成 UI 视图。暂停时不查询出口。
- `ending/` 只适配方向键、确认、取消和按钮命中。应用调用 `decideEnding(selection, { ...endingKeys(pressed), clicked: endingButton(click) })`，由 story 处理同帧优先级。应用执行后日谈或保存后返回标题。

验证见 [场景模式测试](../../../tests/integration/scene-modes.test.mjs) 和 [终章切换测试](../../../tests/integration/story-transitions.test.mjs)。切换时继续使用既有订阅清理流程。

## 大世界帧交接

`convertWorldScene` 仍负责角色动作、施法环、投射物和图集选择。主世界区块与地牢静态画布统一用 `terrain.map(groundPatch)` 转成绘制描述，清屏色由 graphics 的 `sceneBackground` 查询提供。场景保留原有视口校验与缺帧回退，主世界继续向 world 查询可见装饰。相机到缓冲区的变换、最终裁剪和绘制深度由 graphics 在提交时计算。场景无需持有 Pixi 对象或释放纹理。验证见 [场景转换测试](../../../tests/integration/visual-scene.test.mjs) 和 [可见帧测试](../../../tests/integration/frame-extract.test.mjs)。

## 场景光源交接

`buildWorldSceneInput(source, assets)` 在 `source.lowDetail === false` 时从快照提取火球光源。大世界另取 `source.nightFactor()`、灯位、灯高、颜色、强度和终章标志，按模拟时间计算脉动并忽略过暗的灯。地牢只接收火球光。敌方火球保留紫色，法球继续由 Canvas 绘制。场景向 graphics 交付数值，不传递会话或游戏实体。

worldSceneFor 在生产接入 createWorldDetails(view)，场景转换以快照、代次和光照状态查询局部纹理描述。水草按 256 像素块、普通每秒 8 相位和低档 3 相位离屏加工。掉落、预警、护盾、斩击、拖尾与地牢光源通过 WorldSprite 参与 GPU 合成。旧帧引用的画布不重绘。可见 HUD 绘制任务标识、文字、血条、锁定提示和面板。离屏参考绘制只供加工与对照。

主角的 `appendActor` 将实时皮肤的每一层映射成独立 `WorldSprite`，带上同一纹理源、切片、枢轴、朝向、角度和脚底深度。阴影与法阵在身体下方，残影先于身体，受击高光最后提交。无皮肤时提交原图集帧。世界和地牢复用同一入口。

主世界 NPC 的格号通过 assets.residentCell 查询，输入为本场景的 ActorSheets 和出生点的 id、portrait。Canvas 的 actorPainting 使用同一查询。场景不会修改格号注册表。骨骼工坊的试播向 buildWorldSceneInput 注入独立快照，复用 WebGpuRendererHost，关闭后释放画布、设备资源和刷新回调。

居民动作由 `SceneSnapshot.actors[i].animation.customClip` 传递。快照只复制 ID 和秒数，冻结后不会随下一个模拟步改动。省略字段即可恢复普通动作。场景不推进居民动作时间，也不持有取消函数。实时皮肤沿用 visitSkin 的部件映射。

## 会话接入与生命周期

应用在每局首次进入世界时调用 `const build = createWorldSceneBuilder(query, assets)`，随后每帧调用 `build()`。空场景或缺少资源返回 null，菜单与换局时丢弃构建器。可选 query.run 区分场景代次相同的不同局。格号按图集、出生表身份与场景代次缓存。冻结的地形句柄与列表、地牢底图和不变的装饰描述可复用。动态精灵、视口与动画仍属各自帧。切换到低档时传递 `refraction: false`。工坊单帧调用 `buildWorldSceneInput(query, assets)` 保持兼容。

角色、聚落、战斗、主世界和地牢绘制由本域组装。只接收表现端口与 `WorldSceneQuery`，不持有完整 Game。每次按当前快照请求怪物帧和装饰帧，切换帧解析器无需重建场景。画面使用场景时间，冻结世界时不读取墙钟推进动画。

`createSnapshotReader()` 每局持有弱引用缓存，返回与 createSceneSnapshot 同形的冻结值。只共享身份、外观、坐标和全部动画字段相同且无自定义动作的怪物行。帧数组、火球元素和新动画独立快照。场景通过应用提供的 `lightBlocked(x,y)` 读取当前地图阻挡，在可见灯附近生成只读遮光数据，低档省略该通道。领域依赖不变。

## 场景内动画贴图复用

场景通过 world 公开的 visitMotion 与 paintMotion 缓存至多 20 张小纹理，视口移动、换相位和切场更新放置列表。旧列表及纹理不重绘。仅提供 drawMotion 的输入继续分块离屏加工。独立精灵减少外部图片复制，代价是更多实例上传。chargeLight 为可选只读手部光源，前摇结束或死亡后不再提交，低档由场景关闭光照。

标题按 `menu.view.items.length` 调用 ui 的 `TITLE_UI.rowY` 定位点击，行间空隙不激活选项。进入存档模式仅绘制 `drawTitleBackdrop` 和存档面板，使用 `SLOTS_UI` 命中按钮。确认框独占输入，取消不写入存档。

Presentation 新增只读 day 和 drawn(id) 用于小屋、画册和遗物绘制。

undoReady 由会话按三秒窗口、学习进度、冷却和剩余墨派生。地牢与大世界复用交互命令，读档和切场景清空历史。

大世界按可见区域将补绘、城镇、天气与装备效果做成局部离屏纹理。缓存键随补绘进度、时段或动画相位更新。已提交的纹理不原地重绘。世界位置与遮挡顺序由 graphics 的 WebGPU 精灵通道处理，家园菜单属于 HUD。

### 绘制查询的寿命

应用提供的 Presentation 是实时只读查询。怪物列表按成员身份及顺序缓存，地牢仅公开尺寸、静态图、灯、房间名查询、首领和成员。发现记录连同子项冻结，变更后产生新值。展示消费者不能从玩家、交互点或 HUD 改写存档。需要跨帧保留位置时使用 `sceneSnapshot()`。读取器仅复用字段完全一致且没有自定义动作的冻结角色快照，切帧不复用可变列表。沿用已有依赖。

序章 `update(dt, input, finish, screenH)` 按逻辑屏高计算点击位置。展示层只取得冻结的 `presentation.render`，绘制不缓存输入变换，也不推进跳过、结束或写档。旧绘制句柄不能修改当前剧情。

`details(snapshot, generation, lit, lightBlocked)` 可传入现有世界坐标遮挡查询。缺省时保留完整尾迹。有墙时按弹道方向反向采样，按可见长度复用局部纹理，既有帧不重绘。街景保留原脚底排序，风动图块保留一格余量。无命中、存档和随机流副作用，依赖不变。

## 首帧标识

`worldSceneId(scene, generation, run?)` 用地图名、场景代次和可选局号生成与 createWorldSceneBuilder 一致的标识。应用可在提交新局后、首次绘制前取得同一标识，无需提前提取精灵或请求地形。纯查询，无新增依赖。

Canvas 和 GPU 叠加层在深度排序后共用 `createEliteDust`。实例首次使用时烘焙一张 192×64 的尘雾、气流与砂砾纹理，随场景绘制器释放。四种精英均由 `eliteZone` 决定中心和半径，由 `eliteWindup` 决定进度。锁定层只保留名称和高亮血条，首领沿用已有阶段血条。详见[战斗预警原则](../combat-presentation.md#immersive-tells)。

第二页通过同一 scene snapshot、terrain surface、地图和 camera query 提供绘制输入；独立局部地形 1536×1536，隐藏第一页居民、地标与笔迹叠加，只绘制本区域返程门与导航。确认面板只回传进入/取消意图，无坐标和存档写权限。

P3-A：`overworld/valleyPainting` 用本页 data 中的坐标和只读 questChoice 快照绘制残稿、摆渡人、灯与渡船；灯或记忆分别生成局部暖光或蓝色复色结果，不持有存档或任务。原创像素摆渡人共享 UI painter，选择 UI 只回传键盘/触屏 intent。HUD、渲染、返程均不伪造已选标记。

河谷与主世界共用动态水面和植被绘制。第一页面的发现点只在主世界提交，旅人抉择变化会刷新只读快照并按人物或路标选择纹理。地形替换沿用区域内的角色与镜头。

灰狼预警读取怪物快照的目标坐标、castT、attackT 与 attackCd。落地判定后停止绘制危险圈，恢复期间显示反击提示。图集使用固定脚底。

狼王沿用 `forest_wolf` 的动作与战斗身份。冻结的角色快照只为狼王附加 `wolfKing: true`，复用前比对该字段。WebGPU、Canvas 和重生动画都用资源域的 `monsterSheetKey` 选图。第 7、8 帧腾空，第 9 帧落地，预警仍从实战判定读取范围，贴图不能改变伤害。

触屏横屏镜头接收实际逻辑宽高。例如 844×390 无安全区时，视野约 584.31×270，1024×768 为 480×360。变化的轴按实际跨度重新限位，地牢比视野小时居中并在外部补砖墙。面板原点由场景随缩放更新，HUD 顶部避让安全区。旋转后重新计算，不改玩家世界坐标或存档。

### 野外首领

外观快照保留 fieldBoss，按身份选择图集。世界层按锁定距离绘制预警，探索名称相交时淡化，横屏通知避让，不修改命中与交互。

普通怪预警从 wildZone 读取命中几何，在世界角色深度绘制后叠加。Canvas 和 WebGPU 共用图集身份及各自的蓄力时长。

石侍预警通过只读的 presentation.world.isSolidAt 查询当前区域碰撞，逐条截断墙后虚线。实体石片的真实接触仍由战斗扫掠决定。场景快照保留 shard 类型，细节层复用独立石片纹理，主精灵层不重复绘制火球。无新增订阅或缓存所有者。

### 河谷狩猎

破面幽灵的三条虚线逐条读取 wildZone 的发射原点与角度，提示方向，命中由飞行物决定。

### 横屏战斗界面

暂停视图透传 mapVisible，只读展示本会话小地图开关。

`moon-deer-tavern` 走现有场景快照和合成层，跳过室外地块、光照与精灵提交。房间使用区域尺寸居中，`paintInn` 以人物实时姿态、原居民图集和布局脚点向世界美术接口提交排序节点，最后复用 HUD、对话和暂停界面。

晨星公会与酒馆共用 `isInteriorId` 识别的真实场景快照和画面合成，按实际房间尺寸居中、原人物和布局脚点排序，不新增独立渲染系统。HUD、对话和菜单保持原界面。

晨星铁匠铺由同一个室内 painter 合成真实玩家、格伦、灰褐石板、道具及暖光，锻造仍是原会话原面板，未改变展示路径与状态协议。

星辉魔法塔由已有室内合成器绘制首层，讲台和原居民脚点独立深度排序，露娜站位明确。无新HUD或技能面板。

### [战斗表现](../combat-presentation.md)

`Presentation.swingContact` 只提供表现所需的首次命中信息。普通剑击的 `blade` 效果读取当前姿态与真实刃尖。狼类在 Canvas 与 WebGPU 共用脚底和挤压比例。


`paintBattleArc` 和 `paintProtection` 接收只读弧光、屏障或星辉快照及相机偏移。实战和离线回放共用绘制命令。危险区由实战场景管理，离线回放只重现攻击动作、短时特效与防御反馈。

### 野怪攻击锁点与分层

场景快照中 `lockX` 和 `lockY` 是目标相对地面脚点的只读偏移。锁点变化会使快照缓存失效，击飞高度只改变显示坐标。WebGPU 按原脚点深度排序，在同一角色 ID 下以固定宽度序号保持分件顺序。分件和原图集互斥，覆盖层只画原战斗反馈。未加载分件时保留原怪物绘制路径。

画室沿用河谷访问对象，角色深度由 paintAtelierRoom 处理，实际预警与投射物沿用战斗绘制。eliteZone 给出精英蓄力位置和范围。

画室远处的“◆ 挑战”只引导首次挑战。展廊、深厅和终厅分别读取 `progress.puppet`、`progress.color` 和 `progress.cleared`。房间已通关时，读档清空临时敌人也不会恢复地标。进入试战点范围后由[交互提示](application.md)说明开战或再战，场景不重复绘字。

玩家姿态从会话当前衣裤取得 `clothing`，不从面板光标、背包副本或居民状态推断。旧档无穿戴信息时仍绘制原形象。

overworld 的可选 book 沿用 UI.PauseView 当前页，传给暂停画面。街区人物按已提交的 witnessed、warnedBy 显示示警或迎击，未确认目标不显示朝向敌人的长枪。场景没有历史写权限，依赖不变。

## [技能与衣裤共鸣](../../decisions/017.md)

overworld 复用 arcFx 的只读坐标。bolt、needle、return 按射线绘制，orbit、meteor、hive、crystal、dial 和 flame 按命中半径绘制。轨迹与衣裤光效共用 18 条上限，低细节减少采样，suppressImpacts 不绘制。没有新计时器或判定回调。

## 第一章演出

```mermaid
flowchart LR
  A[游戏会话] -->|存档帧号与输入| B[createArrival]
  B --> C[creditAt]
  D[演出工厂] -->|选镜帧号| C
  C --> E[streetStage / paintCredit]
  B -->|结束| F[会话进入公会]
```

工厂从 scenes 公开入口取得 creditFilm、采样和绘制函数。工厂预览不持有游戏存档。会话负责恢复进度，五日演出结束后由公会对话结算预支，渲染不发放奖励。

## 人形绘制

overworld/actor-layers.ts 负责构造原子分件与投影，复用 animation 的 createResidentPoses 与 sampleActorRig。章节动作保留原始关节求解并可合批。场景只传递不可变源区域、深度与局部姿态，GPU 资源归 [graphics](graphics.md)。

居民待机与行走各提交一条带 resident 的阴影。调用方可用 `animation.transition = { moving: false, stride: 0, weight: 0.37 }` 表达向待机过渡，权重限制为 0 到 1。只有层名、源和 UV 都一致才混合。默认快照沿用当前动作，不自动改动战斗时间或添加过渡。

## [生活模拟与智能 AI 工厂](../character-ai.md)

overworld/speech.ts 在世界、室内和地牢叠加层绘制在场发言。正式对白优先按 actorId 定位，兼容角色名称。对话期间暂隐重复提示，气泡跟随角色，按可见视口与相邻气泡调整位置。
室外与地宫装饰由场景按视口筛选，室内陈设随室内角色排序。仅从 assets 读取 DOT 图集和帧，缺图不改变通行、任务与交互。
