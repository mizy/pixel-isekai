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

## 内部目录

`clocks/`、`player-intents/`、`random-streams/`、`sessions/`、`settlements/`、`simulation-steps/`。仅供本领域内部组织实现。

## 已接入的入口与调用约定

- `createClock()` 已接入网页主循环。输入秒数，每步回调收到 dt 与 tick，失焦隐藏时暂停并清空累积。游戏内的三类玩法随机和特效随机改用 `createRandomStreams(seed)`，同一种子的历史抽样顺序会改变。
- `createSession<Intent>(seed, bytes)` 是一局模拟的组装入口。enqueue 保存边沿意图，advance 提供仅本步有效的命令数组，回调中新命令推迟到下一步。各领域只注入所需能力，禁止传递整个 session。
- commit 先预检，失败按逆序回滚已尝试的写入。预检不得写入。snapshot 在模拟写入期间或提交区内拒绝采集。dispose 取消任务并重置本局 CPU 页。网页端交易已使用 commit。存档由会话采集，交给 saves 规范化并持久化。
- 网页用 `Input(runtime.enqueue)` 把键盘、虚拟按钮和摇杆方向边沿送入 player-intents。clocks 决定模拟步，simulation-steps 依序交给输入所有者，连续按住状态通过查询取得。失焦与隐藏取消本代输入，顿帧期间按键保留到下一次实际消费。
- 页面生命周期由 platform 统一绑定，切后台暂停输入、音频和模拟。设备丢失时暂停模拟和输入，保留当前局并自动重建一次 WebGPU 宿主，再次失败时等待用户重试。销毁宿主时断开弹道预测设备，旧代次回调不允许重新连接。

## 网页装配与重开

Game 装配玩家动作、经验结算、NPC 行动、拾取、菜单与场景命令。UI 持有菜单焦点，dialogue 持有对话游标，progression 持有等级、经验、技能和点数。菜单装配只连接各工厂，不持有第二份状态。新局切换角色代次并重设光标，旧的运动、生命、冷却命令失效。生产玩家视图为冻结的只读属性，开发预览通过显式选项启用旧的调试赋值入口。

平台设备由应用注入音频和存档。画质偏好由平台查询，低配置和全量特效共享行为和掉落规则。浏览器页面关闭会移除本局的本地预览对象，旧页面的清理不会删除新会话。

本地调试桥的 diagnostics() 按需读取当前模拟步、命中订阅数量、怪物与弹道同存峰值、在途预测数和碰撞网格快照。它不提供发布或改变订阅的命令。运行时不会导入 tools 或 tests。

### 时钟与切换

游戏会话独立持有 time 与 uiTime。暂停、帮助、背包、锻造、商店、锚点和选档冻结世界表现时间与复活效果，菜单时钟继续。恢复仅消费当前步。resetScene 取消排队的普攻、当前挥击和施法姿势，保留技能冷却。浏览器调试入口位于 application/preview，由宿主注册并在销毁时解除。会话通过注入端口使用存档下载和复活画布。

离屏 NPC 绘制与场景转换共同通过 `residentCell(actors, npc)` 读取实际格号。应用不持有角色包到格号的第二份映射，原有对话头像和任务身份保持独立。

`startBrowser({ actorRigs: [definition] })` 把已审核的实时骨骼清单传给本次资源租期。参数可省略，默认入口不加载工坊样例。游戏关闭时沿用资源租期清理。角色视图的 customClip 字段由 characters 维护，离屏校验直接读取本步视图，WebGPU 读取场景快照。两条路径共用 animation 的采样。

每帧最多推进五个 60 Hz 模拟步。仅丢弃超额的完整步，保留小数余量。会话的 `droppedSteps()` 只读查询和本地预览的诊断快照记录累计丢弃步数。暂停时清空待消费余量。主世界进入对话只推进居民手势，`resetScene` 取消全部旧手势。HUD 无法绘制或 WebGPU 提交失败时暂停游戏，重试成功后绑定新 WebGPU 画布并恢复当前局。保存时机及空槽判定遵循 [saves](saves.md)。

## 同步命令和稳定状态

地牢首领接战通过同一个会话命令：进入王座石室的既有范围判定，或当前活首领首次实际结算非致死伤害，都会委托角色所有者激活并同步遭遇及 HUD。远程开战不需要先走过门槛，重复命中不重放激活；拒绝旧实例、无效命中，致死攻击仍直接按既有胜利结算。

调用方用 `session.saveNow()` 请求保存。模拟步内由 `runtime.deferUntilStable(flush)` 合并同一个回调，步末按登记顺序采集完整快照，异常步取消待写项。销毁会清空余下回调。返回标题和退出地牢需要持久化结果，写入失败时保留原界面与场景。只有 saveSlots 调用槽位写入。随机序列由会话创建，支线进度从 quests 查询。

例如第二个任务也需要在击杀后保存时，它可以调用同一命令，无需引用存储实现。对话取消使用 `closeDialogue(false)`，正常完成只调用一次完成回调。声音失败不影响结果。

## 会话接入与生命周期

用 `sessionPort(readKeys, writeKeys)` 在组装时投影能力。命令采用延迟读取，互相调用的工厂无需提前安装占位实现。示例为 `createControls(controlsPort(session))`。游戏切换前先解除旧事件和临时动作，再由对应的遭遇命令决定弹道去留。销毁时依次关闭领域实例、释放资源与登记表。

触屏设备在首次测量前设置触屏样式。横屏从视口扣除安全区和边距，按 480×270 等比居中。浏览器用 `mountTouchControls(handlers, CONTROL_ICONS)` 注入 data 的图标映射，仅在游玩时调用 `update(game.touchHudState())`。快照包含 `attackLocked`、`potions` 和三个技能槽，销毁时调用 `destroy()`。

会话内 createPages 独占画册，按当前位置选择最近且满足原可用条件的画册交互，支付成功才改写。npcActivity 将同一像素距离用于比较最近普通交互和画册交互，等距保留普通交互；不改变各对象原有距离阈值、时段、采集和画法前置条件，实际按键与提示使用同一选择。距离不是视线或寻路可达性判定。resetScene 清理战斗历史，午夜清草稿。首次镇外击杀前且阶段仍为 WAKE..CLEAR 时，唯一教学断桥的 wet_bridge 保留；保护条件由现有阶段和 firstKill 只读事实计算，旧新手档已褪色的断桥可一次恢复免费草稿（不奖励墨），其它草稿、原支付、定稿和日常关系清理规则不变。真实午夜与墨锚主动等候使用同一个保护条件。场景只通过 drawn 查询。

## 基础系统 v1.15.0

sessions 接收面板意图并调用成长和装备命令。确认才持久化，预览不入档。sight.ts 使用当前场景的碰撞查询判断锁定和近战遮挡。长按仅在游玩中且收招结束后再次起手。
`createExploration` 的钓鱼交互从原地点对话或冷却已结束的已开启钓点进入独立 `fishing` 模式，冻结世界与夜潮。Cast 仅在当前模式内读取和推进，不随存档保存；离开/失败均无奖励，重试替换旧 cast。成功后先销毁当前 cast 并回到 play，复核该点旧冷却，按原首次/重复规则一次提交库存增量、写入同一 POI opened 和下次可用绝对时间，再保存；通用对话完成命令不能跳过钓鱼。读档始终恢复探索而非临时 cast。各钓点原 v6 状态结构不变、冷却独立。

`createExploration` 同时拥有后日谈旅人抉择的临时提示和交互状态。对话接入只在 stage 10+ 且后日谈标志存在时打开 `traveler_choice`；首次原金币先按 POI 规则提交，旧已开启档仅打开选择。离开不消费资源也不结算抉择，给药通过库存 spend，指路无支出。结算后更新所属 POI outcome 并保存；受助旅人回满由 vitals 所有者执行，只有实际不足时才标为 rested，重复对话不能再次回满。与 main 的画册返城联动：森林后日谈首次金币及暂缓/给药等待不产生返城标记；选择指路或实际一次回礼完成后，通过同一 pages 所有者记录返城，原地点变路标；北山道和非后日谈访客保持 main 原有返城语义。先提交资源、结果和返城标记再请求同一存档。

夜潮失败结算通过 world 的 `tideExpiryImpact` 判断是否需要生成据点守卫以及是否追加一次稳定扣减；`playerPanels` 只读当前受袭锚的稳定度与夜潮 damaged，使用同一查询投影超时影响。若此前已扣，结算文案明确不再扣；若本次未扣，则正常扣1。守夜胜利、失败/失守计数、延迟结算及存档时机不变。

断碑·林道 / 藤蔓宝箱·林间在原 `handlePoi` 内通过 data 的只读 `forestTrailClue`，根据另一 POI 的 opened 收据提供顺序无关的线索及合读文本；没有新的可写故事进度，原第一次奖励仍由原 `resolvePoi` 提交。取消对话不结算，旧档已开启者只读线索，阅读不揭开远处未发现的探索点。

墨锚维护面板在 application 的 `anchorView` 读取实际库存、economy 修补报价 next.stability（现有所有者结算）、data 的加固上限/未来波次/产出常量；当升级或修补完成时重新投影，不预扣资源。传送目标保留原数字键及地点对象，只补可选 `strongholdId` 供读取目标稳定度、夜潮秒数及 world `tideExpiryImpact` 的结算风险，仍只有已占墨锚/晨星镇免费传送，不改传送结算或进行中的波次。


## 单一活动区域（第二页 P2）

`sessions/activeArea` 是每局唯一 world/dungeon/faded-valley 选择；旧 inDungeon/dungeon 与 valley 均为只读派生。区域 owner 持有当前场景的数据引用，不直接写玩家坐标。sceneQueries、battleControls、camera、presentation 选用同一活动区域。valleyTravel 执行确认→准备目标和快照→通过 saveSlots 持久化成功→resetScene→提交移动/切换；退出同样事务化。进入/退出成功清除短期撤销及命中/延迟动作历史，失败和取消不重置。第二页使用局部 movement/skill/projectile 时钟，保持第一页 calendar/tide/occupation/fog/residents 不推进。普通返回标题保存 region 后释放活动区域，读取再重建。

P3-A：`valleyStory` 通过区域局部交互点接受残稿、摆渡人和已选分支交互。弹窗只产生意图；选择和灯下休息在稳定 tick 时由 saveSlots 持久化完整候选快照，成功后提交 quest/vitals owner。失败保留确认框或原生命/魔力，不写其他领域。完成结果和选项从只读 quest 快照生成，无第二个故事会话和完成状态。

P3-B 同区域地形 revision：valleyStory.repairValleyBridge 在稳定 tick 先准备真实修复 surface，验证玩家落点与整段横跨，再通过 saveSlots 写入包含永久 mark 的未来完整快照。Pages.restoreValleyBridge 和 ActiveArea.restoreValleyBridge(expectedVisit,data) 同步提交；expected identity、地图 ID/尺寸、旧 draft/新 restored 守卫，保持 returnPos、monsters、场景 generation 和短期历史。无额外布尔状态、没有新的跨区生命周期。

P3-C：valleyEncounter 注册至同一 entities pool、activeArea 独占当前 visit 守卫，spawn 只能在安全北岸候选、容量不足不堆实体；现有 monsterTurn/worldTurn 与本地碰撞，北岸 home 半径100的感知限制保证南路撤退无持续追击；低压已有eliteWindup。injuryAndLoot 的 valley 分支交给 encounter 结算永久 defeat 和 Pages 一次性事实、固定库存奖励，禁跨第一页任务/收益/XP变更。进入/退出/读取/死亡释放域一致；saveNow 在稳定 tick 将 mark 与实际奖励写成完整快照。
