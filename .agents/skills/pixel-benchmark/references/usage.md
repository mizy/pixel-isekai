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
