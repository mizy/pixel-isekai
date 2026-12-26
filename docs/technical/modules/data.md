# 内容定义 · data

[模块索引](README.md) · [目标目录](../../../src/data/) · [架构契约](../architecture.md)

公开入口为 `src/data/index.ts`（目标协议）。允许直接依赖：无。

| 契约 | 约束 |
| --- | --- |
| 输入 | 原始表与版本 |
| 输出 | 按稳定 ID 查询的只读内容 |
| 独占状态 | 角色、技能、物品、地图和表现定义 |
| 副作用与清理 | 构建期拒绝坏引用，运行期无状态写入 |
| 验收场景 | 重复 ID、缺失预设或不兼容布局构建失败 |

## 内部目录

`animations/`、`audio/`、`balance/`、`buildings/`、`characters/`、`dialogues/`、`effects/`、`equipment/`、`items/`、`maps/`、`monsters/`、`quests/`、`recipes/`、`schemas/`、`shops/`、`skills/`。仅供本领域内部组织实现。

## 当前定义表

`createCatalog(rows)` 校验稳定 ID 与 references 构成的有向无环依赖。重复、空 ID、未知目标和环导致整表拒绝。输入与查询结果均复制，供初始化或低频查询。领域将热数据一次性提取到自有列。此协议尚未替换旧版全部配置表。
