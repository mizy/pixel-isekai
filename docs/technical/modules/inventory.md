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

每局的 `createInventory()` 只管理物品。保留 v6 形状，库存的 coin 恒为零。grant 忽略金币，spend 拒绝金币支出，prepare 与 restore 拒绝非零余额。validInventory 是联合存档的形状校验。经济模块的 createAccount(stock) 提供合并只读查询与交易能力，应用的 inventory 端口绑定该账户。

仅开发或本机调试入口注入 createInventoryFixture，以兼容已有浏览器试玩对非法库存的故障注入。生产会话仅持有正常命令，外部拿不到可写库存。测试见 tests/integration/inventory-stock.test.mjs。

`ITEM_LIMITS` 在初始化时读取 data 的 `itemLimits()`。沿用八个存档键和原上限，`validInventory(items)` 逐键检查安全整数及闭区间。上限表共享且冻结，库存数量由各局独立维护。

## 掉落拾取

应用把账户的 grant 命令传给 loot.claim。回执按 received 计入任务，零到账保留原物，部分到账保留余数。领取结果与音效由 tests/integration/pickup-rewards.test.mjs 核对。
