# 交易 · economy

[模块索引](README.md) · [目标目录](../../../src/economy/) · [架构契约](../architecture.md)

公开入口为 `src/economy/index.ts`（目标协议）。允许直接依赖：inventory、data、quests。

| 契约 | 约束 |
| --- | --- |
| 输入 | 购买意图、价格和库存快照 |
| 输出 | 报价、余额与结算计划 |
| 独占状态 | 货币余额、交易标记 |
| 副作用与清理 | 确认时重新报价，交由会话协调提交 |
| 验收场景 | 余额不足、报价过期都不扣钱 |

## 交易定义与报价

`POTION_PRICE`、`SELL_PRICES`、`RESOURCE`、`SOURCE` 从 data 的 `SHOP` 读取。购买武器沿用武器定义的标价，制作从 `RECIPE_COSTS` 读取消耗和强化参数。调用 `quoteAction(state, { kind: 'brew' })` 得到独立的 cost 和候选结果。库存不足、容量越界或条件不满足时 next 为 null，原状态和共享定义保持不变。强化预览从同一 economy 快照读取目标武器等级和所有权；成功候选使用报价 next.levels，材料不足时只投影未达上限的理论下一等级，不修改经济状态。
