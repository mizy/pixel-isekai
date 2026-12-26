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

程序化角色先调用 `sampleMonsterFrame(kind, state, time)` 选择动作、受击或预警帧，再通过会话持有的 `createMonsterFrameCache({ sprites })` 获取可复用画布。默认最多缓存 96 帧，按最近使用顺序淘汰。缓存只保留图像，不保留怪物实例。会话销毁调用 `clear()`。替换烘焙实现时保持 MonsterFrameResolver 契约。

## 英雄姿势和挂件

主世界和地牢使用同一套采样。会话将攻击计时传给 `sampleHeroAttack(elapsed, contact, duration)`，将施法计时传给 `sampleHeroCast(releaseLeft, windupLeft, windupDuration)`。两者只计算表现相位。换向保留行程，侧身向左镜像。冲刺、跳跃、挥剑、施法、步态依次选帧，保留四列英雄图集和原命中分界。

```ts
const rig = sampleActorRig(sheets, heroCell, pose, feet, scale);
if (rig) {
  const shield = frameAttachment(rig.body);
  const effects = frameAttachment(rig.body, handPixel, 'near');
}
```

- `feet` 和返回坐标处于同一坐标系。WebGPU 交付世界坐标，Canvas 可直接传入已减相机的脚底坐标。法阵跟随根节点，身体只应用一次原有起伏和旋转。挂点先减去 96×96 帧内枢轴 (48, 94)，再镜像、缩放、旋转和平移。缺失或越界时取胸前预设，返回 `fallback: true`。星辉护盾使用该位置。
- `createCastFrames()` 由绘制会话持有，通过可选的 `FramePose.castFrame` 查询法阵透明层。两端将法阵相位按 1/64 取样，角色动作仍连续采样。仅 WebGPU 请求离屏图，每个会话最多 63 张 96×48 图，不保留角色或场景。施法结束即停止提交，释放会话后缓存可回收。缺少画布时跳过该层。
- 缺技能帧时优先同装束同向站姿、同装束正面，再尝试基础装束。无可用底图时 `sampleActorRig` 返回 null，场景让 Canvas 用原程序角色兜底。`sampleSkeleton(pose)` 在原半逻辑像素坐标下求骨盆、躯干、头、远近手、腿、剑和施法点。程序角色按远手、身体、近手绘制，头部相对躯干整像素移动。完整图集保留自带武器和头部，不叠加程序身体或第二把剑。
- `resolveReplacement(definition, patch, available)` 仅校验独立分层源稿。调用方用包含装束、视角、动作和帧号的唯一 frameId 配对。只接受完全落在指定手臂、腿或衣摆矩形遮罩内且避开头部保护区的整像素区域。素材缺失、错帧或越界返回 null，保留原像素。当前英雄图集没有配套局部素材和逐帧手部标注，运行时不猜测切片。

定向验证用 `node --test tests/integration/rig.test.mjs`，覆盖动作边界、程序剑、镜像、换装、法阵层、场景往返及局部替换拒绝条件。

## 图集与采样定义

`sampleActorFrame(sheets, id, pose, scale)` 从 data 的 ACTOR_ATLAS 读取格宽、列数和动作起始帧。技能图越界时退回装束站姿，基础图缺失时 `sampleActorRig` 返回 null。挂点校验、重绘遮罩与绘制共用同一格宽和脚底基准。

ACTION_SAMPLING 提供步态列、挥剑分段、施法时长和法阵量化步数。transitions 保持冲刺、跳跃、挥剑、施法、行走或待机的优先顺序。MONSTER_FRAMES 由程序帧选择与反向烘焙共用，缓存仍按实例管理。方向和边界见 `tests/integration/presentation-data.test.mjs`。

离线工具 [actor-bake.mjs](../../../scripts/ai-art/actor-bake.mjs) 通过 animation 入口读取骨骼和局部替换契约，导出保护区外的可编辑遮罩、合成结果和逐帧挂点。[调用示例](../../art/ai-pipeline.md#三视图局部重绘与图集烘焙)包含素材输入与复验方式。三视图测试使用合成像素，未替换现有美术。
