# 背包 · inventory

[模块索引](README.md) · [目标目录](../../../src/inventory/) · [架构契约](../architecture.md)

公开入口为 `src/inventory/index.ts`（目标协议）。允许直接依赖：data、memory。

| 契约 | 约束 |
| --- | --- |
| 输入 | 物品增减计划与容量 |
| 输出 | 库存快照、校验与提交结果 |
| 独占状态 | 物品实例、数量与堆叠 |
| 副作用与清理 | 原子更新库存，货币余额由 economy 维护 |
| 验收场景 | 满包或数量越界时原库存不变 |

## 会话库存

每局创建一个 `createInventory()`。背包拥有数量，`read()` 返回不可变快照，旧快照不随交易改变。免费奖励调用 `grant(reward)`，逐项返回实收与溢出。付费消耗调用 `spend(cost)`，任何一项不足都不扣款。存档通过 restore 校验复制，重新开局调用 reset。商店与制作将 `prepare(next.items)` 交给应用结算器，库存版本过期则拒绝，后续提交失败可回滚。领域不依赖 UI 或存档。

仅开发或本机调试入口注入 createInventoryFixture，以兼容已有浏览器试玩对非法库存的故障注入。生产会话仅持有正常命令，外部拿不到可写库存。测试见 tests/integration/inventory-stock.test.mjs。

`ITEM_LIMITS` 在初始化时读取 data 的 `itemLimits()`。沿用八个存档键和原上限，`validInventory(items)` 逐键检查安全整数及闭区间。上限表共享且冻结，库存数量由各局独立维护。

## 掉落拾取

应用层的 `createPickupRewards` 只为当前列表中仍存活的实例调用 `inventory.grant({ [kind]: amount })`。库存逐项忽略未知键、非正数和非安全整数。空回执不触发反馈，也不增加任务进度。有效回执按 `received` 计入采药进度，按 `overflow` 显示未收下的数量。沿用满包规则，实收为零时也会提示并消耗该掉落物。应用在通知任务、界面和音效前将掉落物寿命置零，重复调用和重开后的旧引用均无法再次领取。见 tests/integration/pickup-rewards.test.mjs。
