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

`createParticleCloud(arena, capacity)` 保留 CPU 页的八个 Float32 列，优先级和轨迹编号由池内独立列记录。压实和淘汰保留其余粒子的绘制顺序。旧调用只用 `spawn(p)` 时仍按容量淘汰最早粒子。createSparkKernel 接受设备和绑定，只编码计算命令，实例和原点缓冲由 graphics 持有。

## CPU 发射预算

每局复用一个池。应用在弹道更新和发射入口调用 `cloud.setDetail(lowDetail)`，由池执行总量和每步限额。普通 `spawn(p)` 归为装饰火星。`advance(dt)` 重置每步计数。满载时优先淘汰远景、装饰火星、普通尾迹，命中和预警可替换同级最早粒子。降档立即按同一顺序缩减存量。

- `spawnBurst` 保留近景每簇前四个反馈点，其余为装饰。应用用玩家中心和半视口宽高估算远景。怪物复活、压制等沿用四参 `burst`。每点仍取四次表现随机数，包括被丢弃的点。
- `spawnSwingSparks` 处理挥空火星，`spawnRewriteRing` 保留改写环。火球本体、七段轮廓和战斗预警绘制独立于池限额。
- `cloud.sampleTrail(shot, segment, random, terminal)` 按弹体身份弱引用累计路程，命中步仅传到首次接触点。火球沿路径等距补点，能量球沿用原节拍。仅在原 trailTick 消耗三次随机数。结束时删除采样状态，尾迹按原寿命淡出。`cancelTrail(shot)` 立即移除对应尾迹。`clear()` 清场可复用，`dispose()` 永久停止该池的绘制和发射。

实战和反例见 [发射预算测试](../../../tests/integration/emission-budget.test.mjs)。

## 场景物体

`paintBody` 和 `paintPhysicalBodies` 使用同一套物体纹理、状态图层和飞石尾尘。飞行方向随投影速度变化。正式场景用绘制节点，回放直接读快照。它们都不拥有碰撞或计时。

## 弹道表现

`paintProjectiles(ctx, shots, time, camX, camY, overlay)` 读取位置、速度和阵营，绘制光晕及七段拖尾，不推进弹道或持有会话。普通画布绘制双方弹体。WebGPU 叠加层跳过已由精灵层提交的火球本体，保留能量球。第七个可选参数 worldLighting 默认为 false，仅当本帧握手成功且处于叠加层时跳过火球光晕。两层都通过 data 的 projectileKind 读取类型，仅在缺少类型时根据阵营推断。调用结束恢复调用方绘制状态。新增视口可复用同一只读列表并传入不同镜头。测试见 `tests/integration/flight-visual.test.mjs`。

## 环境灯光与萤火虫

`src/effects/environment/` 以只读快照 `NightEnvironmentView` 为协议（时间、小时、夜间系数、镜头、视口、低画质开关、装饰是否就绪、终章标记、玩家与传送门坐标、灯列表），调用方不传会话对象，绘制函数不写回任何字段，也不持有状态。`paintNightAmbient(ctx, view)` 绘制晨昏暖色渐变、夜色压暗与喷泉环境光；`paintNightGlow(ctx, view)` 在加色合成下绘制场景灯（视口剔除、魔法/火把基础亮度、终章预兆加成）、玩家魔法微光与传送门旋涡；`paintNightFireflies(ctx, view)` 在夜间系数高于 0.12 时按终章标记绘制 34/44 只萤火虫。三者都在结束时恢复调用方绘制状态，均不改变数值或视觉参数。会话的 `renderNight` 只组装快照并安排顺序：环境光 → `lighter` → 会话自己的 `anchorLights(ctx, camX, camY)` 调用 → 场景灯光 → `NEXT CANVAS` 预告（保留在 application）→ 萤火虫 → 恢复 `source-over`。测试见 `tests/integration/night.test.mjs`。

### WebGPU 萤火虫

`fireflyCount(view)` 统一两条路径的夜色阈值与终章数量。`createFireflyKernel(device, bindings)` 复用 compute 的内核工厂，绑定 0 是 48 字节的视口、时间、夜色、变换、数量及对齐填充，绑定 1 是每实例 32 字节的矩形与颜色。按逻辑像素取整后再应用镜头变换。每帧解析计算轨迹，无需缓存会话、粒子历史或回读。

应用仅对当前帧提交 GPU 萤火虫。低档、不可用或提交失败时略去装饰。同步 HUD 回调在 finally 中解除命令。离屏参考绘制用于核对采样数据。

## 预设与计算源码

`paintProjectiles` 从 data 的 PROJECTILE_TRAIL 读取光晕和拖尾参数。命中火花的 WGSL 位于 `magic/shaders/sparks.ts`，从 IMPACT_SPARKS 生成。每次命中 64 个实例，需匹配绘制端的实例布局。combat 负责原点上传和命令编码。

夜间 WGSL 位于 `weather/shaders/fireflies.ts`，与 Canvas 共用 FIREFLIES 的轨迹、脉冲和颜色。夜色判断、终章数量、内核绑定和 Canvas 路径仍归 environment。调用方继续使用 `createFireflyKernel(device, bindings)`，设备失败仍交由调用方回退。验证见 `tests/integration/presentation-data.test.mjs` 和 `tests/integration/gpu-night.test.mjs`。

### 命中特效与真实帧对照

particles.snapshot() 只在非空时复制坐标、大小、颜色和透明度。场景仅获得冻结访问接口。WebGPU 战斗批次失败时不把粒子转画到 HUD，结算和效果预算仍独立。

本机预览可用 `?impacts=off` 关闭命中订阅、冲击波、战斗粒子绘制、斩击、震屏和飘字。保留弹道、环境、怪物反馈与模拟更新，保证玩法随机序列一致。该开关只在本地预览生效。

生产构建后运行 `node tests/performance/impacts.mjs`，加 `--no-impacts` 对比相同战斗关闭命中表现的结果。加 `--emulate-phone` 采集移动视口，实机另记。每次新开页面，校验四条随机流的首个值、分辨率、画质、后端、实际施放数、同一步命中数与扣血。报告记录连续 40 帧 RAF 间隔的中位数、P95、CPU 粒子池峰值及可见画布的像素尺寸。零发仅表示没有火球，保留环境开销。帧间隔包含垂直同步，不能直接推算 GPU 核心耗时。

`createWeatherKernel(device, bindings)` 通过 compute 建立夜间和暴雨两个内核。暴雨管线失败时保留夜间通道，宿主按帧选择一个绘制。冰系通过既有命中元素和 `particles.frost(x,y)` 产生碎片和残霜，粒子池按场景回收，表现不写战斗结果。无新增领域依赖。

## 按施法凭据管理蓄力

`cloud.charge(cast, hand, element, low)` 读取剩余前摇、手部世界坐标和 data 的元素定义。每步按半径收拢粒子，普通档六颗、低档三颗，沿用现有预算。无效前摇或已销毁时忽略。stopCharge(cast) 只移除匹配的蓄力粒子，清场或销毁清空身份。调用者持有退订函数，effects 不读取战斗实例。

## 火球、飞石与冰环

```mermaid
flowchart LR
  G[游戏会话] --> F[出手与结算事实]
  T[技能工厂试演] --> F
  F --> C[skillRelease / terrainCue / skillContact]
  H[手掌或杖尖挂点] --> A[flameCue]
  I[火球扫掠接触点] --> A
  A --> P
  A --> L
  C --> P[paintSkillCue]
  C --> L[skillLight]
  C --> K[cameraImpulse]
  B[物理实体快照] --> R[paintAirStone]
```

通过 effects 公开入口采样，输入为脚点、时间、遮挡查询、接触速度与已结算冻结时长。表现不写战斗状态，不取战斗随机数。冰环仅在释放时采样遮挡范围，地面效果排在角色下方。石块飞行纹理按十二个相位缓存，撞击峰值停留 43 ms，模拟继续推进。低细节降低晶簇与碎片数量，关闭附加世界光与镜头冲击。旧场景随物理实例销毁清空监听，冰壳按本场景的目标编号跟随。
