# 战斗 · combat

[模块索引](README.md) · [目标目录](../../../src/combat/) · [架构契约](../architecture.md)

公开入口为 `src/combat/index.ts`（目标协议）。允许直接依赖：characters、world、data、memory、compute。

| 契约 | 约束 |
| --- | --- |
| 输入 | 技能意图、角色能力与世界查询 |
| 输出 | 受理结果、冷却查询、只读命中事件 |
| 独占状态 | 施法、弹道、冷却与命中去重 |
| 副作用与清理 | 向角色提交扣血命令，提交后才发布命中 |
| 验收场景 | 重复候选只结算一次，取消不触发，退订后无回调 |

## 内部目录

`attacks/`、`cooldowns/`、`damage/`、`encounters/`、`projectiles/`、`projectiles/shaders/`、`skills/`、`targeting/`。仅供本领域内部组织实现。

## 运行时调用

createCombat 接受 tick、identify 和 damage 能力。所有者持有 resolveFire 和 enterScene，对外传递 events。onHit 与 onFireHit 指向同一订阅表，返回可重复调用的清理函数。createProjectileSweep 负责当步碰撞。createCandidateKernel 接收三块独立的绑定范围，每发投射物按每 32 个目标输出一个掩码，精确判定仍在 CPU 完成。
