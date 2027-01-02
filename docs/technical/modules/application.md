# 游戏会话 · application

[模块索引](README.md) · [目标目录](../../../src/application/) · [架构契约](../architecture.md)

公开入口为 `src/application/index.ts`（目标协议）。允许直接依赖：platform、input、scenes、data、world、characters、combat、inventory、equipment、economy、crafting、loot、progression、quests、dialogue、story、saves、memory、compute、assets、animation、effects、graphics、audio、ui。

| 契约 | 约束 |
| --- | --- |
| 输入 | 玩家意图、时间增量、平台能力 |
| 输出 | 已提交的模拟步、场景切换结果 |
| 独占状态 | 本局实例、时钟、随机序列与提交顺序 |
| 副作用与清理 | 组装和逆序释放领域，提交后才通知和保存 |
| 验收场景 | 同一输入在不同帧率得到相同规则结果，取消预览不影响正式局 |

启动页根据素材任务与动作图集完成比例更新进度，资源就绪后进入世界初始化和 WebGPU 启动，首帧成功后才完成。竖屏序章由手机界面显示对白，城镇与地牢由画布显示。

[八向朝向](../../decisions/012.md) 由角色持有。会话用 `aimVec()` 提供当前瞄准，场景只读查询。移动、冲刺与挥击沿用现有命令，存档写入 dir。

## 内部目录

`clocks/`、`player-intents/`、`random-streams/`、`sessions/`、`settlements/`、`simulation-steps/`。仅供本领域内部组织实现。

## 已接入的入口与调用约定

- `createClock()` 已接入网页主循环。输入秒数，每步回调收到 dt 与 tick，失焦隐藏时暂停并清空累积。游戏内的三类玩法随机和特效随机改用 `createRandomStreams(seed)`，同一种子的历史抽样顺序会改变。
- `createSession<Intent>(seed, bytes, compute?: ProjectileCompute)` 是一局模拟的组装入口。enqueue 保存边沿意图，advance 提供仅本步有效的命令数组，回调中新命令推迟到下一步。各领域只注入所需能力，禁止传递整个 session。
- commit 先预检，失败按逆序回滚已尝试的写入。预检不得写入。snapshot 在模拟写入期间或提交区内拒绝采集。dispose 取消任务并重置本局 CPU 页。网页端交易已使用 commit。存档由会话采集，交给 saves 规范化并持久化。
- 网页用 `Input(runtime.enqueue)` 把键盘、虚拟按钮和摇杆方向边沿送入 player-intents。clocks 决定模拟步，simulation-steps 依序交给输入所有者，连续按住状态通过查询取得。失焦与隐藏取消本代输入，顿帧期间按键保留到下一次实际消费。
- 页面生命周期由 platform 统一绑定，切后台暂停输入、音频和模拟。设备丢失时暂停模拟和输入，保留当前局并自动重建一次 WebGPU 宿主，再次失败时等待用户重试。销毁宿主时断开弹道预测设备，旧代次回调不允许重新连接。

## 网页装配与重开

Game 装配玩家动作、经验结算、NPC 行动、拾取、菜单与场景命令。UI 持有菜单焦点，dialogue 持有对话游标，progression 持有等级、经验、技能和点数。菜单装配只连接各工厂，不持有第二份状态。新局切换角色代次并重设光标，旧的运动、生命、冷却命令失效。生产玩家视图为冻结的只读属性，开发预览通过显式选项启用旧的调试赋值入口。

平台设备由应用注入音频和存档。画质偏好由平台查询，低配置和全量特效共享行为和掉落规则。浏览器页面关闭会移除本局的本地预览对象，旧页面的清理不会删除新会话。

本地调试桥的 diagnostics() 按需读取当前模拟步、命中订阅数量、怪物与弹道同存峰值、是否存在在途预测（inFlight 为 0 或 1）、预测槽位用量 forecast（occupied 为在途批次数） 和碰撞网格快照。它不提供发布或改变订阅的命令。运行时不会导入 tools 或 tests。

### 时钟与切换

游戏会话独立持有 time 与 uiTime。暂停、帮助、背包、锻造、商店、锚点和选档冻结世界表现时间与复活效果，菜单时钟继续。恢复仅消费当前步。resetScene 取消排队的普攻、当前挥击和施法姿势，保留技能冷却。浏览器调试入口位于 application/preview，由宿主注册并在销毁时解除。会话通过注入端口使用存档下载和复活画布。

离屏 NPC 绘制与场景转换共同通过 `residentCell(actors, npc)` 读取实际格号。应用不持有角色包到格号的第二份映射，原有对话头像和任务身份保持独立。

`startBrowser({ actorRigs: [definition] })` 把已审核的实时骨骼清单传给本次资源租期。参数可省略，默认入口不加载工坊样例。游戏关闭时沿用资源租期清理。角色视图的 customClip 字段由 characters 维护，离屏校验直接读取本步视图，WebGPU 读取场景快照。两条路径共用 animation 的采样。

每帧最多推进五个 60 Hz 模拟步。仅丢弃超额的完整步，保留小数余量。会话的 `droppedSteps()` 只读查询和本地预览的诊断快照记录累计丢弃步数。暂停时清空待消费余量。主世界进入对话只推进居民手势，`resetScene` 取消全部旧手势。HUD 无法绘制或 WebGPU 提交失败时暂停游戏，重试成功后绑定新 WebGPU 画布并恢复当前局。保存时机及空槽判定遵循 [saves](saves.md)。

## 场景物体的接入

游戏会话与无渲染战斗执行器共享 `combat.createBattlePhysics`，每个场景只持有一个实例。`sceneQueries` 在重开、换区和读档时销毁旧实例，主世界按 `WORLD_PROPS` 重建，并传入 `world.tileKindAt`。投射物、飞行中的石头、掩体位置与速度、残余火焰和握持状态不入档。技能栏、技能等级与冷却保持原存档协议。

`movement` 复用交互键，连续按住才投掷，短按在松开时踢出。输入取消、切换场景或离开可用距离会取消这次按压。`battleControls` 负责前摇、资源和动作，`attackResolution` 按物理事实调用既有伤害、死亡和成长路径。仿真只替换输入和结果记录。

## 同步命令和稳定状态

地牢首领接战通过同一个会话命令：进入王座石室的既有范围判定，或当前活首领首次实际结算非致死伤害，都会委托角色所有者激活并同步遭遇及 HUD。远程开战不需要先走过门槛，重复命中不重放激活；拒绝旧实例、无效命中，致死攻击仍直接按既有胜利结算。

调用方用 `session.saveNow()` 请求保存。模拟步内由 `runtime.deferUntilStable(flush)` 合并同一个回调，步末按登记顺序采集完整快照，异常步取消待写项。销毁会清空余下回调。返回标题和退出地牢需要持久化结果，写入失败时保留原界面与场景。只有 saveSlots 调用槽位写入。随机序列由会话创建，支线进度从 quests 查询。

例如第二个任务也需要在击杀后保存时，它可以调用同一命令，无需引用存储实现。对话取消使用 `closeDialogue(false)`，正常完成只调用一次完成回调。声音失败不影响结果。

## 会话接入与生命周期

页面资源与本局资源分开持有。浏览器保留素材租期、Pixi 宿主与输入设备。`sessions/runs.ts` 在 startNewGame、debugNewGame、loadSlot、applySave 或 resetRun 时创建独立的 Game 与 createSession。候选内部使用本地初始化命令。成功后旧时钟停止追帧，撤销排队意图和延迟保存，销毁旧订阅、导航、地形、导入、音频、计算和 Arena。新局重新连接当前设备。重新绑定触控前取消旧按压。返回标题仅在保存成功后退出场景。

loadSlot 返回布尔值。空槽、容量不足或恢复中途失败只释放候选并设置原局 slotMsg，原局的时钟、队列和订阅保持有效。resetRun 预检失败返回 false。重入、旧命令或重复销毁不再触发替换。局号与场景代次共同标识渲染范围，实体编号可在新局复用。浏览器预览每次查询当前局，原先取出的命令在换局后失效。

例如 `const run = createSession(99173, 192 * 1024, openCandidates)` 可接入独立的候选实现。默认生产路径由应用调用 `run.forecast.connect(device)`，切图调用 `run.forecast.cancel()`，终止本局调用 `run.dispose()`。设备失效只切断计算和呈现连接。存档仍由 saves 管理。

用 `sessionPort(readKeys, writeKeys)` 在组装时投影能力。命令采用延迟读取，互相调用的工厂无需提前安装占位实现。示例为 `createControls(controlsPort(session))`。游戏切换前先解除旧事件和临时动作，再由对应的遭遇命令决定弹道去留。销毁时依次关闭领域实例、释放资源与登记表。

## 会话交接与命中反馈

ownRuns 在创建候选前检查槽位。恢复失败保留原局，成功后先撤销旧导入与写盘权限，再暂停调度并释放资源。旧命令不能依靠相同槽号或实体编号获得新权限。装备和交易共用 economy 账户的只读合并快照，掉落交给 loot。每局独立创建距离调度器、世界细节缓存及实体登记表。

应用发布只读 DamageEvent。怪物完成扣血、击退与死亡结算后通知。内部调用示例为 `const off = game.onDamage(showDamage)`，离开场景执行 `off()` 或 `game.offDamage(showDamage)`。音效、数字、斩击和粒子分别订阅，单个回调异常不会取消结算。换图清除旧监听并仅重建内置反馈，销毁清空全部监听。绘制端口只拥有查询，无法代发事件。

## 伤害与下一步

`strikeRules.ts` 供正式会话与仿真参战者共用。出手时以同一 `PracticeAction` 保存装备被动快照。`outgoingDamage` 读取该快照，`resolveMonsterHit` 根据目标当前防护和生命计算，角色所有者接受扣血后才调用 `recordContact`。`DamageEvent.dmg` 为减伤后的伤害值，`applied` 为生命实际减少量，`lethal` 标明本击致死。成长按动作首次有效命中记一次，延迟斩与武器事迹沿用各自的条件和冷却，击杀与掉落仍归受击方所属会话。仿真用相同回执记分，不写玩家存档。

武器限制在释放时再校验一次，前摇期间失去资格会中断，已扣魔力和冷却保持。星辉法杖只有成功生成三颗弹道才启动被动冷却。旧场景清掉延迟命中和动作快照，目标已经离场时取消追击。

`const off = game.onDamage(view)` 在扣血、死亡和奖励提交后读取冻结回执。同一监听器重复登记去重。退订仅针对当次登记，分发中重订从下一事件生效。命中或伤害回调内的后续攻击通过 `runtime.enqueueNextStep(command)` 入队，`damageMonster` 此时返回 `queued`，拒绝时返回 null。下一步模拟结束、稳定保存之前按队列执行，复核场景与目标登记身份。换图清订阅、取消批量决策和预测，销毁丢弃队列并释放 Worker。游戏规则从 characters 入口取得决策，从 scenes 入口取得每局独立的快照读取器。未新增领域依赖。

## 会话命令回执和查询

`game.tryActiveSkill('fire', 0)` 直接返回公开类型 `SkillResult`。只有 `accepted` 表示已预留所需弹位、扣除魔力并启动前摇。其余分别是 `inactive`、`invalid`、`locked`、`busy`、`cooldown`、`mana`、`capacity`、`notifying`。拒绝可产生原因提示，不排队补放。调用方无需监听粒子或轮询施法状态推断结果。

角色和弹道在登记时取得局内编号。快照、锁定和预测只查编号。掉落相位使用独立的 dropPhase 随机流，装饰粒子开关不推进该流。命中回调中明确请求追加的独立伤害返回 `queued`，下一步校验场景和登记身份。同步伤害返回实际数值或 null。投射物结算遇到通知重入直接拒绝。

装配时把 data 的元素预设查询注入 graphics，通过 combat 的施法结束订阅释放 effects 的蓄力实例。切场先停止本场景音效，清空空间索引和旧订阅，再接受新事件。销毁时执行退订和资源释放。依赖方向不变。

触屏设备在首次测量前设置触屏样式。横屏触控的世界与 HUD 两层画布铺满可用视口。480×270 面板在对称安全区内等比居中，地图补足两侧或上下的视野。桌面保留像素整数缩放，竖屏保留独立镜头。浏览器用 `mountTouchControls(handlers, CONTROL_ICONS)` 注入 data 的图标映射，仅在游玩时调用 `update(game.touchHudState())`。快照包含 `attackLocked`、`potions` 和三个技能槽，销毁时调用 `destroy()`。

会话内 createPages 独占画册，按当前位置选择最近且满足原可用条件的画册交互，支付成功才改写。npcActivity 将同一像素距离用于比较最近普通交互和画册交互，等距保留普通交互；不改变各对象原有距离阈值、时段、采集和画法前置条件，实际按键与提示使用同一选择。距离不是视线或寻路可达性判定。resetScene 清理战斗历史，午夜清草稿。首次镇外击杀前且阶段仍为 WAKE..CLEAR 时，唯一教学断桥的 wet_bridge 保留；保护条件由现有阶段和 firstKill 只读事实计算，旧新手档已褪色的断桥可一次恢复免费草稿（不奖励墨），其它草稿、原支付、定稿和日常关系清理规则不变。真实午夜与墨锚主动等候使用同一个保护条件。场景只通过 drawn 查询。

## 基础系统 v1.15.0

sessions 接收面板意图并调用成长和装备命令。确认才持久化，预览不入档。sight.ts 使用当前场景的碰撞查询判断锁定和近战遮挡。长按仅在游玩中且收招结束后再次起手。

场景替换后重新读取 `game.onFireHit` 和 `game.onDamage`。保留的方法、旧 off 与退订函数没有新场景权限。跟踪信息以当前弹道为键，校验同一目标登记代次。销毁会话先阻止命令、延迟保存和调度提交，再依次清理区域、预测与 Arena。清理失败继续执行余项，最终通过 AggregateError 一次报告，重复销毁无副作用。

### 场景命令和展示端

`const hit = game.damageMonster` 只在取得它的局和场景有效。切场后重新取命令，旧 hit 返回 null，旧施法和击杀无副作用。当前命令检查登记和当前成员，排队动作提交前再次检查场景、成员和登记身份。撤销角色动作不会移除仍留在大世界的实体。预览入口按相同代次限制保留的函数。

生成弹道先预检全批再复制规则字段，错误配置抛出 TypeError，容量不足或工厂内切场返回 null。展示端只能读冻结的成员集合和发现记录，提取 HUD 时隔离探索行。首次踏足先登记并请求保存，再分别投递提示与音效，展示故障记入控制台且不重试结算。

导入只把规范化后的存档写入目标槽，不探测地图。读档通过 world 公开入口修正阻挡位置，再按实际落点补亮邻域。缺行按空行处理，保留已有探索位。

换图前持有的 `const exit = game.exitDungeon` 和旧弹道对象都在切场时失效。重新进入同一地牢后，使用 `game.exitDungeon(false)`。旧 exit、返回标题、重置和步末排队操作无副作用，旧 saveNow 返回 false。弹道由场景独占，切场后旧查询为空，旧写入不影响新批次。预览不能替换 flight。序章命令由应用调用，展示端仅能绘制。

销毁首先撤销存档写入、订阅和调度权限。外部取消或释放抛错仍继续清理其余资源，直接 dispose 在最后抛出 AggregateError，重复调用无操作。换局准备失败保留原局。切换成功后，旧局清理错误记入控制台，新局继续激活。依赖方向不变。

## 固定步和首次绘制

`clocks/clock.ts` 的 `step = 1 / rate` 取自 data 公开的 `SIMULATION_HZ`。时钟仍独占累积、暂停和追帧状态。战斗预览按相同频率预测，不读取运行时钟或帧间隔。

`createClock().advance(seconds, (dt, tick, last) => …)` 的 last 指本次最多五步中的末步。每步仍以 60 Hz 消费输入及到期任务。会话向战斗预测传入末步查询，避免同一同步循环中提交必然来不及回读的任务。浏览器在仍有预测在途时让出一次任务队列，使用原 rAF 时间戳，不等待设备。换局、换场、恢复或关闭后丢弃旧帧。预览查询 `forecastStatistics()` 只读本局统计，见战斗协议。

新局与读档准备期间不接管显示。发布及当前实例切场时调用 `host.enterScene(worldSceneId(game.activeSceneId(), game.sceneGeneration(), runNumber))`，故允许同一任务内立即施法。读档失败不变更来源。重开从独立的 tick 0 开始，掉落浮动使用 dropPhase，不消耗战斗或掉落抽样。依赖方向不变。

### 每次进场的施法

`resetScene()` 先让旧场景代次失效，注销蓄力特效并销毁旧施法和飞行列表。新场景独立订阅自己的结束通知。离开整局时只释放。保留的 `updateCombat(dt)` 不能推进下一场。技能前摇完成和执行技能后都核对场景代次，过期时直接结束本步的战斗更新，既不发射也不追加后摇。失败的读档保留原局并继续当前动作。

实体适配器以 `shots.validateIncoming(flight)` 返回的固定成员列表检查容量、同步和登记编号。生成多发弹道时先复制并核验整批初值，追踪目标仍由本局持有。继续仅依赖 combat 和 memory 的公开能力。

`createExploration` 的钓鱼交互从原地点对话或冷却已结束的已开启钓点进入独立 `fishing` 模式，冻结世界。Cast 仅在当前模式内读取和推进，不随存档保存；离开/失败均无奖励，重试替换旧 cast。成功后先销毁当前 cast 并回到 play，复核该点旧冷却，按原首次/重复规则一次提交库存增量、写入同一 POI opened 和下次可用绝对时间，再保存；通用对话完成命令不能跳过钓鱼。读档始终恢复探索而非临时 cast。各钓点原 v6 状态结构不变、冷却独立。

`createExploration` 同时拥有后日谈旅人抉择的临时提示和交互状态。对话接入只在 stage 10+ 且后日谈标志存在时打开 `traveler_choice`；首次原金币先按 POI 规则提交，旧已开启档仅打开选择。离开不消费资源也不结算抉择，给药通过库存 spend，指路无支出。结算后更新所属 POI outcome 并保存；受助旅人回满由 vitals 所有者执行，只有实际不足时才标为 rested，重复对话不能再次回满。与 main 的画册返城联动：森林后日谈首次金币及暂缓/给药等待不产生返城标记；选择指路或实际一次回礼完成后，通过同一 pages 所有者记录返城，原地点变路标；北山道和非后日谈访客保持 main 原有返城语义。先提交资源、结果和返城标记再请求同一存档。

断碑·林道 / 藤蔓宝箱·林间在原 `handlePoi` 内通过 data 的只读 `forestTrailClue`，根据另一 POI 的 opened 收据提供顺序无关的线索及合读文本；没有新的可写故事进度，原第一次奖励仍由原 `resolvePoi` 提交。取消对话不结算，旧档已开启者只读线索，阅读不揭开远处未发现的探索点。

墨锚面板通过 `anchorView()` 展示加固收益、补给和传送。持有成品时，在池岸落墨或打开已占领的池岸墨锚会调用 `quests.advanceSide('placePond')`。仅首次成功时发放对应装备与材料并保存。


## 单一活动区域（第二页 P2）

`sessions/activeArea` 是每局唯一 world/dungeon/faded-valley 选择；旧 inDungeon/dungeon 与 valley 均为只读派生。区域 owner 持有当前场景的数据引用，不直接写玩家坐标。sceneQueries、battleControls、camera、presentation 选用同一活动区域。valleyTravel 执行确认→准备目标和快照→通过 saveSlots 持久化成功→resetScene→提交移动/切换；退出同样事务化。进入/退出成功清除短期撤销及命中/延迟动作历史，失败和取消不重置。第二页使用局部 movement/skill/projectile 时钟，保持第一页 calendar/occupation/fog/residents 不推进。普通返回标题保存 region 后释放活动区域，读取再重建。

P3-A：`valleyStory` 通过区域局部交互点接受残稿、摆渡人和已选分支交互。弹窗只产生意图；选择和灯下休息在稳定 tick 时由 saveSlots 持久化完整候选快照，成功后提交 quest/vitals owner。失败保留确认框或原生命/魔力，不写其他领域。完成结果和选项从只读 quest 快照生成，无第二个故事会话和完成状态。

P3-B 同区域地形 revision：valleyStory.repairValleyBridge 在稳定 tick 先准备真实修复 surface，验证玩家落点与整段横跨，再通过 saveSlots 写入包含永久 mark 的未来完整快照。Pages.restoreValleyBridge 和 ActiveArea.restoreValleyBridge(expectedVisit,data) 同步提交；expected identity、地图 ID/尺寸、旧 draft/新 restored 守卫，保持 returnPos、monsters、场景 generation 和短期历史。无额外布尔状态、没有新的跨区生命周期。

P3-C：valleyEncounter 注册至同一 entities pool、activeArea 独占当前 visit 守卫，spawn 只能在安全北岸候选、容量不足不堆实体；现有 monsterTurn/worldTurn 与本地碰撞，北岸 home 半径100的感知限制保证南路撤退无持续追击；低压已有eliteWindup。injuryAndLoot 的 valley 分支交给 encounter 结算永久 defeat 和 Pages 一次性事实、固定库存奖励，禁跨第一页任务/收益/XP变更。进入/退出/读取/死亡释放域一致；saveNow 在稳定 tick 将 mark 与实际奖励写成完整快照。

河谷试战通过 challengeKnight 校验玩家选择、断剑距离、名册容量与既有挑战。activeArea 按基础种类和首领身份区分守卫与骑士。离开范围或击败后只释放本次登记，重进和读档不恢复试战。

### 河谷与场景生命周期

进入、返回、修桥、渡口选择和灯下休息沿用当前场景的命令绑定。调用 `game.enterValley()` 返回成功后重新读取本次访问的命令。模拟步内接受的操作在存档稳定时再次确认场景，离开或销毁后保留的旧调用返回 false。换桥只替换地形并释放旧缓存，保留当前访问的守卫和战斗订阅。离开、换局或销毁释放当前区域的地形。

行囊通过 gear.preview(option) 和 swordDamage(def) 投影每个武器候选。点选只改变菜单焦点与 weaponChoice，确认事件才调用 cycleWeapon、transact 或成长命令。卸下与购买分开命中，避免连续点击购买后立即卸下。

普通攻击命中时传入角色剩余屏障时间，使用 combat 返回的范围和画法驱动命中与弧光。示例见 tests/e2e/brush-combat.mjs，前后夹击场景分别使用键盘与手机横屏触控。

主世界仅在灰狼落到锁定点且角色仍在圈内时走一次 damagePlayer。灰狼观察记录由画册维护，奖励沿用现有拾取、经验和墨命令。

### 第一章镇外阻挡旧档

`applySave` 先保留可站立的原像素坐标。晨星镇、月光渡湖和河谷沿用各自规则。其余镇外陆地受阻时，`nearbySaveLanding` 只读当前世界，从旧格沿四邻受阻陆地搜索最多八格（每轴），不穿过水、虚空或已开放的地块。候选必须通过半径 6 碰撞检查，且由现有导航确认能走回出生广场。按原像素到候选格心的距离择近，同距按遍历顺序。失败时保留重置后的出生点。只通过 motion.relocate 恢复位置，不改存档格式，不在查找时写槽。

实体小屋应保留可通行的外缘并接回主路。不要覆盖月光渡湖通道或固定上岸点。新建筑若连成大块或切断主路，需要用实际足迹重测，局部搜索不保证能救出所有历史位置。

### 装备随机序列

浏览器新会话单独提供打造种子。离线可用 `createRandomStreams(seed, forgeSeed)` 复现，省略第二参数沿用测试种子。打造、再铸、随机淬炼与重铸使用 forge 流。猎装掉落走 hunt 流，预览不推进随机流。`saveSlots` 同时读取装备实例和 `rng.gearRolls()` 快照。读档在容量与目的地检查通过、新局重置完成后调用 `rng.restoreGearRolls(data.gearRolls, data.playTime)`。仅恢复这两条序列的位置，怪物行为、战斗、普通掉落与特效互不推进。

### 衣裤与传奇

野外首领击败后调用 gear.collectKit，制造随机流独立于长枪掉落。inventoryMenu 在稳定帧检查目标、主线预留和资源后执行装备交易，写档失败还原装备和材料，已取的随机数不回退。playerActions、playerCreation 和 injuryAndLoot 分别读取普攻与火球、回蓝和减伤。

### 河谷狩猎

河谷每次访问按距离登记六种怪物，每种一次。狩猎首奖以图鉴标志去重，与残线守卫、主线独立。

### 横屏战斗界面

mapVisible 由游戏会话持有，默认开启，M 或菜单切换。世界和河谷共用，不写入角色存档。

### 醉月鹿首层

`innTravel` 在稳定步校验当前访问、真实 `tavern_door` 的距离与可通行性，先写入目标快照，成功才切换 `activeArea`、清场并移动。进出失败留在原场景。室内保留移动、行囊、暂停和交互，冻结室外时钟及 NPC 模拟；`interactInn` 只从原居民中定位罗莎或老皮，复用 `openNpcDialogue`。回标题先保存室内位置再释放访问。无第二层、独立任务或新奖励。

复验命令为 `node tests/e2e/moon-deer-visit.mjs 568`（普通新档）与 `node tests/e2e/moon-deer-visit.mjs 844 /path/to/old-slot.json`（旧档）。第三参数可指定正式构建的本机预览 URL，默认端口 5184。旧档使用晨星镇第一槽导出文件。三种宽度为 568、844、960，触屏操作的逐步截图、位置轨迹及录屏写在 `.verify/inn/`。

### 晨星冒险者公会

扩展既有 `innTravel`、`activeArea` 和室内更新流程支持绑定门ID的不同房间；同一会话同一访问，未创建第二套状态。原公会南门进入，室内米拉和告示板复用真实原居民/物件、原登记奖励和任务状态，室外原互动仍兼容。稳定步保存成功才进出，失败留原地，出门回到对应门外的精确脚点。对话、存读档、UI和时钟沿用酒馆流程。

晨星铁匠铺沿用同一 `innTravel`：由真实门入内，格伦仍调用原 `openNpcDialogue`、室内熔炉按原 `handleObject(anvil)` 进入原锻造界面。未登记、金币不足、已持有武器时行为保持原规则；室外原格伦和熔炉继续可用。重复对话/重载不会另发或重复购买；入门、出门、暂停储存和失败回退均只依赖已有单一会话。第三间房间未引入另一套商店或经济状态。

星辉魔法塔沿用单一室内访问和稳定步持久化。原塔门进入、室内教学目标 `luna` 从原居民读取，执行原 `openNpcDialogue`；未登记不能学，登记后免费解锁既有火球，重复或读档不再产生额外奖励。室外露娜仍可交互，没有第二套技能/状态。

## 药园居民

sessions 在每次可操作的 play 步推进 garden.advance(dt)，跨区沿用同一实例。只有大世界移动并观察草株，采集成功才通知 picked。交谈优先执行原任务计划，普通对白结束后复用 traveler_choice 面板。答复后保存，重开与读档清空临时意图并恢复对应槽的约定与草株剩余秒数。好感仍归 pages.greet 每日结算。依赖已有 characters、saves、ui、data 和 world 入口。

### [战斗表现](../combat-presentation.md)

每局 `sessions/entities` 独占 `departures`。仅首次击败成功后捕获一次，每个未冻结的游玩步推进一次。所有读取共享该步时钟，`sceneSnapshot()` 提供 `motionTime`、可选 `exits` 与原有 `paperExit`。切区、重开和销毁清空实例，不写存档。玩家施法在推进前及结束回调后复核存活与场景，死亡等待期不能释放旧技能。

地牢按实际亲卫入队数量提交阶段动作，发射容量不足时不结束弹幕前摇。画室入口通过 `studioChallenge(room)` 校验距离，在挑战成功时取当前武器的模仿姿势。展廊从本次访问的怪物列表判定是否还能生成纸影，仅在真身完整收招后尝试登记。纸影被击破不能解锁门，真身死亡或退出访问时结束本场。动作时钟和临时战斗对象均不写档。

画室的场景标记、交互提示和开战命令共用 `studioChallenge(key)` 的位置。击败首领后，任务栏提示出口或结局画布。同次访问的敌人记录仍占用试战位置。换厅回来或续档时，已通关房间不再显示远处的挑战标记。玩家距原试战点小于 24 像素且可开战时，交互提示显示“触碰画布 · 再战”。只有主动交互才开战。北侧画布只回看已记录的结局，复战也不能改写结局。见[画室回归](../../../tests/integration/atelier-travel.test.mjs)。

会话确认普攻命中后记录本击快照并触发一次镜头反馈。原 `onDamage` 通知附带冻结的 `surface`，离场统一退订。声音或画面失败不改变伤害结算。


离线入口 `createFighter(build, host)` 使用独立角色资源，和冒险会话共用武器、技能、移动、受击命令。场地提供碰撞、合法目标、弹道空间和反馈接收函数。每步 `step(dt, intent)` 只提交操作，`receive` 结算来袭，`read()` 返回冻结快照。离场在 finally 调用 `dispose()`，关闭后不再受理操作。接触与受击表现由 `contactFeedback`、`hurtFeedback` 生成，使用方式见[战斗仿真](../battle-simulation.md)。

## 独立跳跃与空中普攻

实机与离线角色共用起跳和空中普攻的动作阶段。离线 createFighter 分别接收 jump 和 jump_attack，位移经 motion.displace 提交，碰撞适配器仅修改临时坐标。

`hammerContact(from, target)` 在哥布林王非弹道伤害生效后按双方位置计算火花与震动参数。地牢调用现有表现命令，仿真写入回放事件。该查询不判定伤害。

crossStudio 在稳定步检查实际门口和解锁页，预备目标画布及安全位置，成功后替换河谷子场景。失败保留原访问，释放临时画布。断剑首胜和终战胜利分别记录，结局需读完后再次互动确认。

画笔调整和配装切换经过面板稳定性、战斗状态与解锁校验。收起武器后不能覆盖原方案。确认穿戴时，`skillUnlocked` 按已拥有的目标武器、当前等级与学习记录检查整套技能。未解锁会提示具体技能名，不落盘。保存失败还原装备、生命上限与技能。离线战士通过 gear.tone 传入同一种画法，使用共用的施放命令。

动作结果先提交到实体，成功后记一次有效操作，最后结经验。只读 player.growth 与菜单、技能、受伤结算共享同一快照。离场清理不提交未完成击杀。独立战士接收可选 practice，不依赖游戏存档。

`buildInventory()` 将穿戴快照和 `kitSwap` 的候选快照传给同一组战斗查询。`swordDamage(weapon, kit)` 与 `fireballDamage(kit)` 允许提供只读预览，缺省取当前装备。`equipmentSpeed` 合并原靴子与裤子，步法另加一次。装备变化只在确认提交时调整生命上限。

### 竞技场固定步接口

`createAdventureTrial(text, seed, assets, ctx)` 创建独立 Game、输入、时钟和内存槽。调用方用 `trial.advance({axis:[1,0],down:['j']})` 推进一步，`trial.read()` 取初态，结束必须 `trial.dispose()`。输入只经正式队列。快照与会话隔离，无可写角色、事件源或存档引用。本机预览的 `trial` 绑定当前游戏，随会话替换重新获取。独立对战的 `createFighter` 可使用存档生命、法力、朝向、习得条件及冷却。命令由原战斗所有者决定是否成功。详见[战斗仿真](../battle-simulation.md)。

### 交互选择与提交时点

主世界的 `nearbyInteractions()` 返回按距离排序的只读候选，包含普通目标与画册公开的最近可用入口。用 `selectInteraction(offer)` 提交同一对象，返回值表示本次交互是否已交给原处理器，实际结果以原处理器为准。选择只消费一次，跨场景、已离开、目标替换、条件变化或复制的候选失效。快捷交互沿用同一筛选方式，等距时普通目标优先。

商店、购装、锻造、据点维修通过会话内的 `submitTrade` 到达可保存的固定步末尾。同一步只接收一个待执行请求，关闭页面或离开场景即取消。执行时重新报价并经原结算器提交，断写恢复原资源、装备与装备随机序列。场景释放后旧命令不能操作新场景。


### 本地剧情验收

`startBrowser({ trial: { text, cue } })` 仅在本地预览开启时接收验收起点。`createAdventureTrial(text, seed, assets, ctx, cue)` 接收同一存档和可选演出定位。两者经 `restoreTrial` 执行存档校验、内存槽位创建和正式读档。演出中间点仅影响当前场景，不扩展正式存档协议。试验观察接口返回当前检查点、场景时间、说话人及字幕。浏览器通过页面卸载结束，Node 调用方在 finally 中释放试验。验收目录、预置条件和输入序列归 tools/workbench。Studio 的 /review 通过已有 screenHost 加载游戏，切换起点时销毁旧试玩实例，运行时不依赖工具。

`sessions/residentSense.ts` 在主世界首次更新及后续约每 0.15 模拟秒投影一次玩家、居民、归属点和存活登记怪物。所有居民读同一帧后再执行。场景代际变化清除短期记忆，居民替换后旧引用不能写回。职业参数由 data 的 townDisposition 提供，与美术换装分离。仿真和实机共用 npcActivity 调用链。

### 居民仿真

```ts
const commute = createResidentSystem(space, tick => tick < 400 ? 12 : 22, 0.25)
const sim = createEntitySimulation(space.frame, [commute])
const before = sim.read()
const offer = planCompanionGift(before, giverId, companionId, copyId, profile)
if (offer) sim.step(before, offer.edits)
```

角色短时记忆、避让和警戒经 sessions/residentDecisions 同时供实机与离线仿真调用。仿真使用固定步长与输入时刻。居民通过 home 和 work 引用实例，导航至门前。模拟器将目击位置、剩余时间、转述来源和当前行动写入独立帧，可中断恢复。实机剧情、药园和存档沿用原登记表与日程。

赠送只在独立仿真校验。必须用产生计划时的帧提交，锁定、被引用、拒收、满包和战斗中不生成计划。所有权与技能槽同一步提交，旧档和正式背包没有新增入口。配装结果经竞技场原有武器和技能校验再出招。

居民采样把朝向和短期注意状态交给同一个决策函数。独立仿真记录 faceX、faceY、glance、away、observed 和 escaping，快照恢复后沿用个人观察进度。正式冒险使用本局短期内存，读档不继承临时警报。

### 山麓街与历史书

`createResidentSystem(space, hourAt, .1)` 以同一实体帧计算工作目标、警戒、面向和移动。工作地点失效或不可达时尝试回家，下次重新查询。街区内每 0.1 秒推进，收到目击报告后须亲眼确认才攻击。玩家在同街、80 像素视线内交互可驱赶，门优先。目标已消失或被遮挡时拒绝，失败不记功。

会话内 `chronicle.enter()` 恢复街区并以 `const off = district.on(record)` 订阅提交后的 StreetFact。离街由区域所有者调用 dispose，封存快照并执行 off。存读档只交换 StreetSave，读档不重发。午夜沿用 firstPageFinalized，定稿前重置街区并保留记载，定稿后保留结果。暂停时只向场景提供冻结的当前页。依赖与公开入口不变。

## [技能与衣裤共鸣](../../decisions/017.md)

格伦熔炉沿用 submitTrade，在稳定帧重新查询 planWeave、提交库存与 workOnKit，保存失败撤回物品、装备和随机游标。前摇完成时按当前穿戴计算一次 resonanceStrike，同次伤害共用一次练习记录，卸装和切配装无需清掉额外状态。技能按 ID 保存冷却。死亡、换场和读档沿用施法实例销毁。

## [生活模拟与智能 AI 工厂](../character-ai.md)

会话创建 life 和 speech，按场景代次推进。residentLife 将生活回执映射为发言，npcActivity 让避险先于闲聊。室内按布局绑定在场角色。切场清空发言，重置游戏清理个人状态，销毁时释放监听。
