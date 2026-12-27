# 剧情 · story

[模块索引](README.md) · [目标目录](../../../src/story/) · [架构契约](../architecture.md)

公开入口为 `src/story/index.ts`。允许直接依赖：data。当前实现无导入。

## 状态归属

story 决定序章进度、结局选择和后日谈阶段的合法变化。序章与结局决策为纯函数。application 持有序章播放字段、模式和菜单焦点，负责组装场景、键位和按钮命中、时钟同步、淡入、提示、音频与保存。序章播放与资源由 scenes 管理，story 不接收场景、输入设备或会话引用。

## 每局剧情标记

`createStory()` 独占一局剧情标记。`read()` 返回冻结的 `StorySnapshot`，应用通过 `session.flags` 读取。新局调用 `reset()`，读档调用 `restore(data.flags)` 复制已解析字段，不触发提示和奖励。独立的 `freshFlags()` 返回全新初值，保留旧调用协议。工厂不依赖 saves，丢弃实例即可释放。

- `recordKill()`、`recordRespawn()`、`recordDeath()` 和 `defeatBoss()` 首次生效返回 true。复活还要求已记录首次击杀。应用筛选怪物角色和场景，按结果播放首次提示或发放首领奖励。
- `buySword()`、`buyOutfit()`、`learnFire()`、`unlockRewrite()`、`tryRewrite()` 只记录事实，不写入装备和技能状态。`defendTide()`、`failTide()`、`loseStronghold()` 分别累计守夜成功、失败与失守次数。
- `finalizePage()` 记录定稿，`seeEnding()` 同时记录已看结局和定稿。应用先调用 `quests.enterEpilogue()`，成功才调用 `story.enterEpilogue()` 记录解锁并保存。
- `createStoryFixture()` 仅创建独立调试局。测试和本地调试代理使用它的可写 `flags` 注入异常数据，游戏使用同一夹具的 `story` 命令。生产实例不提供可写字段。

验收见 [主线和剧情状态测试](../../../tests/integration/narrative-state.test.mjs)。

## 命令与查询

| 入口 | 结果与约束 |
| --- | --- |
| `beginPrologue()` | 新局进入 prologue，清除已看标记，观看方式重置为 none |
| `completePrologue(skipped)` | 返回 play、已看标记、skipped 或 watched，以及第 1 天 20 时。与开始结果共同构成 PrologueProgress |
| `decideEnding(current, input)` | 接收焦点和 EndingInput，返回 EndingDecision，包含新焦点与 epilogue、title 或 null 意图。先切换再确认，取消优先于确认，按钮点击优先于取消且不移动焦点 |
| `canEnterEpilogue(stage)` | 只读查询，仅 ST.FINALE 和 ST.EPILOGUE 允许进入 |
| `advanceToEpilogue(stage)` | 根据执行时的阶段返回 ST.EPILOGUE、解锁标记和 play 模式。拒绝时返回 null，调用方不改状态、不播放提示、不保存 |

例如，`decideEnding(1, { toggle: true, confirm: true, cancel: false, clicked: null })` 返回焦点 0 和 epilogue 意图。执行时由 quests 调用 `advanceToEpilogue(stage)`，防止直接调用绕过校验。title 意图沿用应用的先保存再退出流程，保存失败保留当前场景。命令同步返回结果，无订阅或清理要求。

验收见 [序章与结局集成测试](../../../tests/integration/story-transitions.test.mjs)。

阶段 10 且 epilogue 已解锁时，`anchorPatrolStatus` 按四处真实占领数与持久 `anchorPatrolRewarded` 标记计算可选巡守委托的状态。失守会回退尚未领取的进度；已经领取永久结清。米拉对话完成时重新验证并由应用事务同时提交该标记与 2 技能点，失败完整回滚。v6 旧存档缺字段默认为 false，不重复发放已持久结算的奖励。
