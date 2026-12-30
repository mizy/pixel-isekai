# 基准来源与项目适配

外部资料用来选择工作负载和观察方法。实际数值来自本项目。这里没有引入其他引擎、第三方测试代码或外部跑分。参考项目覆盖不同语言和机器，时间不能直接横向比较。

| 方法来源 | 在本项目里测什么 | 判读边界 |
|---|---|---|
| [ECS Benchmark](https://github.com/abeimler/ecs_benchmark) 与 [Entity System Benchmarks](https://github.com/junkdog/entity-system-benchmarks) | ECS、MIC 分开测创建、读快照、打散访问、删除重建、批量销毁，验证旧引用、稀疏更新和场景隔离 | 通过世界公开接口测量，快照含分配成本，不能解释为底层数组带宽 |
| [Box2D Simulation](https://box2d.org/documentation/md_simulation.html) | CCD 从高速扫掠、最早接触、相对速度检验穿透。GRD 以独立线段距离算法核查网格候选 | 广相允许候选多于实际碰撞，禁止漏选。项目为带高度的物理模型 |
| [Unreal Gameplay Effects](https://dev.epicgames.com/documentation/en-us/unreal-engine/gameplay-effects-for-the-gameplay-ability-system-in-unreal-engine) | FX 对照重复施加、周期、到期、提前清除、破碎后一次性效果。ENV 对照介质与传导 | 具体持续时间、叠加方式和上限沿用本项目 |
| [PettingZoo Environment Tests](https://pettingzoo.farama.org/content/environment_tests/) | SIM 比较不同竞技场实例、插入其他对局后复算、固定时限、非法动作、回放往返 | 确定性不能证明 AI 聪明，另看 AI 和 NPC 的实际决策 |
| [Google Benchmark User Guide](https://google.github.io/benchmark/user_guide.html) | MIC 与 PER 预热、重复测量、保留中位数，避免首轮启动时间主导结果 | 微基准给出 7 次中位数与最大值。群战给出 3 次原始值和中位数。不可据此推断手机帧率 |

## 用例所有权

```text
scripts/run.mjs       选择范围、未测目标
  ├─ entities.mjs     ECS 实体生命周期、MIC 微基准
  ├─ rules.mjs        CCD 连续碰撞、GRD 网格、FX 状态、EQP 装备
  ├─ battle.mjs       SIM 复算、PHY 实战、CBT 战斗、AI 战术
  ├─ world.mjs        PHY 物理、ENV 环境、NPC 关系、WRD 世界、成长与社会压力
  └─ scale.mjs        PER 无渲染战斗规模
scripts/runner.mjs    评测、异常输入、原生回放、报告、版本对照
```

物理配对固定实体、质量、接触速度、角度、部位和防护，只替换施力途径。要比较伤害与击退，同时要求正向命中。纯比较两个零值无法证明行为成立。释放前摇可以不同。

AI 先测固定对手，再换种子与出生侧。报告按难度和实际行为拆分。策略层的记忆响应只能证明局部决策，跨局学习需要额外实验。涉及经济、成长和存档时同时核验重复操作、资源不足、取消以及清理后的残留。
