# 角色 · characters

[模块索引](README.md) · [目标目录](../../../src/characters/) · [架构契约](../architecture.md)

公开入口为 `src/characters/index.ts`（目标协议）。允许直接依赖：data、memory、compute。

| 契约 | 约束 |
| --- | --- |
| 输入 | 属性定义、移动与受伤命令、感知快照 |
| 输出 | 有效句柄、属性、实际受伤结果与行为意图 |
| 独占状态 | 生命、法力、位置、状态与行为记忆 |
| 副作用与清理 | 处理本领域命令，AI 只产生意图 |
| 验收场景 | 槽复用后旧目标失效，预览受伤不影响本局 |

## 内部目录

`appearance/`、`attributes/`、`behavior/`、`behavior/actions/`、`behavior/decisions/`、`behavior/perception/`、`behavior/scheduling/`、`behavior/states/`、`health/`、`monsters/`、`movement/`、`npcs/`、`player/`、`status/`。仅供本领域内部组织实现。
