# 玩家界面 · ui

[模块索引](README.md) · [目标目录](../../../src/ui/) · [架构契约](../architecture.md)

公开入口为 `src/ui/index.ts`（目标协议）。允许直接依赖：data、animation、assets、economy。

| 契约 | 约束 |
| --- | --- |
| 输入 | 只读视图与交互事件 |
| 输出 | 玩家操作意图 |
| 独占状态 | 焦点、悬停、面板和滚动位置 |
| 副作用与清理 | 展示结果，禁止修改玩法状态 |
| 验收场景 | 暂停不穿透，拒绝购买时显示原因 |

## 内部目录

`components/`、`dialogue/`、`equipment/`、`hud/`、`inventory/`、`map/`、`quests/`、`settings/`、`shop/`。仅供本领域内部组织实现。
