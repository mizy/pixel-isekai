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
