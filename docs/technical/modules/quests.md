# 任务 · quests

[模块索引](README.md) · [目标目录](../../../src/quests/) · [架构契约](../architecture.md)

公开入口为 `src/quests/index.ts`。允许直接依赖：data、story。

| 契约 | 约束 |
| --- | --- |
| 输入 | 已提交的玩法事实、任务状态 |
| 输出 | 进度、目标和奖励计划 |
| 独占状态 | 主线阶段、池塘支线与领奖标记 |
| 副作用与清理 | 奖励与标记在同一步生效 |
| 验收场景 | 终态读档不重复发奖 |

## 每局主线

应用为每局创建一个 `createQuests()`。主线在工厂内部维护，`read()` 返回冻结的 `QuestSnapshot`，沿用存档的六个标量字段。应用的 `session.quest` 仅提供该快照。新局调用 `reset()`，读档调用 `restore(data.quest, data.side)` 复制已解析的字段。两者均不结算奖励。工厂不依赖 saves，不持有会话引用，丢弃实例即可释放。

- 登记、接委托、调查石门、接受墨锚任务分别调用 `register()`、`startClear()`、`investigateDoor()`、`acceptAnchors()`。返回 false 表示当前阶段不适用，应用停止后续奖励与提示。接委托时同步清零清剿进度。
- `defeat('guard', false)` 记录击杀。夜潮不计总数，只有清剿阶段的主世界普通怪和守卫计入委托。无委托进展返回 null。第三次命中条件时推进到地牢入口，返回 20 金币和 10 墨水的奖励计划。应用在同一步发放并保存。
- 石门对话结束调用 `quests.paintSeal(flags.rewriteUnlocked)`。仅 ANCHORS / WATCH 且已学改写可推进到 DUNGEON，重复调用返回 false。进入地牢沿用原存档流程，阶段 8 起不再因失守重新锁门。缺少画术标记的进行中旧档可在艾拉处补学，不重发教学奖励。
- `reconcile({ sword, outfit, fireLearned, captured, tidesDefended, bossDefeated })` 按顺序返回本次到达的阶段，可从墨锚连续推进到守夜、地牢和终章。读档时应用忽略提示。首领对话结束调用 `finishDungeon()`，进入后日谈调用 `enterEpilogue()` 并检查 story 的判定结果。
- `gatherHerbs(amount)`、`usePortal()`、`touchEdge()` 记录实际拾取量、传送和触碰边缘。
- 本地调试和测试使用独立的 `createQuestFixture()`，把 `quests` 注入游戏，仅在调试代理中提供对应的可写 `quest`。无法取得已有生产实例的可写字段。

验收见 [主线和剧情状态测试](../../../tests/integration/narrative-state.test.mjs)。

## 月影池塘支线

`quests.readSide()` 返回本局支线阶段，应用通过只读的 `session.side` 查询。存档继续分开保存 `quest` 和 `side`。恢复时根据主线阶段规范化支线，单独调整主线时保留仍合法的支线。新局 `quests.reset()` 同时清空主线与支线。

- 对话、调查、击杀和守夜分别调用 `advanceSide('accept' | 'search' | 'slime' | 'defendPond')`。仅有效转换返回 true。守夜终态本身记录领奖，恢复后重复守夜不会再次发放支线奖励。
- `ferryMapGoal(side, stage)` 返回可选支线地图目标身份与偏移（未解锁、已完成或须先推进主线时无目标）。应用解析真实 NPC 或交互点世界位置，供同一粉色标记、方位和直线格数；查询不改变任务进度。
- 熔炉通过 economy 报价，再把 `quests.prepareSide('light')` 或 `quests.prepareSide('stone')` 与材料、装备变更一起交给 `runtime.commit(changes)`。过期或不符合阶段的计划无法提交，后续变更失败时回滚支线。只有提交成功才请求保存。
- 应用通过 `runtime.snapshot` 采集稳定状态。结算中的采集被拒绝，模拟步内的自动保存合并到该步成功结束后执行。退出命令连同同步写入一起执行，写入失败保留原场景。

验收见 [支线、随机流与保存测试](../../../tests/integration/quest-save-ownership.test.mjs)。

## 主线查询

应用通过 `src/quests/index.ts` 按需调用三个同步查询。任务领域只读取本次传入的事实，使用 data 的地点与据点定义、story 的阶段常量，不保存会话引用，不推进阶段、不发奖。

- `mainQuestTarget(locations)` 接收 `MainQuestLocations`，按装备缺口、可计入清剿的存活普通/守卫魔物（使用其真实名称）、据点夜潮记录或裂隙距离选择世界坐标和标签。仅在需要墨锚时调用注入的只读查询 `nearestAnchor()`。找不到目标或进入后日谈时返回 `null`。
- `mainQuestView(progress)` 接收 `MainQuestProgress`，返回标题、分行提示和进度文案。仅查询文案时传入已占据点数即可，无需遍历魔物或查找墨锚。
- `mainQuestGuide(stage, player, target, viewport)` 根据世界坐标与 `MainQuestViewport` 计算屏幕坐标、方向、格数及是否在屏内，并保留同一目标的 `label`。无目标、距离不足 26 像素或竖屏内已有醒来或回报标记时返回 `null`。应用负责适配箭头颜色与 UI 类型。

守夜阶段优先指向正在受袭的据点。地牢封印要求先占两处据点，缺少守夜记录时按最早的上次夜潮时间选点，同时间保留输入顺序。行为验证见 `tests/integration/quest-guide.test.mjs`。

主线查询从 data 的 `MAIN_QUEST` 读取目标标签、装备提示、进度文案与引导参数。地牢目标和任务面板均传入 story 的 rewriteUnlocked，由 dungeonSeal(stage, rewriteUnlocked) 查询重学、补笔或已开门。旧调用方省略该字段时仍提供据点路线。`mainQuestView(progress)` 每次返回独立的 lines 数组，修改展示结果不会影响后续查询。阶段编号、六字段存档与奖励结算仍沿用原协议。

后日谈的 `anchorPatrol(facts)` 与主线查询独立：从正式据点定义和玩家实际占领身份计算当前进度，选择直线距离最近的未占墨锚；四处均占领时改为米拉。返回只读目标和视图（绿色被动地图标记），主线目标仍为 null。奖励已领取时不再显示委托。


## 第二页终态

同一 `createQuests` 私有进度拥有可选 `valleyChoice`（lamp 或 memory），只在后日谈、已访问传送门且不存在已选值时接受一次命令。无独立完成 bool；任务、画面、对话、休息资格均派生自此事实。application 在稳定时刻先保存未来快照再通过唯一 owner 提交（同步，无中间异步业务步骤），取消/存储失败不提交，合法老档不默认已选，选择后的读取恢复同一终态。

## 工厂预览调用

sideRoute(config) 拷贝并验证节点，返回 step(id) 只读查询和 advance(id,event,stage) 纯计算。预览实例持有当前节点。前置失败或终点重复输入均不推进，不写存档、不发奖励。 [调用样例与反例](../../../tools/workbench/submissions.md)
