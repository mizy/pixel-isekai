# 《像素尽头》竞技场能力 Benchmark

在项目根目录运行，复用当前工作区的生产规则与无渲染竞技场。所有产物默认写到 `.verify/arena-bench/latest`。对照实验请使用两个目录，保留原基线。

```sh
node .agents/skills/pixel-benchmark/scripts/run.mjs
node .agents/skills/pixel-benchmark/scripts/run.mjs .verify/arena-bench/base
node .agents/skills/pixel-benchmark/scripts/run.mjs .verify/arena-bench/next .verify/arena-bench/base/report.json
node --test .agents/skills/pixel-benchmark/scripts/runner.test.mjs
```

```text
场景、种子、初始配置 → 正式模块或固定步竞技场 → 行为断言与观测值
                                              ├─ report.json 供复算与比较
                                              ├─ report.md 供阅读
                                              └─ 原生回放或崩溃前提交的输入
```

## 如何读报告

- P0 由 runner 记录规则摘要、用例版本、环境、结果和证据。SIM-001 先插入另一场再复算，逐帧检查同种子隔离。运行期间规则源码改变时返回非零，报告不可作为基线。
- P1 在 battle、world 中验证战斗、物理、武器、AI 和元素。PHY-001 核对两种来源的真实头部接触、伤害和位移，释放前摇可以不同。SIM-002 单独检查不开录制的伤害。AI 等级描述测试项目，单个代表场景通过不能推断 AI 所有地图都能胜任。
- P2 直接调用药草园认知与决策、世界时间和收益规则。NPC-002 把守约与失约放在第 44 秒同一工作期比较。PER-007 是 500 个互相隔离的药园双人组，不能证明千人共享社会网络可用。
- PER-001 至 005 和 008 各预热一次，再独立运行三次一秒模拟，并逐次核对终态。单挑战斗双方相距 24 像素，其他组使用 large 默认出生。elapsedMs 为含建场时间的三次中位数，realtimeRatio 为宿主耗时除以模拟时长。超过 1 标记 PARTIAL。这是本机短时筛查，发布决策需要同机多轮复测。PER-006 直接提交一万个单位检查容量上限。

PASS 表示满足本条断言。PARTIAL 表示有限覆盖或本次未达实时。UNKNOWN 表示缺少有效测量，UNSUPPORTED 表示已实测接口拒绝。FAIL 表示断言或执行失败。相同用例版本下，既有 PASS 丢失或不再通过会标为 REGRESSION。失败和退化都令 CLI 返回非零。报告总数按用例计算，不能解释为整个游戏的完成率。

将报告链接的 `*.replay.json` 在现有回放播放器中打开。录制结束前异常时查看 `*.inputs.json` 和报告里的 stack。纯规则用例无战斗录像，直接以同一个入口重跑。使用新目录避免误读上次残留文件，以本轮报告列出的证据为准。

## 扩展

每项使用唯一稳定 ID、范围、标题和独立断言。通过 play 收集可播放证据，压力测试用 simulate，非法输入用 reject。先为尚不能测量的理想目标说明缺少的观测条件，再补可执行场景。用例口径变化后重新保存基线。规则摘要复用竞技场的 rulesDigest，覆盖当前 src 下的 TypeScript 和仿真代码，不包含外部浏览器环境或美术资源。


## 入口与分组

不传参数执行全量。可先指定一个范围或单项 ID，再传输出目录与已有基线文件。quick 省去 MIC 和 PER，entities 仅跑 ECS、MIC、GRD 和 CCD，rules 仅跑 EQP、ENV、FX、PHY 和 CBT，ai 包含 AI、NPC、WRD 和 SIM，perf 包含 MIC 和 PER。不同组可能有交集。旧命令 `node scripts/simulation/benchmark.mjs` 转发到 legacy，只输出 100、500、1000 人的 JSON 行。

指纹同时覆盖执行器、用例脚本和选择的 ID。与新口径不一致的旧报告会被拒绝。规则源码摘要允许跨版本变化，同一次运行开始至结束之间须稳定。不要覆盖用于对比的报告。仅对同机、相近负载的测量解释耗时差。

微基准固定 1024、4096、10000 个物体。每次以新场景准备输入，只计被测操作，计时外验证对象数量和读值。打散读取使用与三种规模均互质的步长，替换操作每次删除并重建四分之一。10000 个物体不等于 10000 名 AI 参战。

## GPU-CROWD-001 同屏角色渲染

目标是同屏角色持续行走、转向各异，实际提交全部角色分件。缺少骨架、首帧或首个采样帧角色数不符、图层被裁剪、没有 WebGPU 提交及运行期源码摘要变化均中止测量。该专项不参与无渲染战斗通过率。

```sh
pnpm benchmark crowd
pnpm benchmark crowd --counts=10000 --warmup=10 --frames=30
```

默认每档独立 Chrome 页面，1280×720，预热 30 帧，记录 120 帧。依次放入 1、10、30、50、100、1000 名居民，按 23 套搭配循环，使用不同步的八向行走姿势。密集场景允许遮挡，所有角色都提交。使用开发服七槽源图、公共场景构造器和 WebGPU 渲染器。没有 AI、碰撞、地形、灯光、剧情动作和 UI。万人档单独运行以免干扰普通测试。

每次新建 `.verify/arena-bench/crowd-*/report.json`，保留原始帧、Chrome 版本、适配器及源码摘要。对比时保持机器、浏览器、预热和采样设置一致。FPS 和 P95 来自相邻浏览器动画回调间隔，受刷新率限制。sceneMs 含骨架采样与构造精灵，submitMs 是主线程调用渲染器的耗时，包含排序、批处理和提交，不能用来表示 GPU 执行时间。rigMs 另行调用 sampleActorRig 测量，低人数重复采样后取每批平均，不能与 sceneMs 相加。draws 统计 WebGPU RenderPass 绘制调用，submits 统计队列提交。以实际目标设备的帧预算判读，未测机型保持未知。

### GPU 时间与前景对照

```sh
pnpm benchmark crowd --counts=100,1000 --gpu-time --compare
pnpm benchmark crowd --counts=10000 --warmup=10 --frames=30 --gpu-time
```

`--gpu-time` 在独立 Chrome 上下文申请 timestamp-query，以首尾时间戳累计渲染通道，整轮结束后统一回读。未启用、设备不支持、查询容量不足或样本不完整时显示 null。该数值不包含队列等待、纹理拷贝或浏览器合成。rigMs 独立调用 CPU 参考实现，GPU 端点启用后不再代表当前场景的 CPU 动画耗时。

`--compare` 在计时结束后用同一快照的 CPU 骨架和普通 Pixi 精灵重画第 0、7、23、59 帧。以双方非背景像素并集为分母，计算 1 − RGB 绝对差之和 / (765 × 前景像素数)。单帧低于 99%、零前景或图层数量不符均失败。保留不同像素数和最大通道误差。只在验证组开启，普通压力组避免重复创建海量参考精灵。

actorStats 提供每帧合批实例、图集页数、唯一切片及实例与姿态上传有效字节。atlasBytes 为已分配 RGBA8 图集页的理论像素容量，sourceBytes 为首帧不同源图的解码像素容量。两者均不代表进程显存或系统总内存。跨机器对比须同时查看适配器、刷新率、分辨率、采样配置和源码摘要。

### P0 复测

```sh
pnpm benchmark crowd --counts=100,500,1000,3000,5000,10000 --gpu-time --gc
pnpm benchmark crowd --counts=100,500,1000,3000,5000,10000 --gpu-time --gc --production
pnpm benchmark crowd --counts=1000,10000 --production --varied --gpu-time --gc
pnpm benchmark crowd --counts=1000 --production --verify --compare --frames=20 --warmup=10
```

- `--production` 使用 Vite 在内存压缩相同的四个公共入口，关闭源图中间件，读取 public 中的发布图集。无 dist 写入，不涵盖游戏启动和离线缓存。
- `--gc` 用 Chrome DevTools Tracing 的页面主线程 MinorGC / MajorGC 事件与计时窗口取交集，记录次数、总毫秒和最大单次毫秒。标记缺失返回 null。追踪会引入开销，比较组保持相同开关。
- `--varied` 让每个角色独立改变坐标，每 15 帧转向、每 24 帧改变停走组，覆盖重新排序和动作表扩容。站位、朝向和动画相位均由帧号确定。
- `--verify` 计时结束后单独取第 59 帧的行走姿态，与待机按 0、0.37、1 混合。复用真实绘制绑定和 WGSL 读回部件枢轴、旋转，另查铁剑八向各六个动作时刻的剑尖。超过 0.25 逻辑像素、0.2°、0.5 逻辑像素或没有混合样本即失败。该选项会安装额外 WebGPU 钩子，建议独立运行。事件时序另由 actor-batching 集成测试验证。
- 每帧实际 draw / drawIndexed 实例数应等于场景逻辑图层数，包含阴影。此口径适用于纯角色专项。tableBytes 为动作表缓冲容量，uploadBytes 统计有效数据，不含驱动对齐、图集刷新与全局统一变量。

### 生活层

`pnpm benchmark life` 验证值勤、进食、休息、警报打断、人格对照、批量生成与配对释放。`pnpm benchmark ai` 包含同组用例。使用正式角色领域入口，固定职业和观察条件后只改外向度。千人参数重建不代表千人同屏吞吐。
