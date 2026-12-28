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

`POTION_PRICE`、`SELL_PRICES`、`RESOURCE`、`SOURCE` 从 data 的 `SHOP` 读取。购买武器沿用武器定义的标价，制作从 `RECIPE_COSTS` 读取消耗和强化参数。调用 `quoteAction(state, { kind: 'brew' })` 得到独立的 cost 和候选结果。库存不足、容量越界或条件不满足时 next 为 null，原状态和共享定义保持不变。

## 会话余额与库存提交

应用每局创建 `const account = createAccount()`。balance() 查询余额，read() 提供兼容 v6 的合并只读快照。grant 返回按输入顺序排列的实收与溢出，spend 校验金额和库存后扣款。交易与恢复使用 `account.prepare(next.items)`，库存或余额改变即失效，成功后可在未发生后续写入时回滚。reset 清空两者。createAccountFixture 只用于本机故障注入。经济模块经 inventory 入口使用物品命令，背包无需反向引用账户。

`POTION_PRICE`、`SELL_PRICES`、`RESOURCE`、`SOURCE` 从 data 的 `SHOP` 读取。购买武器沿用武器定义的标价，制作从 `RECIPE_COSTS` 读取消耗和强化参数。调用 `quoteAction(state, { kind: 'brew' })` 得到独立的 cost 和候选结果。库存不足、容量越界或条件不满足时 next 为 null，原状态和共享定义保持不变。强化预览从同一 economy 快照读取目标武器等级和所有权；成功候选使用报价 next.levels，材料不足时只投影未达上限的理论下一等级，不修改经济状态。

定向长枪报价示例为 `quoteAction(state, { kind: 'temper', branch: 'wind' })`。应用从装备域查询普通栏容量传入 spearFull，传 true 时不扣款。报价只规划消耗，应用在稳定阶段再次报价并提交账户，调用装备域 collectSpear 生成普通实例。生成失败退还材料，写盘失败同时恢复装备。独立品阶抽取不随失败回滚。

铁剑与疾风双刃沿用原配方。应用传入 `copySlot: gear.copySlot() ?? null`，已有基础款时 planCraft 将目标格绑定到本次锻造命令，缺少编号的旧命令和过期编号不能重复扣款。确认后锻造消耗原材料并返回 +0 新实例计划。null 表示满栏，旧调用方省略时保留拒绝重复的约束。购买不产生副本。库存和装备一起提交，写盘失败回滚，重复锻造须重新选配方。
