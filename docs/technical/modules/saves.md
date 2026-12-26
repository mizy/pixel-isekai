# 存档 · saves

[模块索引](README.md) · [目标目录](../../../src/saves/) · [架构契约](../architecture.md)

公开入口为 `src/saves/index.ts`（目标协议）。允许直接依赖：data、inventory、quests。

| 契约 | 约束 |
| --- | --- |
| 输入 | 已提交的领域快照、槽位与存储能力 |
| 输出 | 迁移校验后的 v6 数据、明确的写入结果 |
| 独占状态 | 槽位、版本和序列化协议 |
| 副作用与清理 | 通过注入能力读写，禁止持有活实体 |
| 验收场景 | 坏档和未来版本不覆盖现有槽，写失败不退出 |

## 内部目录

`migrations/`、`slots/`、`snapshots/`、`validation/`。仅供本领域内部组织实现。
