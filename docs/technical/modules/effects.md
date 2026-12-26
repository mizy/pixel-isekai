# 技能与环境特效 · effects

[模块索引](README.md) · [目标目录](../../../src/effects/) · [架构契约](../architecture.md)

公开入口为 `src/effects/index.ts`（目标协议）。允许直接依赖：assets、data、compute、memory。

| 契约 | 约束 |
| --- | --- |
| 输入 | 只读事件、预设和挂点 |
| 输出 | 可取消的效果实例与绘制参数 |
| 独占状态 | 粒子、发射器与表现随机流 |
| 副作用与清理 | 提交计算任务，退场停止并释放 |
| 验收场景 | 关闭粒子后暴击、掉落、伤害不变 |

## 内部目录

`combat/`、`environment/`、`magic/`、`magic/shaders/`、`weather/`、`weather/shaders/`。仅供本领域内部组织实现。

## 运行时调用

createParticleCloud 使用 CPU 页的八个 Float32 列，按原顺序压实，容量满时淘汰最早的视觉粒子。createSparkKernel 接受设备和绑定，只编码计算命令，实例和原点缓冲由 graphics 持有。
