# MZ Animate · AI 2D 动画制作架构

状态为目标设计。首版在《像素尽头》的[独立工具](../README.md) 内独立实现，供[美术工厂](../../../.agents/skills/pixel-art-factory/SKILL.md)调用。面向用户的成果是能重新打开、修改、复用并播放的动画。图中虚线代表可选或后续能力。验收记录应单列实际支持范围。

## 1. 系统边界

```mermaid
flowchart TB
  Factory[游戏美术工厂] --> Agent[AI Agent]
  Agent --> Skill[Skill 制作流程与验收配方]
  Skill --> CLI[无界面 CLI]
  Artist[动画师] --> Studio[Web 工作台]
  CLI --> SDK[统一命令与查询 SDK]
  Studio --> Ops[下载带基础版本的操作批次]
  Ops -->|apply| CLI
  MCP[MCP 适配器] -.-> SDK
  SDK --> Project[工程命令处理与版本校验]
  Project --> Store[(工程存储与版本快照)]
  Project --> View[只读工程快照]
  View --> Core[姿势与网格采样器]
  Core --> Render[统一渲染器]
  Render --> Review[量化检查与审片]
  Review --> Agent
  Render --> Studio
  View --> Export[交付适配器]
  Review --> Export
  Render --> Export
  Export --> Package[工程包 / 运行时包 / 图集 / 视频]
  Package --> Factory
  Package -.-> Avatar[数字人应用]
  Package -.-> Movie[动画宣传片]
```

美术工厂拥有角色身份、世界观、授权素材、装备定义、战斗命中时机和正式入库决定。Skill 选择制作步骤和修正策略。工程模块独占工程变更，存储层只负责读写和原子替换。工作台持有选区、视角和播放游标。导出器仅写新产物，运行时只读交付包。游戏、CAH、模型供应商均不得成为动画核心的依赖。

## 2. 输入分流与生产闭环

```mermaid
flowchart TD
  Request[用途 / 尺寸 / 朝向 / 动作 / 时长] --> Inspect[检查来源、透明度、坐标与完整性]
  Parts[透明分件 PNG 或分件图集] --> Inspect
  Design[单张设计稿或多视图] --> Inspect
  PSD[分层 PSD] -.-> Inspect
  Inspect --> Ready{目标动作所需分件齐全吗}
  Ready -->|缺件| List[输出缺件、遮挡、补绘区域和依据]
  List -.-> Draw[经授权的拆图与补绘适配器]
  Draw -.-> Inspect
  Ready -->|齐全| Map[语义部件映射与模板选择]
  Map --> Bind[骨架 / 插槽 / 网格 / 权重]
  Bind --> Pose[极限姿势与静态检查]
  Pose --> Motion[动作关键帧、约束、换图与形变]
  Motion --> Preview[渲染原尺寸、放大图、慢放和关键帧表]
  Preview --> QA{机器检查与视觉审片}
  QA -->|通过| Deliver[固定修订并导出]
  QA -->|可修正| Budget{还有预算且有改善吗}
  Budget -->|有| Edit[按问题位置提交局部修改]
  Edit --> Pose
  Budget -->|无| Stop[保留最佳候选和问题清单]
  QA -->|缺素材| List
```

分件清单描述图层 ID、相对图片路径、原画偏移、枢轴、父骨骼、方向、遮挡顺序和授权来源。无坐标图集先索取或推断切片框，低置信度标记待校正。单张立绘可先做可见区域的小幅形变，缺少背面、手掌或关节遮挡区时返回 needs_assets。禁止用整图扭曲冒充关节运动。参考视频和自然语言先转成姿势、节奏与事件约束，后续由独立适配器实现。

## 3. 动画核心与播放顺序

```mermaid
flowchart LR
  Time[固定时基与动作相位] --> Keys[曲线插值与动作混合]
  Params[表情、视线、口型参数] --> Keys
  Keys --> Retarget[语义骨架与体型重定向]
  Retarget --> FK[父子变换 FK]
  FK --> IK[双骨 IK / 脚底锁定 / 握持约束]
  IK --> Physical[可选弹簧、惯性与碰撞]
  Physical --> Bones[最终骨骼矩阵]
  Keys --> Shape[局部 FFD 与角度修正]
  Shape --> Skin[网格蒙皮]
  Bones --> Skin
  Bones --> Sockets[剑尖、握点、脚点轨迹]
  Skin --> Slots[皮肤、插槽、替换图与层序]
  Slots --> Frame[帧绘制列表]
  Frame --> Canvas[编辑器和离线渲染]
  Frame --> Runtime[轻量播放器]
```

- 统一像素坐标，右为正 X，下为正 Y，角度为顺时针度数。工程记录基准画布、脚点、整数时基、采样率和循环区间。用户输入秒数在入口量化一次。循环用左闭右开区间，接触时刻可精确采样。
- 骨骼按拓扑排序求解，检测环、无效引用和不可达 IK 目标。双手持剑由主手确定武器，副手跟随第二握点，避免循环求解。换武器复用动作类别并复测距离。
- 蒙皮按绑定逆矩阵和当前矩阵计算。每顶点权重非负且和为 1。FFD 在绑定局部空间叠加，替换图须有兼容网格或独立绑定。超过可见透视范围切换局部补绘。逐帧检查翻面、退化、裂缝和遮挡。
- 物理从固定初态按固定步长执行，跳帧从缓存检查点重放。先处理头发和披风，后续扩展受击、关节限位、布娃娃和起身混合。碰撞反馈不写游戏伤害。
- 数字人复用同一采样器，用参数曲线控制眼睑、视线、嘴型和面部网格。宣传片用独立场景时间轴组合角色实例、镜头、背景和字幕，不向角色工程写镜头状态。

## 4. Agent、工作台与美术工厂协作

```mermaid
sequenceDiagram
  participant F as 美术工厂
  participant A as AI 与 Skill
  participant P as 工程 SDK
  participant R as 采样与渲染
  participant Q as 验收
  F->>A: 素材清单、目标动作、事件时刻和预算
  A->>P: inspect 与 schema
  P-->>A: 能力、缺件、revision
  A->>P: apply 基础版本与操作批次
  alt 校验失败或版本冲突
    P-->>A: 失败操作与当前版本，原工程不变
  else 提交成功
    P-->>A: 新版本和变更摘要
    A->>R: 按版本采样并渲染
    R->>Q: 原尺寸视频、帧表、关节轨迹
    Q-->>A: 问题帧、部件、指标与视觉意见
    alt 审片通过
      A->>P: export 已验收版本
      P-->>F: 交付清单、摘要、证据
    else 未通过
      A-->>F: 候选与原因，禁止覆盖已验收版本
    end
  end
```

首版优先复用已验证的 new、inspect、schema、bind、apply、validate、export 操作习惯。与直接让 Agent 改工程 JSON 相比，批量操作可定位失败项且避免半写入。先做 CLI 和同源 SDK，后接 MCP。浏览器编辑、撤销与 AI 修正走同一个命令入口。预览器可以替换，命令和工程语义不变。

建议调用示例，具体可执行命令由实现后的 SKILL.md 和 schema 定义。

```sh
mza inspect ./knight --json
mza apply ./knight --base 7 --ops ./swing.json
mza render ./knight --clip heavy --revision 8 --out ./review-8
mza validate ./knight --revision 8 --json
mza export ./knight --revision 8 --format runtime --out ./delivery-8
```

示例操作批次，假定工程时基为每秒 1000 tick，铁剑接触点由外部传入。

```json
[
  { "op": "setKeyframe", "clip": "heavy", "bone": "torso", "tick": 198, "rotation": 28 },
  { "op": "setIK", "clip": "heavy", "chain": "offArm", "target": "weapon.secondaryGrip" },
  {
    "op": "setDeform",
    "clip": "heavy",
    "mesh": "coat",
    "shape": "compression",
    "tick": 198,
    "weight": 0.75
  }
]
```

返回 ok、code、revision、artifacts、issues。问题含 clip、tick、part、期望和实际值。失败使用非零退出码。耗时任务可取消，按 jobId 和修订隔离，完成时再次核对版本。进度订阅由作业实例发布，取消和销毁时退订；命令结果直接返回。外部视觉模型只接收已获授权的素材，默认本地处理。

## 5. 工程状态、缓存与交付

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> NeedsAssets: 缺件
  NeedsAssets --> Draft: 补齐
  Draft --> Bound: 绑定通过
  Bound --> Candidate: 动画可采样
  Candidate --> Review: 生成证据
  Review --> Candidate: 局部修正
  Review --> Approved: 技术与视觉通过
  Review --> Blocked: 预算耗尽
  Approved --> Exported: 写入新交付目录
  Approved --> Draft: 新修订重新验收
  Exported --> [*]
  Blocked --> Draft: 恢复新修订
```

原始素材只读。工程按 schemaVersion、revision、素材摘要和稳定 ID 保存。持久化先校验完整候选，再核对基础版本并原子提交。撤销也生成新修订。取消、磁盘失败、过期写入不发布成功，导出失败不损坏上次交付。重新导入旧版本先迁移副本，未知新格式明确拒绝。默认最多两轮自动修正，连续无改善、缺授权或超预算即停止。

| 产物       | 内容                                                                                                 | 消费方             |
| ---------- | ---------------------------------------------------------------------------------------------------- | ------------------ |
| 可编辑工程 | project.json、sources、textures、skeleton、meshes、skins、deformers、parameters、physics、animations | Skill 和工作台     |
| 运行时包   | 版本化清单、纹理、骨架、动作、事件、挂点及能力要求                                                   | 游戏、数字人       |
| 烘焙包     | 透明 PNG 图集、帧矩形、脚点、方向、时长和挂点                                                        | 不支持网格的渲染器 |
| 审片包     | 原尺寸与放大预览、MP4、关键帧表、指标、修改历史和未解决问题                                          | AI 与人类审片      |

依赖摘要覆盖输入、配方、引擎和渲染设置。改发色只重绘相关皮肤，改重劈只重算引用该动作的输出。独立角色可并行，同一工程串行提交。禁止把原图、评测缓存、个人路径或凭据打进运行时包。

## 6. 工作台与组件选型

工作台左侧为资产、骨骼与动作树，中央为画布、网格、洋葱皮和版本对比，右侧为属性、权重、参数和问题定位，底部为轨道、曲线、事件与播放控件。支持拖动时间、逐帧、速度、原尺寸、切换装备和导出。手机横屏优先审片。批次队列只重试失败项。

优先评估现有 Studio 工程与命令机制，避免把游戏私有路径或画布常量带入核心。DragonBonesJS 可用作骨骼对照，PixiJS Mesh 与自有渲染适配器比较变形和性能。简单轮廓考虑 earcut，复杂轮廓单独验证孔洞与边界。PSD、物理和视频分别评估 ag-psd、Rapier 2D 或 Box2D、FFmpeg。选型前核对许可证、发布体积和真实样例。Spine 与 Live2D 仅作体验参考。首版无需同时引入多个运行时。

## 7. Benchmark、验收与路线

```mermaid
flowchart LR
  M0[基准样片与失败用例] --> M1[工程和 CLI]
  M1 --> M2[骨骼 IK 与动作]
  M2 --> M3[蒙皮与 FFD]
  M3 --> M4[换装和关键换图]
  M4 --> M5[工作台]
  M5 --> M6[AI 自动制作与修正]
  M6 --> M7[物理]
  M6 --> M8[工厂与运行时验收]
  M7 --> M8
  M8 --> M9[表情与数字人]
  M9 --> M10[场景与宣传片]
  M10 --> M11[批量资产库]
```

首版 v0.1 从上述阶段各取完成样例所需的能力，交付项目 Skill 与独立工具、无界面命令、可重新编辑工程、模板自动绑定、网格和局部 FFD、IK 与武器插槽、Web 调整与预览、图集、运行时包、MP4 和美术工厂调用样例。首版以透明分件为主，分层设计稿、单图拆绘和参考视频按能力报告缺口。后续扩展完整物理、表情库、场景和批量生产。

| 样例             | 验收重点                                                                   |
| ---------------- | -------------------------------------------------------------------------- |
| 铁剑剑士         | 待机、跑步、横斩、上挑、重劈。关闭特效后看轮廓、重心、握持、脚底和接触时刻 |
| 高清原创少女立绘 | 呼吸、眨眼、微笑、小幅左右转头。检查五官遮挡、眨眼闭合和身份稳定           |
| 史莱姆           | 弹跳、受击、压缩、恢复。检查体积感、轮廓与落地接触                         |
| 长披风骑士       | 后续验证多体型、换甲、惯性和碰撞，记录重绑工作量                           |

同素材、时钟、镜头和实际显示尺寸下比较 A 刚性分件、B 网格蒙皮、C 加局部 FFD、D 加关键姿势补绘。无补图时 D 标记未测。记录首次制作和第二角色复用工时、人工修正次数、耗时、包体、帧耗时与费用。初始目标为握点和支撑脚误差不超过 1 逻辑像素、事件偏差不超过 1 帧、非预期翻面为零。盲测辨识率目标 90%，需列出样本数和真实判定，未测不得标通过。

先写反例覆盖缺件、循环骨架、错误权重、越界帧、旧版本冲突、取消与导出失败。正例覆盖保存重开、同时间采样一致、装备替换、第二角色复用、浏览器与离线输出对照。用独立消费端加载运行时包并实际播放，核对挂点与时钟。用解码器检查 MP4，Chrome 验证主流程、控制台与网络。技术检查和视觉审片分别记录，不能用通过测试代替美术评价。

## 8. v0.1 落地边界

[可执行入口](../README.md)与[实测记录](acceptance.md)优先于上文的规划示例。动画工具与样例由 tools/mz-animate 维护，游戏运行时不依赖制作工具。

```mermaid
flowchart LR
  CLI[mza.mjs] --> SDK[index.mjs]
  Factory[工厂样例] --> SDK
  SDK --> Edit[templates.mjs 校验与编辑]
  SDK --> Project[(工程和修订)]
  SDK --> Player[player.mjs 采样与绘制]
  SDK --> HTML[离线 HTML]
  HTML --> Edit
  HTML --> Player
  HTML --> Batch[下载操作批次]
  Batch --> CLI
  SDK --> Package[运行时清单与纹理]
  Package --> Consumer[独立播放器]
  Consumer --> Player
```

- SDK 独占工程写入，磁盘锁内复核 base 与原子替换。Web 持有本地草稿，导出操作批次，经 CLI 提交。多开页面按 revision 检测冲突。离线页面省去本地服务，代价是需重新导出新修订的页面。编辑使用 key、weights、parent、equip。双骨链、末端目标和网格位移由模板定义，IK 目标与 FFD 系数直接写轨道键。
- 首版三个样例之外，新增无武器 traveler 侧视模板，使用 12 个透明 PNG 分件和前向运动学。游戏工厂在绘制时按上衣和下装更换等尺寸纹理，复用同一份采样姿势。服饰选择仅由试衣页持有。绑定静止姿势无旋转，逆绑定是减去静止原点。插值为 smoothstep，IK 末端使用独立世界目标，武器随手骨，表情替换只覆盖闭眼。无双手握持、任意比例重定向、物理、分层导入、自动绘制、镜头或批量调度。
- 每次导出全量重算。临时目录隔离作业，onFrame 只在本次调用生效，可用 AbortSignal 取消。未实现常驻进度订阅、跨进程恢复、自动择优、审批状态机、旧格式迁移和增量缓存。只接受 schemaVersion 1。保留版本快照，undo 回到上一快照并递增版本，再次 undo 将恢复撤销前内容。
- Canvas 共用绘制列表，局部网格用 CPU 逐三角形采样。运行时包只含播放器、清单和重新编码的纹理。Web 内嵌工程纹理，仅作本地编辑。图集按帧存储像素矩形与挂点，MP4 使用深色底。无需安装游戏 Studio 或连接外部服务。

## 9. v0.2 换装与动画的边界

```mermaid
flowchart LR
  Factory[工厂分件与槽位定义] --> Manifest[wardrobe.json]
  Manifest --> Decode[调用方解码纹理]
  Decode --> Bind[createWardrobe 校验与分组]
  Rig[只读运行时包] --> Bind
  Bind --> Select[按槽选择纹理]
  State[试衣页持有当前搭配] --> Select
  Select -->|成功| Draw[绘制]
  Select -->|拒绝| Keep[维持上次搭配]
  Clock[调用方时钟] --> Sample[姿势采样]
  Rig --> Sample
  Sample --> Draw
```

[公开接口](../README.md#纸娃娃接口)由 SDK 与导出播放器复用。替换服饰不写时间线，多个角色可以共享同一个姿势。新服饰沿用原有槽位和绑定时，只更新工厂图层。替换体型需要新绑定。销毁页面时由调用方释放缓存及自己创建的图像资源。
