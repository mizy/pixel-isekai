# Pixel Studio 本地工作台

[总体架构图](../../docs/project/game-system-map.md) · [长期设计](../../docs/project/factory-workbench.md)

[Dot 独立工作树预览、数据格式与正反例](submissions.md) · 地图生产与审核见[地图工厂 V1–V6](../maps/README.md)。

## 演出工厂

运行 `pnpm workbench serve`，从首页打开 [演出工厂](http://127.0.0.1:5219/cinema)。在左侧演出列表点「落入晨星镇」或[「格伦授剑」](http://127.0.0.1:5219/cinema#lesson)，展开下一级分镜。点击分镜，右侧预览暂停并定位到该镜的起始帧。播放时左侧高亮跟随当前分镜，再点演出标题可收起。按空格播放或暂停，左右键逐帧，支持 0.25 至 2 倍速和单段循环。点「放大动作」用同一组分件检查手、膝和鞋底接触，再切回实景。工厂用本机独立预演页面加载 WebGPU 游戏，自动演示补桥与跟随，不打开存档槽。实景需要支持 WebGPU 的浏览器。这个入口只供本地审片，不参与九类候选资产批量生成或离线打包。

落地、公会和授剑共用侧身分件。修改图集后按[演出动作接入与验收](../../.agents/skills/mz-animate/references/cinematics.md)重建三份轨道。指定输出目录可先生成候选，省略时会覆盖对应游戏轨道。工厂读取游戏当前接入的轨道。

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

`pnpm workbench serve` 后从 [Pixel Studio](http://127.0.0.1:5219/) 进入。左侧分类树按资产聚合，右侧实时绘制选中项。角色按身份去重。可搜索分类、名称和运行 ID，在画布下展开「版本与资料」切换历史记录，如 `/actor#run-xxxx`。网页仅读取已有资产，独立候选随清单刷新。

| 入口 | 实时操作 |
|---|---|
| /actor | 主角、城镇居民、普通魔物、精英和首领。按身份合并头像、游戏动作与已有工程。主角与居民八向，居民斜向用侧身分件，米拉支持三人同框。魔物按骨架提供四向或八向 |
| /dress | 游戏时装、上装、下装和试穿组合。单件保留另一部位，默认八向同步播放。预留时装只展示说明 |
| /weapon | 按武器表分类，使用各自攻速和三段时序，切换方向和招式。剑类可切换主角和居民 |
| /skill | 主动技能切换施放和时间轴，支持朝向、命中、挥空、中断。已有特效工程支持点击施放和判定对照 |
| /scene | 四个正式室内与角色动作。建筑和环境物件，点击移动、缩放、调节夜色和复位 |
| /map | 地图审核，/map#assets 查看探索点实景与碰撞范围，已有巡逻工程支持三套布局 |
| /quest | 支线按阶段跳转、分支与复位。主线各阶段的游戏指引和条件切换，已有整备工程支持八种持有状态 |
| /balance | 武器基础攻击和三段命中时序，已有对照工程支持期望、下限、上限 |
| /arena | 角色受击体高度与投影，已有对局支持镜头、缩放、轨迹和时间 |

```mermaid
flowchart LR
  G[游戏公开入口] --> D[正式目录]
  E[建筑和物件目录] --> D
  D --> L[按工厂和身份聚合]
  H[本地工程记录] --> L
  L --> V[实时画布和控制器]
  V --> A[角色独立动作场]
```

正式目录从游戏定义中读取，浏览时无需先执行生产命令。添加游戏资产或变更定义后重启服务，让前端包和素材清单同步更新。离线 HTML 是导出时的快照。装备按游戏模板收录，不读取玩家存档里的强化、词条与副本实例。试穿组合沿用旧工程配色名称。

候选工程提供骨骼、分件和状态数据。仅保存参数的记录使用工作区武器、怪物分件、场景纹理或地图碰撞规则重新绘制。旧版四向记录保留四向，缺少正面行走工程时复用最近一次主角正面工程。仿真页重绘已计算的对局，重跑使用 CLI。工作台不读取预览帧序列。CLI 的 hero-four 另保留供独立分析脚本使用的逐帧文件。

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

动作场只在浏览器画布内运行。主角 WASD 默认跑步，按住 Shift 慢走，J 连斩，K 跳跃，L 持续格挡。主角基础组额外接入当前铁剑动作。米拉和主角正面候选只有正面步态，足底锁定展示长腿侧向，怪物沿用四向。下拉菜单可点播单个动作。Esc 或返回预览会清理输入、退出动画循环并保留预览版本。动作场不创建游戏会话，不结算战斗、读写存档或加载地图。离线 HTML 也可操作。运行 `node tools/workbench/check-practice.mjs` 检查角色分组、版本切换、手动操作、触屏和退出。

## 输出

- `pnpm -s workbench list` 返回目录，`pnpm -s workbench all` 依次运行九个默认实例，每项输出一行 JSON。单项失败时退出码非零，检查 ok 和 error。非法参数在创建运行前拒绝。
- `pnpm workbench serve` 在本机 5219 提供搜索、预览、拖动、历史与下载。CLI 是独立进程。
- `pnpm -s workbench history` 查询回执，`pnpm -s workbench inspect <run-id>` 读取成功产物。每次运行保留独立目录，receipt.json 最后落盘。成功时另含 recipe.json 和 output.json。head 只记录提交号，不能复原未提交改动。
- `pnpm workbench export` 汇集各项最近成功版本为单文件 HTML，缺项拒绝。导出前核对九个 run 与本轮回执，失败重试不会覆盖旧版本。离线版只供预览与下载。
- 用 `node --test tests/unit/workbench.test.mjs` 检查目录和失败分支。启动本地服务后用 `node tools/workbench/check.mjs <离线HTML路径>` 检查 Chrome，核对只读请求、历史记录、八向试穿和窄屏布局。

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
