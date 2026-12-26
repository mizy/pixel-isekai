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

## 制作菜单

`RECIPES` 从 data 的 `recipeDefinitions()` 一次读取，按原顺序提供七个槽位，保留 economy 的 Action 调用类型。行和嵌套动作均冻结。`planCraft(economy, 0)` 对当前快照请求炼药报价，整数索引越界或非整数抛出 RangeError。材料和产出校验由 economy 报价统一执行。
