# 制作 · crafting

[模块索引](README.md) · [目标目录](../../../src/crafting/) · [架构契约](../architecture.md)

公开入口为 `src/crafting/index.ts`（目标协议）。允许直接依赖：inventory、economy、data。

| 契约 | 约束 |
| --- | --- |
| 输入 | 配方、材料和目标容量 |
| 输出 | 制作计划、批次结果 |
| 独占状态 | 制作批次与领取标记 |
| 副作用与清理 | 提交前同时校验扣料和产出容量 |
| 验收场景 | 产物放不下不消耗材料 |
