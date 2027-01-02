# 对话 · dialogue

[模块索引](README.md) · [目标目录](../../../src/dialogue/) · [架构契约](../architecture.md)

公开入口为 `src/dialogue/index.ts`（目标协议）。允许直接依赖：data、story。

| 契约 | 约束 |
| --- | --- |
| 输入 | 交互对象、玩家选项和剧情条件 |
| 输出 | 对话内容与选择意图 |
| 独占状态 | 会话游标 |
| 副作用与清理 | 关闭对话清理临时状态 |
| 验收场景 | 取消选择不提交交易 |

## 城镇 NPC 对话

从 `src/dialogue/index.ts` 导入 `planTownDialogue`、`TownDialogueFacts` 和 `TownDialoguePlan`。调用 `planTownDialogue(npc.id, facts)` 时，application 提供只读的主支线进度、装备与金币、价格、状态文案、据点计数和剧情标记。领域只从 story 读取阶段常量，从 data 读取据点总数和 TOWN_DIALOGUE。查询无副作用，不持有会话、回调或播放状态。

- `kind === 'shop'` 时，application 立即调用 `openShop(plan.shop)`，无需播放台词。
- `kind === 'say'` 时，application 用原 NPC 名称和头像按顺序播放 `plan.lines`。`after === null` 时不登记后续动作，其他动作只在播放结束回调中执行。丢弃计划不会触发购买、发奖或剧情推进。
- 例如格伦售剑时，余额不足只返回提示，足额返回 `after: 'buySword'`。实际购买仍由 application 调用原命令。米拉垫款沿用开场的装备预留额，发放时重新读取余额。

修改文案只需调整 data/dialogues。新增条件由 dialogue 选择对应台词，例如传入价格和余额调用 `TOWN_DIALOGUE.gelnShort(facts.swordPrice, facts.coin)`。附加终章台词前先复制基础列表，未知角色使用 unknown 且无后续动作。新增后续动作需同步扩展结果类型和 application 的结束回调。播放游标继续使用 `advanceDialogue`。分支与执行时机见 `tests/integration/town-dialogue.test.mjs`。

## 对话游标与结束动作

`createConversation()` 在 open 时复制并冻结每一行。read 只提供台词、位置与时间，不公开结束动作。advance 接收时间步与输入，返回播放反馈。close 先清空当前对话，再交回一次性的结束动作。应用先恢复游玩模式，正常结束时才执行动作。切换场景、取消、替换对话与销毁均丢弃旧动作，旧剧情不会再结算。seek 用于指定台词位置，非法索引不改变当前游标。验证见 tests/integration/clock-dialogue.test.mjs。

应用的 `createDialoguePlayback` 通过同一局的 `conversation.read()` 和 `advance()` 驱动播放。调用 `closeDialogue(false)` 会取消当前动作。正常结束时，回调可以立即调用 `openShop('lily')`。此时再次关闭已清空的对话或继续调用 `updateDialogue(dt)` 都不会退出商店、重新发放免战时间或重复交易。覆盖这些路径的用例见 [menu-lifetime.test.mjs](../../../tests/integration/menu-lifetime.test.mjs)。

## [生活模拟与智能 AI 工厂](../character-ai.md)

`createSpeech()` 持有单局发言。用 `say`、`stop`、`advance` 驱动，`read(scene)` 返回只读快照，`on` 返回退订函数，也可用 `off` 移除。开始与结束按发言序号区分，`dispose` 结束全部发言并清空订阅。正式对白继续读取会话游标。

`createLinePicker(catalog)` 按角色与事件分流，在实例内保存近期台词和选句次数。`candidates` 查询可用库，`pick` 返回文本、来源键和触发事件，`reset` 重置历史。发言实例和工厂预览分别持有选句器。可用 `pick(id, 'greet', profile, speech.recall(id, peer))` 混入同一对象的近期交谈记忆。生活事件由会话适配器通过 `remember` 记录，按场景清空。对同一库的情境句和基础句只计算一次库权重，返回实际命中的事件。
