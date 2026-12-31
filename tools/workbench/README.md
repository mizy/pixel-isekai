# Pixel Studio 本地工作台

[总体架构图](../../docs/project/game-system-map.md) · [长期设计](../../docs/project/factory-workbench.md)

## 输入

在游戏根目录使用项目已安装的依赖、MZ Animate 与美术源文件。人和 AI 共用 catalog.mjs 与 run.mjs。参数以 list 返回的 values 为准，省略时取首项。以下均为独立候选。

| 工厂 | 单项命令 | 证据与检查范围 |
|---|---|---|
| 角色 | `pnpm workbench run actor hero` | 重建 V5 编辑工程、图集和帧表，与定稿逐文件比较 |
| 主角八向铁剑 | `pnpm workbench run actor hero-sword` | 正式骨骼与武器时间轴，横斩、反挑、蓄力下劈 |
| 角色八向 | `pnpm workbench run actor hero-four` | [主角 13 组动作及审片](../art/hero-four/README.md) |
| 装备 | `pnpm workbench run dress ember` | 同步侧身步态，原装、上装、全套对照 |
| 武器 | `pnpm workbench run weapon iron_sword` | 三段动作与剑尖轨迹，不结算伤害 |
| 技能 | `pnpm workbench run skill ice` | 法阵与爆发时间线，不模拟打断 |
| 场景 | `pnpm workbench run scene guild` | 公会、草丛、箱桶合成与图层锚点 |
| 地图 | `pnpm workbench run map balo` | 晨星镇三种布局的巡逻路径碰撞检查 |
| 任务 | `pnpm workbench run quest sword` | 出发整备的八种状态与提示 |
| 数值 | `pnpm workbench run balance iron_sword` | 三个等级下两把剑的三段伤害期望 |
| AI 验收仿真 | `pnpm workbench run arena 41` | 固定种子复跑两次，核对结果和全部状态帧，保留原始回放 |

## 动作数据

`pnpm -s workbench motions` 输出主角骨骼动作 JSON。导出不需先渲染。下方 export 是工作台审片页面。动作结构、复用限制和调试入口见[八向动作库](../art/hero-four/README.md)。

## 独立工厂页面

`pnpm workbench serve` 后从 [Pixel Studio](http://127.0.0.1:5219/) 进入。角色页按角色身份、其他页按配方在左侧列出本机 .verify/workbench 的所有成功资产，右侧列出生成记录和失败原因，角色页仅展示当前角色的记录。搜索支持名称和运行 ID。选择历史记录会把版本写入网址，如 `/actor#run-xxxx`。控件只改变当前预览，生成并检查会用选中的配方新建版本。

| 入口 | 实时操作 |
|---|---|
| /actor | 选择动作、点击放大方向、WASD 切换方向、八向主角实操 |
| /dress | 独立切换上装、下装和动作，与基础装并排试穿 |
| /weapon | 铁剑或学徒短剑按各自攻速采样，切换剑光、招式和方向 |
| /skill | 画布点击施放、半径调节或命中、挥空、中断对照 |
| /scene | 选择图层，点击移动，调整尺寸、夜色和复位 |
| /map | 三套布局、碰撞层及沿路径的巡逻位置 |
| /quest | 切换三项整备的八种持有状态，查看任务提示 |
| /balance | 分段与总计，切换期望、下限、上限 |
| /arena | 在保存的仿真坐标上切换镜头、缩放、轨迹和时间 |

候选工程提供骨骼、分件和状态数据。仅保存参数的记录使用工作区武器、怪物分件、场景纹理或地图碰撞规则重新绘制。旧版四向记录保留四向，缺少正面行走工程时复用最近一次主角正面工程。仿真页重绘已计算的对局，重跑使用生成按钮。工作台不读取预览帧序列，浏览器生成新版本时只保留源数据与验证结果。CLI 的 hero-four 另保留供独立分析脚本使用的逐帧文件。

## 角色动作试玩

`pnpm workbench serve` 后打开 [角色工厂](http://127.0.0.1:5219/actor) 或 [直接试玩](http://127.0.0.1:5219/actor#practice)。左侧每名角色只有一个条目。主角的基础动作、铁剑三连击、正面步态和足底锁定在中间的动作组菜单切换，右侧可选择该角色的历史版本。

```mermaid
flowchart LR
  A[角色身份] --> B[动作组和历史版本]
  B --> C[实时预览]
  B --> D[动作试玩]
  E[键盘与触控] --> D
  C --> F[同一套动作采样与分件绘制]
  D --> F
```

动作场只在浏览器画布内运行。WASD 移动，Shift 跑，J 连斩，K 跳跃，L 持续格挡。主角基础组额外接入当前铁剑动作。米拉和主角正面候选只有正面步态，足底锁定展示长腿侧向，怪物沿用四向。下拉菜单可点播单个动作。Esc 或返回预览会清理输入、退出动画循环并保留预览版本。动作场不创建游戏会话，不结算战斗、读写存档或加载地图。离线 HTML 也可操作。运行 `node tools/workbench/check-practice.mjs` 检查角色分组、版本切换、手动操作、触屏和退出。

## 输出

- `pnpm -s workbench list` 返回目录，`pnpm -s workbench all` 依次运行九个默认实例，每项输出一行 JSON。单项失败时退出码非零，检查 ok 和 error。非法参数在创建运行前拒绝。
- `pnpm workbench serve` 在本机 5219 提供搜索、预览、拖动、换参重跑、历史与下载。服务一次接受一项生成。CLI 是独立进程。
- `pnpm -s workbench history` 查询回执，`pnpm -s workbench inspect <run-id>` 读取成功产物。每次运行保留独立目录，receipt.json 最后落盘。成功时另含 recipe.json 和 output.json。head 只记录提交号，不能复原未提交改动。
- `pnpm workbench export` 汇集各项最近成功版本为单文件 HTML，缺项拒绝。导出前核对九个 run 与本轮回执，失败重试不会覆盖旧版本。离线版只供预览与下载。
- 用 `node --test tests/unit/workbench.test.mjs` 检查目录和失败分支。启动本地服务后用 `node tools/workbench/check.mjs <离线HTML路径>` 检查 Chrome，额外生成一条烈焰特效记录。

## 副作用

在 .verify/workbench 下写候选和预览，读取本机 Git 提交号。服务只监听回环地址。不会写入正式游戏、存档或发布渠道。检查通过仅代表该行覆盖的范围，仍需人工审片。

## 允许依赖

index.mjs 负责 CLI 和 HTTP，studio-server.mjs 装配本地与离线资源，live/ 负责实时绘制和页面操作。run.mjs 负责运行与回执，art.mjs、labs.mjs 调用美术工具、地图数据、独立动画包与游戏公开入口。通用渲染适配器归 MZ Animate，游戏和动画包均不依赖工作台。新增工厂需登记参数、生成函数、预览与检查。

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
