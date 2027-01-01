# 开发脚本与验证

在仓库根目录执行命令。

## 按阶段验收剧情

运行 `pnpm workbench`，从 Pixel Studio 顶栏进入[剧情验收](http://127.0.0.1:5219/review#opening)。`pnpm review` 也启动同一工作台。自定义端口沿用 `STUDIO_PORT`。从[吸入画布](http://127.0.0.1:5219/review#canvas)进入《二十枚铜币》，按 E 或轻触推进。断桥在[主线任务](http://127.0.0.1:5219/review#main)的[小满与断桥](http://127.0.0.1:5219/review#bridge)单独验收。刷新或点重来恢复当前起点，点返回或按 F2 重选阶段。

```mermaid
flowchart LR
  A[同一起点定义] --> B[临时存档与演出位置]
  B --> G[Studio 剧情验收]
  G --> C[隔离预演环境中的游戏与输入]
  B --> D[Node 逐帧模拟与按键]
  C --> E[人工验收画面和手感]
  D --> F[JSON 记录字幕、补桥、任务和金币]
```

| 命令 | 用途 |
|---|---|
| `pnpm review list` | 查询当前起点 ID 和操作提示 |
| `pnpm review run canvas auto` | 无界面推进序章演出及对话，直到公会自由行动 |
| `pnpm review run bridge 60 e 120` | 等待 60 帧，点按 E，再推进 120 帧。按住方向键 30 帧可写 `d:30` |
| `pnpm review check` | 检查所有起点、序章不自动补桥、主线补桥、开场顺序及关键主线交互 |
| `node tools/workbench/check-review.mjs` | 手动检查运行中的 Studio，覆盖两种 Chrome 模拟触屏、刷新重置与存档隔离 |

两条路径共用 [起点定义](../../tools/workbench/review-stages.js) 和内存槽位。主线起点按任务预置必要物品和状态，不读取玩家存档，不代表前序任务已通过。无界面模拟每秒 60 步，单次上限 600 秒。`auto` 处理落镇演出和当前对话，进入自由行动即停。普通推送不启动这些验收命令。

## 其他开发命令

```bash
pnpm assets                  # 程序化回退素材（不触碰 public/assets/ai/）
pnpm ai-modern:generate      # 豆包重出第一幕 key art（原始图 .verify/ai-modern/；额度耗尽报错、不自动走付费兜底）
pnpm ai-modern:build         # 1920×1080 key art + 手机/画布/窗特写裁切 + modern-manifest.json
node scripts/ai-art/generate.mjs --only hero-civil --asset walk|faces   # 现代装主角表（豆包）
pnpm ai-art:build -- --only hero-civil   # 重切 hero-civil 精灵表/头像（需 .verify/ai-art/raw）
pnpm ai-art:generate / pnpm ai-art:build / pnpm ai-env:generate / pnpm ai-env:build  # 历史角色/环境管线
pnpm typecheck && pnpm build
pnpm preview --port 5184 --strictPort
pnpm playtest                # node scripts/playtest.mjs http://localhost:5184
node tests/e2e/valley-terrain.mjs # P1 第二页真实 atlas/canvas 区块研发验收，非玩家入口
node scripts/ai-art/generate.mjs --only hero,hero-civil --asset actions  # v1.6 动作表（豆包）
pnpm ai-art:build -- --only hero,hero-civil                              # 切片动作表 + 行走表/头像
```

回归依赖本机 Chrome 和项目内的 playwright-core。`scripts/playtest-v17.mjs` 使用隔离槽位覆盖交易、支线、存档异常、地图分块与碰撞。回归中使用测试夹具，正常输入 E2E 独立验收。

`scripts/playtest.mjs` 覆盖：标题（v1.2 菜单 + v1.6 动作表加载）→ 新游戏/槽位（v8 存档默认字段）→ 现代幕 key art/热点/手机相机特写/便签/窗/画布/转场（或跳过回放卡）→ 落镇冲锋衣（J/K 拦截、0 金币、0 药水、无剑无魔法）→ 罗兰/世界边缘劝回 → 米拉登记预支 20 → 格伦买剑（J 解锁）→ 莉莉买衣（换装、0 金币、冲锋衣入包）→ 露娜学火球（K 解锁）→ 米拉接清剿 + 试用药 → 首次击杀/17 秒刷新 → 3 杀尾款 → **v1.6 自动锁定/3 段连击/跳斩/火球自动瞄准** → 地牢入口 → 艾拉 → 技能点/像素改写 → **技能页 3 槽切换与技能升级数值** → 两处据点 → reload → 加固/补给 → 地牢/哥布林王三阶段/镇子定稿 → 行囊/卷轴/**装备页购买与换装**/商店/暂停/帮助/音效/药水/采药 → 存档导出/非法导入/v1 旧档迁移（推导 v5 武器/旧形象/技能槽）/合法导入/删除/读取 → 终章（8:47 惊醒）→ 通关画面 → 后日谈（传送门、河谷往返、北桥修复、渡口选择与守卫）→ reload → 触屏 844×390（8 键布局/紧凑 HUD/触屏跳斩/跳过回放卡/对话隐藏控件）。报告：`.shots/playtest-v17-report.json`、`.verify/v17-playtest-report.json`、`.verify/v17-exported-save-slot1.json`；截图 `.shots/v17-*.png`。

## 架构约束与夹具

| 命令 | 判定对象 | 失败含义 |
| --- | --- | --- |
| `pnpm test:fixtures` | 临时工程和运行轨迹正反例 | 检查器误判、漏判或行为断言未识别错误字段 |
| `pnpm check:architecture` | Git 已跟踪和未忽略的新代码、目录树、模块文档、依赖白名单 | 逐项打印规则、路径、行号或依赖链。旧代码同样受检 |
| `pnpm test:contracts` | application、combat、memory、compute 真实入口和集成适配器 | PENDING 表示尚无入口，CONTRACT 表示适配器缺失或行为不符，均返回非零 |
| `pnpm test` 或 `pnpm test:architecture` | 上述三项和 typecheck | 全部运行，任一失败返回非零。PR 与 main 推送的 Architecture 工作流逐项运行 |

### 构建和离线工具

- `pnpm check:content` 运行 scripts/verify 中的玩法数据、跨表引用与发布资源校验。此项同时接入 `pnpm test` 和 `pnpm build`。构建时 scripts/build/offline.ts 负责生成同版本预缓存清单，排除目录占位文件。
- `pnpm check:delivery` 分别核对 135 个运行时末级目录的产物和 21 个支持目录的代码。后者包括 10 个离线工具目录、5 个构建验证目录和 6 个测试目录。目录检查只证明存在执行文件，行为由单元测试、集成测试和独立浏览器命令验证。
- `tests/e2e` 使用生产网页检查真实后端、设备恢复和离线更新。`tests/visual` 从浏览器公开 GPU 接口记录光照通道是否真正提交。强制火花管线拒绝编译时，主场景必须保持 WebGPU 并得到相同战斗结果。
- [三视图局部重绘与图集烘焙](../art/ai-pipeline.md#三视图局部重绘与图集烘焙) 说明如何调用 tools 中的骨骼、动画、图像和图集工具。

### 静态边界

- 以仓库根目录运行。代码按物理行计数，注释和空行均计入，行尾换行不额外增加一行。第 500 行允许，第 501 行失败。文档、资源、依赖与构建产物不参与。不得在扫描中排除历史超长代码。
- 每个源码领域以 `src/<领域>/index.ts` 暴露能力。领域内可相对导入内部实现，外部只能使用公开入口。禁止同名平铺文件抢占解析、跨域转导出、跨域内部路径、循环依赖和不透明的动态加载。只有 main.ts 和 sw.js 作为平台入口允许保留在源码根部。main.ts 只接入 application。
- 规则依据 TypeScript 解析静态导入、类型导入、转导出、字面量动态导入和 require。白名单表示可直接引用的源码领域，调用能力可以经 application 注入。模块目录变更同时更新 [模块协议](modules/README.md)、[架构目录树](architecture.md) 和 scripts/architecture/domains.mjs。
- 结构检查覆盖业务类、常见可变全局、直接或简单别名写入、发布接口泄漏、事件字段可写等模式。自定义类只接受 application 私有构造、静态只读实例、无继承的内部资源形式。第三方对象允许调用。静态语法检查无法证明所有别名、闭包、深层只读和副作用安全，仍需类型检查、真实行为测试及所有权评审。

### 行为协议接入

[行为夹具](../../tests/architecture/fixtures/contracts.mjs) 为每个场景定义可观察结果。每个领域对应 `tests/integration/<领域>.contract.mjs`，导出 `async function run(scenario)`，从实际领域公开入口驱动一份隔离实例，返回观测记录，finally 销毁。适配器可使用测试设备或确定性时间源，禁止导入期望表构造结果。Node 22 下可用项目已有 Vite 的 ssrLoadModule 加载 TS 入口。真实 WebGPU 仍需浏览器验收。

- combat 从 100 HP 和 10 点伤害开始，检查提交后通知、被拒绝和取消、重复候选、跨场景、兼容 onFireHit/offFireHit、退订销毁以及无订阅时结算。观察者只能订阅。
- memory 用小容量池强制复用、耗尽和作用域重置，检查对齐、越界、代次及未完成提交的租期。
- compute 注入可控完成顺序，检查迟到、溢出、取消、设备丢失、脏区间、常驻粒子和任务环。CPU 补算只提交一次。
- application 以满包制作、重复领奖、暂停、关闭表现、多步追赶验证一致性。对相同输入与种子比较伤害、掉落和任务结果。

夹具自测只验证规则与断言。所有实际入口和适配器通过之前，禁止宣称运行时合格。合入还须执行架构规范中的浏览器、存档、网络、性能和降级验收。工作流报告失败，是否阻止 GitHub 合并取决于仓库分支保护的必需检查配置。

### 基础运行时实测

- `pnpm test:runtime` 使用 Vite 加载真实入口，自动发现 tests/unit 和 tests/integration 下全部 *.test.mjs，覆盖主线与剧情存档、技能阶段、世界时间、对话取消与重入、库存事务、无 DOM 地图查询、怪物与弹道所有权、失效命令、程序化选帧、两种场景转换、内容依赖、固定时钟、回滚、重入、设备失效、资源回收和内存布局。此项纳入 pnpm test。
- `pnpm test:webgpu` 使用本机 Chrome 和临时本地服务，验证实际 Worker 消息、取消、背压及 WebGPU 计算。GPU 测试以 100003 个元素执行两轮累加，包含非完整工作组，最终只回读一次逐项比对。无可用设备时失败。此项需在有 WebGPU 的机器上单独执行。

### 浏览器与性能

先运行 `pnpm build`。以下命令使用独立 Chrome 配置，不读取日常浏览器标签和存档。

| 命令 | 核验内容 |
| --- | --- |
| `pnpm test:offline` | 本机子路径生产预览，检查升级接管、同域缓存隔离、断网重载和存档一致性 |
| `pnpm test:renderer` | 启动本地生产预览。实际渲染器标记、主世界和地牢往返、单次命中、WGSL 冲击波编译、64 实例绘制、设备丢失、无适配器、拒绝旧参数切换后端、手动重试、离线重载和存档逐字比对 |
| `pnpm test:webgpu` | 除上述 Worker 和常驻缓冲用例，运行 `tests/performance/candidates.mjs`。批量生成投射物候选位图，逐字比较 CPU 与 GPU，再用连续接触时间检查漏判 |
| `pnpm preview --port 5184 --strictPort` | 保持本机服务运行，供下列独立试玩脚本使用 |
| `pnpm playtest http://127.0.0.1:5184` | 标题至后日谈、三槽存档、锻造与触屏。检查报告的 failed、failedChecks、consoleErrors、pageErrors 和 networkErrors |
| `node scripts/playtest-portrait.mjs http://127.0.0.1:5184` | 横竖屏切换、当前可见世界画布与 HUD 对齐、摇杆、地牢、暂停和继续 |
| `node scripts/playtest-motion.mjs http://127.0.0.1:5184` | 拦截 Canvas drawImage 验证角色动画、背面行走、立绘和服装换色。两后端共享的图集采样另由 test:runtime 验证 |
| `node scripts/playtest-paving.mjs http://127.0.0.1:5184` 和 `node scripts/playtest-lanes.mjs http://127.0.0.1:5184` | 铺装及降级、区块缓存、街道与 NPC 路线 |

离线比对先正常返回标题再记录存档，避免把离开游戏时自动保存的更新时间误认为进度变动。桌面浏览器模拟移动视口不覆盖 Android 真机 GPU 驱动、温度和续航。

### 常驻粒子与计时状态

`pnpm test:webgpu` 同时运行 [常驻基准](../../tests/performance/resident.mjs)。在同一浏览器比较 44、4097 和 100003 个实例，预热 4 步后测量 24 步。粒子使用实际萤火虫内核，计时为数值完全可比较的合成负载。计时区间内只提交计算，结果保留在 GPU，区间外单次回读检查计时全量、真实粒子范围的像素和透明度、全部实例的尺寸与调色板。报告的队列 P95 包含提交和等待完成，不代表纯着色器耗时。记录设备、每步传输量、缓冲大小和释放后复用结果。不得把单机结果当成跨设备阈值。

`pnpm check:delivery` 在内存中执行网页和 Worker 生产构建，按 src 末级目录汇总实际保留的模块代码。空目录、只有声明或被打包器完全移除的目录使本项检查失败。检查不能证明代码已在特定设备执行，仍需浏览器验收。

[批量弹道回归](../../tests/performance/forecast.mjs) 将 700 枚弹道对 800 个目标的结果逐项和原 CPU 网格核对，覆盖有效移动、换对象、超范围、换场与超期。游戏入口回归用 740 对 740 触发真实批量路径，同时检查所用设备与 Pixi 设备相同。

### WebGPU 稳定性与设备丢失回退

已有当前版本的生产构建时，运行 `pnpm test:stability`。脚本用本机随机端口启动 Vite preview，使用独立的无头 Chrome、960 × 540 视口和 DPR 1。默认预热两批，测量三批，84 秒开始超时清理，88 秒强制结束。可用 `STABILITY_BATCHES=6 node tests/performance/stability.mjs` 延长观察，最少三批，每增加一批增加 12 秒预算。脚本输出一行 JSON，只有 `ok: true` 时退出码为零。

- 每批在主世界移动相机，触发一次火球命中，检查冲击波管线绘制与 64 实例火花，再进入地牢并返回相同世界位置。返场等待 24 帧和已提交队列完成后采样。每批至少需要 20 个 CPU 帧样本。`cpuP95Ms` 按同一动画帧时间戳累加主线程 requestAnimationFrame 回调的同步耗时，取最近秩 P95。包含探针开销和同步等待，不含帧间空闲、异步 GPU 完成与 Worker 耗时。仅供同机对照。
- `buffers`、`textures` 从页面启动起累计，包含预热。页面主线程按对象身份去重记录 GPUDevice 创建的资源数 `created` 和显式调用 destroy 的资源数 `destroyed`。`live` 为两者之差，`peak` 为截至该批的最高值。第一测量批建立返场基线，后续任一类型的返场值高于上一批即判失败。遇到增长应复查延迟加载、缓存和释放时机。统计不涵盖隐式回收、交换链、驱动内部资源或实际显存字节，平台期不能证明显存无泄漏。
- 先销毁原设备，检查同一局在新设备上重建。再销毁替代设备，检查清空画布并暂停，手动重试 WebGPU 后回到同一主世界并验证移动。该步骤模拟主动销毁，未覆盖物理设备故障。页面异常、控制台警告或错误、GPU 未捕获错误、请求失败或 HTTP 400 及以上均使验收失败。

`node --test tests/integration/stability.test.mjs` 仅验证报告判定和统计逻辑。浏览器结果需另行实测。

### 实测数据的离线诊断

运行生产构建后，在仓库根目录执行以下命令。报告使用本机日志，不连接游戏服务。为避免覆盖手工记录，输出文件须使用尚未占用的新名称。

```bash
mkdir -p .verify
pnpm test:renderer
pnpm test:webgpu > .verify/webgpu.log
STABILITY_BATCHES=8 pnpm test:stability > .verify/stability.log
node tools/visualizations/cli.mjs -o .verify/diagnostics.html \
  .verify/renderer-contact.json .verify/renderer-dense.json \
  .verify/stability.log .verify/webgpu.log
```

也可追加完整试玩产生的 `.verify/v17-playtest-report.json`。inspector 仅读取快照的公开字段，profiler 汇总测量值，benchmarks 复用固定序列并核对负载规模，visualizations 把数据写入可离线浏览的 HTML。命中和高密度弹幕各采一帧。光照计数为浏览器到采样时已观测的累计绘制次数，候选点只表示最近一次 CPU 扫掠访问过的目标，最多展示 64 个。候选为空不代表场上没有角色。工具不会把缺失的测量值写成零。

帧报告由应用 diagnostics() 和渲染器采样共同生成。`tools/profiler/index.mjs` 的 profileFrame 接受原帧及带 droppedSteps 或 forecast 的帧。前者记录本局丢弃的完整模拟步，后者按 [combat 的 usage 协议](modules/combat.md) 展示三槽用量。设备重连后本局峰值可高于当前分配数。存在 forecast 时，inFlight 必须与 occupied 是否非零一致。非整数、越界、缺少子字段或未知字段都会使离线转换失败。转换只读入报告，visualizations 负责输出新 HTML，无需访问游戏实例。

`tools/maps/town-routes.mjs` 的 checkTownRoutes 使用与游戏相同的地图和路标，沿每段以不大于一个像素的间距检查半径 4 的通行性。三种布局共 42 段，另有缺失出生点和途中碰撞的负例。

### 骨骼工坊与角色包

`pnpm test:studio` 使用桌面 Chrome 和实际 WebGPU 设备，验证旧参数仍使用 WebGPU 及无设备提示。开发态检查编辑器交互、CLI、分件重导、完整角色包、NPC 同名动作、不同格号的实际像素与销毁。三视图矩阵逐帧读取 alpha 并核对世界挂点。生产游戏回归另用 `pnpm build`、`pnpm test:web-art` 和 `pnpm test:renderer`。参见[工坊手册](../art/rig-studio.md)。

完整工坊验收再用 CLI 角色包中的 `actor-rig.json` 和自定义分件 PNG 启动两套实测。独立场景只登记实时骨架，逐帧核查灯柄、掌心、同名动作与逐人取消。完整游戏场景在测试服务器借用两个现有出生点，分别通过默认网址和含旧参数的网址使用 WebGPU 进入晨星镇。检查 `.verify/studio/run-*/report.json` 中的 live、town、matrix 和 issues，检查同目录的 town-webgpu.png 与 town-canvas.png。临时映射仅存于验收服务，不修改生产入口、地图或用户存档。

## 网页发布复验

沿用[提交与 Pages 发布检查](release-gate.md)。两份 HTML 都带有 `meta[name=pixel-build]`，生产构建从 GitHub Actions 取得提交 SHA。先确认本地提交检查、远端构建和部署全部成功，再用新建的 Chrome 临时上下文检查线上页面。

完整试玩的游戏逻辑尺寸为 480×270。日常提交和推送只做[变更文件快检](release-gate.md)，完整测试与构建单独运行。质量验收时手动运行 `sh scripts/architecture/push.sh HEAD --playtest`，在本地使用 3 倍桌面画面和 844×390、568×320 触屏模拟。触屏在标题、存档、序章和暂停验证画布输入，在进镇后检查按键边界、技能图标、冷却和行囊开关。需要复验 2 倍桌面画面及逐张截图日志时可运行 `GITHUB_ACTIONS=true pnpm playtest http://127.0.0.1:5184/pixel-isekai/`。此兼容选项只影响试玩工具，Pages 不再运行试玩。

```bash
pnpm test:pages https://mizy.github.io/pixel-isekai/ "$(git rev-parse HEAD)"
```

本地预览使用相同路径布局，非 CI 本地构建可省略提交号。脚本不使用调试接口或请求替换。它从标题新建存档，经过序章、进镇、移动、行囊和暂停，导航到工坊，加载举灯动作并切换实时骨骼和烘焙图集，下载角色包，检查已缓存的游戏没有抢占工坊入口。再用带旧参数的网址通过 WebGPU 继续原存档，核对移动、试播和关闭。报告、画面和导出包写入 `.verify/pages/run-*/`。独立的 `pnpm test:studio` 验证制作、绑定和接入游戏全过程。性能数据仅代表实测浏览器与设备。

## 全角色与环境动画验证

运行 `pnpm test` 检查端口读写、直接传递会话、跨域写入、应用层绘制和生命周期。运行 `pnpm build` 后用 `pnpm test:renderer` 检查真实怪物帧上传、装饰周期、静止时间、水草和缓存释放。用 `pnpm test:web-art` 核对 752 格与对话手势，用 `pnpm test:studio` 核对 16 组素材导入。

运行 `node tests/e2e/living-pages.mjs` 在临时 Vite 服务和独立 Chrome 上验证触屏补绘、实际碰撞、家园、洞穴、夜商、秘径、装备与跨夜定稿，结果在 `.verify/living.json` 和 `.shots/pages-*.png`。场景定位、时钟、资源和战斗条件使用本地预览夹具，交互采用触屏和键盘。主线脚本也使用传送、回血和关卡辅助。

### v1.15.1 整合回归

先运行 `pnpm test` 和 `pnpm build`。再用 `node tests/e2e/foundation.mjs` 和 `node tests/e2e/living-pages.mjs` 在正式构建的独立 Chrome 预览中检查基础玩法和补绘。街道往返先通过交互完成断桥。两条路线的等待上界按距离和初始步速 24 像素每秒计算，保持原落点、碰撞、缓存和对白断言。

`tests/integration/gameplay-presets.test.mjs` 对照真实与替换的表现预设，检查命中时刻和次数。run-replacement 覆盖旧场景订阅与只读弹道，forecast-backend 和 forecast-lease 覆盖释放异常、逆序完成、三组槽位及满槽拒绝。桌面降速和触屏模拟单独记录，真机与独立验收仍需单独取证。

### v1.15.2 场景与跨版本复核

运行 `node --test tests/integration/{flight,run-replacement,monster-ownership,streaming}.test.mjs` 检查继承与批内坏行、双展示读者、当前成员、跨场命令、故障提示、读档首步、远距巡逻及跨帧快照。再运行完整验证。正式构建使用 `GITHUB_SHA=$(git rev-parse HEAD) pnpm build`。用相同输入和种子分开比较 v6 和 v7 来源三槽的即时保存、重载、下一步，以及 0、1、60、180、600 步时的行为流、位置和结算。保留版本字段和原始差异。

### v1.15.3 换局与读档

运行 `node --test tests/integration/{scene-lifetime,run-replacement,import-lifetime,streaming,forecast-lease,owned-loadouts}.test.mjs`。检查保留的弹道和地牢命令、同一步内切场、序章双读者、清理抛错与重入、迟到设备回调、尾迹遮挡。对照 v1.15.0 分开记录文件导入、实际落点、重载和首步，覆盖三槽、v6/v7、空记录和阻挡坐标。正式 Chrome 另测四个正向和四个斜向的遮挡，并在相同模拟步和相同输入下比较预热后分配、堆、上传和帧耗时。保留未对齐的原始结果。

### v1.15.5 取消、换场与密集预测

运行 `node --test tests/integration/reentrant-boundaries.test.mjs` 复核取消中推进、事件构造中换场、订阅中销毁及退订抛错、行池跨代、热区双读者和五步追帧。运行完整 `pnpm test` 和生产构建后，在隔离 Chrome 重复运行 `pnpm test:renderer`。原生帧的 740×740 检查仍限 8 秒，需看到真实回读和采纳。另查新局、读档和往返地牢后同步命中一次的 HP、订阅与绘制，首帧前再次离开不得显示旧命中。按上文用本次生成的两份帧快照重建诊断。

### v1.15.6 场景切换

运行 `node --test tests/integration/{scene-commit,skill-phases}.test.mjs` 及完整 `pnpm test`。正式构建按上文验证主线、基础玩法、补绘、地牢往返、存档和工坊。记录环境、正常游戏操作与实际结果，单列模拟环境和未覆盖设备。

### v1.15.7 河谷与场景合流

运行 `pnpm test` 检查 v1–v7 旧档和 v8 区域数据、河谷指令的场景代次、地形替换与展示快照。用 `pnpm build` 生成生产包，启动本地预览后运行 `pnpm playtest <预览地址>` 和 `node tests/e2e/prologue-onboarding.mjs <预览地址>`。另运行 `node tests/e2e/valley-terrain.mjs` 检查真实地形与小地图，运行 `node tests/e2e/foundation.mjs`、`node tests/e2e/living-pages.mjs` 复查基础操作和补绘。

### 精英长枪掉落与换装

`pnpm build` 后运行 `node tests/e2e/elite-spears.mjs`。使用隔离的 Chrome 桌面和触屏模拟上下文，以本地夹具定位普通怪和精英，核对重复结算保护、两件词条长枪比较、实际按键和触屏换装、读档与桌面攻击命中。截图保存在 `.verify/elite-spears/`。这组专项检查不衡量自然探索耗时和掉率体验。

### 角色与装备

先运行 `pnpm build`，依次执行下列手机横屏场景。第一条命令从空槽跳过序章，触屏登记、买短剑与冒险装、学火球、领委托、修桥，保留这时的测试档。后两条命令各自在新浏览器环境通过标题导入同一个档，分别以普攻、火球完成清剿。两条路线均实走农田，打四只史莱姆，打造银鬃衣裤，保存单件与两件配装并切换，再刷新继续。对照成长记录、预览、费用、材质、技能槽和随机位置。寻路仅观察地图，移动与战斗使用触控。

```sh
node tests/e2e/character-journey.mjs 844
node tests/e2e/character-journey.mjs 844 .verify/journey/844-start.json --boss
node tests/e2e/character-journey.mjs 568 .verify/journey/844-start.json --fire --boss
```

`--boss` 在继续游戏后从农田走到史莱姆王，短剑击败满血首领，换上掉落的拳套并重铸。还有可提高的词条时用首领印记淬炼一项。等原首领自然复活，以同一副拳套再战，然后重载核对新旧两个编号、实际穿戴、衣裤、画笔、技能与成长。两战之间不读档、不改血量。脚本只核对一次抽取的有效范围和其余词条保持不变，出装不要求特定词条或固定增幅。

`.verify/journey/` 保存过程截图与逐段记录。`tests/e2e/practice-growth.mjs` 单独控制目标血量与经验，检查空挥、实击和升级提示，并在二级配置月牙斩后用触屏验证收起武器、取消、整套穿戴与读回。`tests/e2e/reforge.mjs` 以受控同名装备在新环境导入原档重做同一操作。`tests/e2e/weapon-deeds.mjs` 使用受控首领血量和起手条件，覆盖两枪独立留名。`tests/e2e/clothing.mjs` 检查散件、套装、卸下及外观。`node tests/e2e/kit.mjs --phone` 检查预伤后的首领掉落和复战。静态上界与适用范围见[数值报告](pixel-balance-engine.md#角色与装备-v2)。

云端实机验证可明确提供官方 Chromium 可执行路径 `PIXEL_VERIFY_BROWSER`，仅在需要时设 `PIXEL_VERIFY_VULKAN=1` 与合理的 `PIXEL_VERIFY_SCREENSHOT_TIMEOUT_MS`（30–180 秒范围）。默认安装的 Chrome、原全部断言、游戏逻辑及默认等待不变；不得以此跳过检查或规避权限限制。
