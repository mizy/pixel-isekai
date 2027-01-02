---
name: pixel-benchmark
description: 为《像素尽头》创建、运行或审查游戏能力 Benchmark。用于角色原子组件、五向拼装和跨体型试装，以及仿真竞技场、实体与 ECS 性能、物理碰撞、统一游戏规则、装备与元素、NPC 智能、群战压力、回放确定性、版本对比和缺口分析。用户要测能力、追加理想场景、定位退化或评价 AI 时使用。
---

# 像素尽头 · 游戏能力基准

从项目根目录调用本目录的脚本。先确认测试的是生产规则、无渲染对局、决策片段还是宿主性能。涉及正式手机操作时另做真实游戏验证。

人形生成前和单件返修运行 `pnpm benchmark characters <新批次名> refs`，按[五向与跨体型诊断](references/atoms.md#五向与跨体型诊断)检查骨点、正背手型和换装。正式部件和表情另跑 `pnpm benchmark atoms <批次名>`。

T0、S0、C0 试装后运行 `pnpm benchmark character-motion`，按[穿戴动作与遮挡](references/atoms.md#穿戴动作与遮挡)检查裸头标线、眼睛、后脑和预览边缘。

场景组件使用 `pnpm benchmark scenes <新批名>`。完整参数、独立参考、装配与 WebGPU 压测见[场景组件 Benchmark](../pixel-art-factory/references/scene-benchmark.md)。

## 选择范围

```sh
BENCH=.agents/skills/pixel-benchmark/scripts/run.mjs
node "$BENCH" --list
node "$BENCH" --quick
node "$BENCH" --PHY-001
node "$BENCH" --entities
node "$BENCH" --rules
node "$BENCH" --ai
node "$BENCH" --perf
node "$BENCH"
```

- 单项故障先按 ID 重现。普通规则改动先跑 quick。实体布局和空间查询改动加跑 entities。性能对比与其他重负载任务错开。
- 需要比较时，先在基线版本运行并保存独立目录，再在候选版本按相同范围执行。不要为测量自行切换主目录的分支。测量入口、基线和回放格式见 [运行与判读](references/usage.md)。
- 用户要求增加基准时查看 [参考方法与覆盖](references/methods.md)。测试逻辑、场景定义、理想目标和工具测试仅在本 Skill 的 scripts 维护。沿用现有竞技场与生产模块的公开入口。
- 先写玩家可观察的理想行为和反例，再连接测量。使用稳定 ID。不能测量时列出缺少的输入或观测量，避免将未知计作失败或通过。保留旧案例，不靠改变预期修复失败。
- 基准工具改动后运行 `node --test .agents/skills/pixel-benchmark/scripts/runner.test.mjs`，实际执行受影响的组。核对报告中的规则摘要、运行期间文件变动和物理事件。源码变动时重跑同一范围。
- 交付时给出范围、样本规模、实际测量、首次分歧、可重放证据及未测限制。分开说明规则错误、场景问题、性能瓶颈和能力尚未开放。按影响优先列出下一步，不把通过率当作整个游戏的完成度。

## 项目快照与回归

- `pnpm benchmark matrix` 和 `pnpm benchmark gaps` 只读最近收录的全量结果。先查 `pnpm status`，规则或口径变化时不要沿用历史结论。
- `pnpm benchmark PHY-001` 复现单例，`pnpm benchmark physics` 运行 PHY 组。单例结果不能替换整个矩阵。
- `pnpm benchmark regression` 用独立认可基线作参照，输出到独立目录。已通过用例降级按退化报告。若评测代码变化，先审查口径，再运行 `pnpm benchmark all .verify/arena-bench/<新批名>`。
- 检查完整报告、性能环境、失败反例后才用 `pnpm benchmark snapshot .verify/arena-bench/<新批名>/report.json` 更新仓库快照及矩阵。快照包含未达标项，收录不会重置认可基线，提升基线需独立审核并使用 pnpm benchmark:accept。禁止用新快照掩盖失败。原始回放与详细指标保留在报告目录。

## 专项入口

运行 `pnpm skill:check benchmark`。范围见[测试清单](check.json)，加 `--list` 只查看文件。专项不能替代完整门禁。
