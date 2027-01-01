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

`RECIPES` 从 data 的 `recipeDefinitions()` 一次读取，保留常规九个槽位，追加两项定向配方，保留 economy 的 Action 调用类型。行和嵌套动作均冻结。`planCraft(economy, 0)` 对当前快照请求炼药报价，整数索引越界或非整数抛出 RangeError。材料和产出校验由 economy 报价统一执行。

`planCraft(economy, 9)` 预览疾风，10 预览锋锐。界面按九项分页，使用全局索引提交，页内数字键只选当前页。选择不抽品阶。定向配方生成独立长枪，保留当前装备，须重新选配方才允许继续确认。

长枪的 `planCraft(economy, 9).budget` 返回冻结的 `total` 和 `missing`，供熔炉显示从定向打造到强化上限的合计和缺口。定向新枪从零级算，第九项常规强化（索引 8）从本次目标的实际等级算，未持有或满级时不提供强化预算。各级成本来自 `quoteAction`。置办行头预留金仅影响可用余额，既不增加配方价格，也不能用于支付。预算无库存、随机数和存档副作用，不替代本次交易报价及其容量校验。

## [技能与衣裤共鸣](../../decisions/017.md)

planWeave(id, gel, kit) 直接查询 data 的 Weave 成本与 KIT_SIZE 容量。返回 cost.gel 与 error，空字符串表示可制作，满栏优先于缺料。预览不扣材料、不抽词条。原 RECIPES 索引和长枪预算保持不变。
