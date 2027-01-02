# 技能与技能工厂 · 第一阶段

[教学表与玩家规则](../design/skills.md) · [制作协议](../technical/skill-factory.md) · [架构决策](../decisions/024.md)

```mermaid
flowchart LR
  A[导师交谈] --> B{达到学习条件}
  B -->|否| C[升级后回访]
  C --> A
  B -->|是| D{教学写盘}
  D -->|失败| A
  D -->|成功| E[普通招式强化与装槽]
  D -->|艾拉| H[独立画笔]
  E --> F[受理与出手]
  H --> F
  F --> G[世界碰撞与战斗结算]
```

|验收场景|可复查证据|
|---|---|
|等级不赠送、错误导师、取消、回访、写盘失败、读档|[教学与实战对照](../../tests/integration/skill-factory.test.mjs)|
|三槽、武器适配、画笔独立、投入返还|[配装测试](../../tests/integration/loadout.test.mjs)|
|移除额外十招并退点，保留旧衣裤与配装|[旧档与退点](../../tests/integration/resonance.test.mjs)|
|物理飞石、冰环严格半径与遮挡|[飞石碰撞](../../tests/integration/stone-impact.test.mjs)和教学与实战对照|
|工厂扩展|按制作协议注册两个不同 ID，核对只有模板表变化，运行类型检查与 skill-proof|

旧档 v8 及以前保留当时达到等级的非剧情招式，火球与画笔仍检查剧情。v9 开始记录普通教学，v10 清理额外十招并一次性退还强化点。学习条件不回溯剥夺迁移所得。专属配方和专属增益移除，保留原物品、普通词条及强化。未引入技能配对表。

## 复查

```sh
node --test tests/integration/{skill-factory,loadout,resonance,stone-impact,physics-scene,arena-trial}.test.mjs
pnpm workbench skill-proof
pnpm benchmark rules
```

规则基准 CBT-004 检查冰环等级与前摇，CBT-008 检查未装飞石无伤害、无消耗。物理场景另测湿物冻结、遮挡与首领免疫。工厂对照在相同等级、成长记录和目标距离下比较出手及命中帧。切换存档后必须读取新会话，不得从已销毁实例断言学习状态。
