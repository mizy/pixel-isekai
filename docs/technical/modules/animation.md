# 角色动画 · animation

[模块索引](README.md) · [目标目录](../../../src/animation/) · [架构契约](../architecture.md)

公开入口为 `src/animation/index.ts`（目标协议）。允许直接依赖：assets、data。

| 契约 | 约束 |
| --- | --- |
| 输入 | 角色动作、方向、阶段和时间 |
| 输出 | 采样姿势与挂点 |
| 独占状态 | 播放相位和过渡 |
| 副作用与清理 | 更新表现状态，不决定命中 |
| 验收场景 | 骨骼和帧序列切换时挂点协议一致 |

## 内部目录

`attachments/`、`frames/`、`skeletal/`、`transitions/`。仅供本领域内部组织实现。

## 运行时调用

sampleActorFrame 根据朝向、行走相位、武器接触时刻、跳跃、冲刺和换装选择图集与局部变换，WebGPU 和 Canvas 共用同一个取帧函数。
