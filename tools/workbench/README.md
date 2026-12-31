# Pixel Studio 本地工作台

[总体架构图](../../docs/project/game-system-map.md) · [长期设计](../../docs/project/factory-workbench.md)

## 输入

在游戏根目录使用项目已安装的依赖、MZ Animate 与美术源文件。人和 AI 共用 catalog.mjs 与 run.mjs。参数以 list 返回的 values 为准，省略时取首项。以下均为独立候选。

| 工厂 | 单项命令 | 证据与检查范围 |
|---|---|---|
| 角色 | `pnpm workbench run actor hero` | 重建 V5 编辑工程、图集和帧表，与定稿逐文件比较 |
| 角色四向 | `pnpm workbench run actor hero-four` | [主角 13 组动作及审片](../art/hero-four/README.md) |
| 装备 | `pnpm workbench run dress ember` | 同步侧身步态，原装、上装、全套对照 |
| 武器 | `pnpm workbench run weapon iron_sword` | 三段动作与剑尖轨迹，不结算伤害 |
| 技能 | `pnpm workbench run skill ice` | 法阵与爆发时间线，不模拟打断 |
| 场景 | `pnpm workbench run scene guild` | 公会、草丛、箱桶合成与图层锚点 |
| 地图 | `pnpm workbench run map balo` | 晨星镇三种布局的巡逻路径碰撞检查 |
| 任务 | `pnpm workbench run quest sword` | 出发整备的八种状态与提示 |
| 数值 | `pnpm workbench run balance iron_sword` | 三个等级下两把剑的三段伤害期望 |
| AI 验收仿真 | `pnpm workbench run arena 41` | 固定种子复跑两次，核对结果和全部状态帧，保留原始回放 |

## 动作数据

`pnpm -s workbench motions` 输出主角骨骼动作 JSON。导出不需先渲染。下方 export 是工作台审片页面。动作结构、复用限制和调试入口见[四向动作库](../art/hero-four/README.md)。

## 输出

- `pnpm -s workbench list` 返回目录，`pnpm -s workbench all` 依次运行九个默认实例，每项输出一行 JSON。单项失败时退出码非零，检查 ok 和 error。非法参数在创建运行前拒绝。
- `pnpm workbench serve` 在本机 5219 提供搜索、预览、拖动、换参重跑、历史与下载。服务一次接受一项生成。CLI 是独立进程。
- `pnpm -s workbench history` 查询回执，`pnpm -s workbench inspect <run-id>` 读取成功产物。每次运行保留独立目录，receipt.json 最后落盘。成功时另含 recipe.json 和 output.json。head 只记录提交号，不能复原未提交改动。
- `pnpm workbench export` 汇集各项最近成功版本为单文件 HTML，缺项拒绝。导出前核对九个 run 与本轮回执，失败重试不会覆盖旧版本。离线版只供预览与下载。
- 用 `node --test tests/unit/workbench.test.mjs` 检查目录和失败分支。启动本地服务后用 `node tools/workbench/check.mjs <离线HTML路径>` 检查 Chrome，额外生成一条烈焰特效记录。

## 副作用

在 .verify/workbench 下写候选和预览，读取本机 Git 提交号。服务只监听回环地址。不会写入正式游戏、存档或发布渠道。检查通过仅代表该行覆盖的范围，仍需人工审片。

## 允许依赖

index.mjs 负责 CLI 和 HTTP，ui.js 负责展示。run.mjs 负责运行与回执，art.mjs、labs.mjs 调用美术工具、地图数据、独立动画包与游戏公开入口。通用渲染适配器归 MZ Animate，游戏和动画包均不依赖工作台。新增工厂需登记参数、生成函数、预览与检查。

## 跨工厂候选验收

```mermaid
flowchart LR
  A[角色] --> D[衣装] --> W[武器]
  W --> S[近战时间轴]
  D --> S
  W --> B[数值]
  S --> R[仿真]
  B --> R
  R --> V[完整批次]
  V -->|activate| P[本地选中批次]
  P -->|snapshot| H[离线审片页]
```

- `pnpm workbench actors` 复核主角、米拉，采样断线骑士和野猪的既有骨骼，再生成长腿变体步态。用最后一条回执的 run 执行 `node tools/art/hero-four/foot-test.mjs .verify/workbench/<run>`。
- `pnpm workbench batch tools/workbench/production.json` 依次生产六个候选。每种工厂出现一次，requires 只能引用前序节点。边表示生产前置条件，技能 strike 读取衣装和武器选项。数值和对战按自己的输入执行，不自动导入新技能或改写游戏配置。
- 失败阻断下游。修复原因后 `pnpm workbench retry <batch-id>` 生成新记录。用 `pnpm workbench activate <完整批次ID>` 选中或切回历史批次，再用 `pnpm workbench snapshot` 导出。只切换本地候选，在线历史仍按运行时间显示，游戏存档与发布不变。
- `node tools/workbench/verify.mjs <输出目录> <完整批次ID>` 注入任务失败，检验下游阻断、重试和切回指定批次，随后执行仿真。会改变本地选中批次，使用独立输出目录。
- `pnpm workbench trials <新目录>` 输出 trials.json 和回放。复核采药、重复拾取、漏操作首个分歧、三种策略与三个种子的逐帧复跑，并在种子 43 对比敌人转攻后的撤退行为。全流程浏览器剧本与这组局部仿真分别记录。
