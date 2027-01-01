# 像素尽头 · 项目技术架构规范

[架构决策记录与历史保留规则](../decisions/README.md)

重构覆盖游戏核心、世界数据、战斗与成长、交互、存档、资源、音频、图形和平台发布。目标是让同一份游戏进度和规则可由不同输入设备操作、由不同渲染后端呈现，并能脱离浏览器验证关键玩法。

**架构决策已确认。** 首发平台为网页端，使用 TypeScript、Vite、PixiJS 8、WebGPU 和 WGSL。正式游戏与工坊的游戏试播只支持 WebGPU。主循环由游戏入口驱动，PixiJS 负责场景绘制。

**显示边界。** 只有通过首帧校验的 WebGPU 宿主能够启动游戏。Canvas 2D 可用于图集、离屏素材加工、编辑器标注及 HUD、菜单、剧情等界面绘制，不提供独立运行游戏的后端。详见[验收记录](https://github.com/mizy/pixel-isekai/blob/d5bab70766a79c1f31f62b2516e44568d2aa76c5/docs/archive/architecture-review.md)。

- [目录结构即架构](#目录结构即架构)
- [领域模块协议](modules/README.md)
- [游戏模拟与领域协作](#游戏模拟与领域协作)
- [最终目标架构](#最终目标架构)
- [领域入口与模块依赖](#领域入口与模块依赖)
- [函数式编程与数据所有权](#函数式编程与数据所有权)
- [连续内存与池化](#连续内存与池化)
- [CPU 与 GPU 并行计算](#cpu-与-gpu-并行计算)
- [存档、恢复与离线更新](#存档恢复与离线更新)
- [渲染子系统与资源管理](#渲染子系统与资源管理)
- [角色动画生产与运行时架构](#角色动画生产与运行时架构)
- [战斗特效与环境系统](#战斗特效与环境系统)
- [网页平台与发布](#网页平台与发布)
- [系统验收标准](#系统验收标准)

## 目录结构即架构

**以仓库实际目录为准。** 每个一级源码目录定义一个职责边界，子目录细分内部职责。下表和架构图解释这些目录之间的协议。新增、移动或合并模块时，同步修改目录树、依赖图、数据所有权和验收项。旧版平铺文件请通过 Git 标签 `archive/v1.12.0-pre-refactor` 追溯。空目录表示已预留职责，不能据此认定功能已实现。

[src/](../../src/) 的直接子目录是模块入口。例如 `combat/projectiles/shaders` 属于战斗，外部通过 `combat` 的公开协议注册计算任务。内部目录即使在图中单独标注，也不构成跨模块导入许可。

<details open>
<summary>按职责排列的完整源码目录树</summary>

```text
src/
├── application/
│   ├── clocks/
│   ├── player-intents/
│   ├── random-streams/
│   ├── sessions/
│   ├── settlements/
│   └── simulation-steps/
├── platform/
│   └── web/
├── input/
│   ├── bindings/
│   ├── keyboard/
│   ├── pointer/
│   └── touch/
├── scenes/
│   ├── dungeon/
│   ├── ending/
│   ├── overworld/
│   ├── prologue/
│   └── title/
├── data/
│   ├── animations/
│   ├── audio/
│   ├── balance/
│   ├── buildings/
│   ├── characters/
│   ├── dialogues/
│   ├── effects/
│   ├── equipment/
│   ├── items/
│   ├── maps/
│   ├── monsters/
│   ├── quests/
│   ├── recipes/
│   ├── schemas/
│   ├── shops/
│   └── skills/
├── world/
│   ├── buildings/
│   ├── chunks/
│   ├── collision/
│   │   ├── broadphase/
│   │   └── narrowphase/
│   ├── dungeons/
│   ├── exploration/
│   ├── generation/
│   ├── interiors/
│   ├── navigation/
│   ├── regions/
│   ├── simulation/
│   ├── spatial/
│   │   ├── grid/
│   │   ├── queries/
│   │   └── visibility/
│   ├── streaming/
│   ├── strongholds/
│   ├── terrain/
│   ├── time/
│   └── weather/
├── characters/
│   ├── appearance/
│   ├── attributes/
│   ├── behavior/
│   │   ├── actions/
│   │   ├── decisions/
│   │   ├── perception/
│   │   ├── scheduling/
│   │   └── states/
│   ├── health/
│   ├── monsters/
│   ├── movement/
│   ├── npcs/
│   ├── player/
│   └── status/
├── combat/
│   ├── attacks/
│   ├── cooldowns/
│   ├── damage/
│   ├── encounters/
│   ├── projectiles/
│   │   └── shaders/
│   ├── skills/
│   └── targeting/
├── inventory/
├── equipment/
├── economy/
├── crafting/
├── loot/
├── progression/
├── quests/
├── dialogue/
├── story/
├── saves/
│   ├── migrations/
│   ├── slots/
│   ├── snapshots/
│   └── validation/
├── memory/
│   ├── arena/
│   │   ├── cpu/
│   │   └── gpu/
│   ├── handles/
│   ├── layout/
│   ├── pool/
│   └── tracking/
├── compute/
│   ├── buffers/
│   ├── cpu/
│   ├── scheduling/
│   ├── synchronization/
│   ├── webgpu/
│   └── workers/
│       ├── pool/
│       ├── tasks/
│       └── transport/
├── assets/
│   ├── atlases/
│   ├── cache/
│   ├── loading/
│   └── textures/
├── animation/
│   ├── attachments/
│   ├── frames/
│   ├── skeletal/
│   └── transitions/
├── effects/
│   ├── combat/
│   ├── environment/
│   ├── magic/
│   │   └── shaders/
│   └── weather/
│       └── shaders/
├── graphics/
│   ├── camera/
│   ├── canvas/
│   ├── extraction/
│   ├── graph/
│   ├── lighting/
│   ├── materials/
│   ├── particles/
│   ├── passes/
│   ├── postprocessing/
│   ├── shaders/
│   ├── sprites/
│   ├── targets/
│   ├── terrain/
│   └── webgpu/
├── audio/
│   ├── ambience/
│   ├── music/
│   └── sounds/
└── ui/
    ├── components/
    ├── dialogue/
    ├── equipment/
    ├── hud/
    ├── inventory/
    ├── map/
    ├── quests/
    ├── settings/
    └── shop/
```

[战斗表现](combat-presentation.md)复用上述目录。动作和挂点在 `animation/skeletal` 与 `animation/transitions`，反馈参数在 `data/animations`，音色在 `audio/sounds`，镜头与锚点变换在 `graphics/camera` 和 `graphics/sprites`。`scripts/simulation` 通过 `application` 的 `createFighter` 驱动 `application/sessions` 既有命令，独立工具 `tools/replay` 只消费公开入口与逐帧记录。发行游戏不加载工具脚本。

药园居民沿用目录树中的 `application/sessions` 接入交互和存档，`characters/npcs` 管理行为与记忆，`data/characters` 声明快照，`saves/migrations` 校验可选字段，`ui/map` 绘制赴约选择。

</details>

目录内的运行时入口与所有者如下。跨域导入仍使用对应领域的 `index.ts`。

| 目录 | 本局或本帧的职责 |
| --- | --- |
| `application/sessions`、`input/touch` | runs.ts 准备和交接新局，controls.ts 取消摇杆与连击。application/journal.ts 只更新任务栏 |
| `combat/projectiles`、`combat/projectiles/shaders` | forecast.ts 校验候选，adapter.ts 将计算接口接到批次，batch.ts 借用宿主设备，每个按需启用的轮转槽独占一套绑定，最多三槽 |
| `world/streaming`、`scenes/overworld` | terrain.ts 持有地图预取代次，scene.ts 按局缓存静态绑定 |
| `graphics/extraction`、`graphics/webgpu` | frame.ts 的暂存列表归 renderer.ts 的同步绘制持有，退出绘制即清空 |


| 仓库路径 | 边界 |
| --- | --- |
| `docs/technical`、`docs/design`、`docs/art`、`docs/project` | 技术、策划、美术与项目记录 |
| `tools/`、`scripts/` | 离线制作、构建和验证。运行时禁止依赖工具实现 |
| `public/assets/`、`src/assets/`、`src/data/` | 可发布文件、运行时加载与缓存、只读玩法和表现定义三者分开 |
| `tests/` | unit、integration、architecture、visual、performance、e2e 分别验证规则、协作、边界、画面、性能和主流程 |

衣裤沿用 data/equipment、equipment 和 ui/equipment 三个目录，分别定义纯规则、实例状态与展示。application/sessions 协调库存提交和失败回滚，无新增跨域依赖。

目录树中的 sessions 负责换局和命中订阅。economy/account.ts 持有余额，loot/pickups.ts 持有领取记录，characters/behavior/scheduling 管理激活频率，scenes/overworld/details.ts 为同一 WebGPU 场景提供局部纹理。以上均沿用各域 index.ts 入口，目录和允许依赖保持不变。

目录树中的 `data/skills` 和 `data/balance` 定义技能与固定操作的图标格号。`application/sessions` 将当前槽位投影给 `input/touch` 和 `ui/hud`，行囊按相同的技能 ID 取图。

目录树中的 `combat/damage` 返回普攻防御结果，`characters/monsters` 在扣血成功后更新 `data/characters` 声明的动作字段。`animation/skeletal` 按只读快照采样。正式场景、仿真回放共用锁点和时钟，均无需向战斗回传姿态。`application/sessions/departures` 和 `tools/replay/departures` 分别按固定步和记录游标取样，均从 animation 公开入口使用 `animation/transitions` 的[退场协议](combat-presentation.md#action-lifetime)。

文中的 Game 指 `application` 组装的一局游戏。Arena、Pool、任务和渲染通道均由目录树中对应的模块承担。图中省略 `src/` 前缀。

## 最终目标架构

玩家在网页打开游戏后，模拟层负责世界规则，表现层把同一份游戏状态转换为画面和声音。新增技能、替换角色动画、调整画质或发布到其他平台时，战斗判定与存档格式保持独立。

### 图 1 · 从内容生产到玩家屏幕

实线表示主路径的数据流，虚线表示可选能力。离线工具只输出资源，玩家设备无需运行 AI 或骨骼编辑器。

```mermaid
flowchart TB
  subgraph Build["离线制作与构建"]
    Art["角色原画、地图、特效纹理"] --> Bake["分层绑定、动作烘焙、图集打包"]
    Bake --> Catalog["版本化资源清单"]
    Shader["WGSL、特效参数、材质"] --> Catalog
  end
  subgraph Simulation["application 组装的玩法领域"]
    Input["input · 键鼠与触控绑定"] --> QueueIntents["application/player-intents · 按入队顺序消费"]
    QueueIntents --> Tick["application/simulation-steps · 固定步长模拟"]
    ClockStep["application/clocks"] --> Tick
    ArenaAI["scripts/simulation · AI 意图"] --> Detached["application.createFighter · 独立参战者"]
    Detached --> Commands["application/sessions · 武器、技能、移动、受击"]
    Tick --> Commands
    Commands --> World
    Detached --> Tape["可选逐帧记录"]
    Tape --> Replay["tools/replay · 只读回放"]
    Replay --> CombatPose["animation / scenes / effects / audio · 战斗表现"]
    ViewPort --> CombatPose
    Tick --> World["world、characters、quests、combat"]
    Tick --> Loadout["application/sessions 调用 progression 与 equipment"]
    Loadout --> State
    World --> State["只读状态与场景查询"]
    World --> Events["场景事件"]
    Tick --> Drops["loot · 实例领取"]
    Drops -->|应用注入入账命令| Account["economy · 余额"]
    Account --> Stock["inventory · 物品"]
    Tick --> Activity["characters · 按距离和事件调度"]
    Tick --> Garden["characters/npcs · 药园决策与约定"]
    Garden -->|只读快照| GardenSession["application/sessions · 药园交互"]
    GardenSession -->|GardenSave| GardenSave["saves · 存档规范化"]
    GardenSession -->|选择视图| GardenUI["ui/map · 药园赴约"]
  end
  Data["data 只读定义"] --> World
  Memory["memory · CPU 与 GPU Arena"] -->|池与切片| World
  Memory -->|计算工作区| Plan["compute/scheduling"]
  World -->|批量任务| Plan
  Plan --> CPU["compute/cpu"]
  Plan --> Worker["compute/workers"]
  Worker -->|按步采纳| Tick
  Region["world/generation · 启动时准备地形"] --> Worker
  Worker -->|转移地表与阻挡列| Ready["素材就绪时采纳一次"]
  Region -->|未及时完成则同步生成| Ready
  Ready --> World
  World --> Tiles["world/streaming · 可见块优先，空闲时预取前缘"]
  Tiles --> FrameBuilder["scenes/overworld · 每局场景转换"]
  Details["scenes/overworld · 局部纹理与预警"] --> FrameBuilder
  FrameBuilder --> ExtractFrame["graphics/extraction · 同步提交"]
  World --> Forecast["combat/projectiles · 校验范围与接触时间"]
  Forecast -->|ProjectileCompute| Batch["设备适配器或注入实现"]
  Batch -->|候选位图或溢出| Plan
  World --> Spaces["world/streaming · 分区激活和边界校验"]
  Spaces --> Nav
  World --> Entities["world/simulation · 同帧实体与关系"]
  Entities --> TrialStep["world/simulation · 独立帧原子提交与恢复"]
  TrialStep --> Sense
  Entities --> Sense["application/sessions · 居民感知输入"]
  Sense --> Choices["characters/npcs · 候选和行动"]
  World --> Nav["world/navigation · 完成城镇布局后的碰撞列"]
  Nav --> Worker
  Worker -->|四邻域可达分量| NavReady["首次游荡选点时采纳"]
  Nav -->|迟到时同步计算| NavReady
  NavReady --> Tick
  Plan --> Sync["compute/synchronization"]
  Sync --> Compute["compute/webgpu"]
  Compute --> Readback["compute/webgpu · 回读租期"]
  Readback -->|队列完成且已解除映射| Memory
  CPU -->|结果| Tick
  Compute -.->|异步候选经校验| Tick
  subgraph View["scenes 组装表现"]
    State --> Ports["application/sessions · 按消费者选择查询和命令"]
    Ports --> ViewPort["presentationFor · 场景绘制与 HUD"]
    Ports --> ScenePort["worldSceneFor · 世界快照与帧查询"]
    ViewPort --> HUD
    Data -->|图标格号| HUD
    Data -->|固定操作图标| Browser["application/browser · 安全区与触控层"]
    Ports -->|技能槽、武器和药水快照| Browser
    Browser -->|挂载与更新| Input
    ScenePort --> Camera["graphics/camera · 相机与可见区"]
    Camera --> Scene["地形、建筑、人物与挂点"]
    Events --> FX["技能、环境、灯光、镜头反馈"]
    Scene --> FX
    HUD["HUD、对话、菜单"]
    Focus["ui/components · 本局菜单焦点"] --> HUD
    Events --> Sound["音乐与音效控制"]
  end
  subgraph GPU["图形层"]
    Scene --> Pixi["PixiJS 8 场景树"]
    FX --> Pixi
    FX -->|生成指令| Plan
    Compute -->|常驻输出| Pass
    Pixi --> Pass["graphics/webgpu 绘制与后处理"]
    Pass --> Display["最终合成"]
    HUD --> Display
  end
  Catalog --> Assets["资源管理与缓存"]
  RoomSource["室内清单 · 必需图与可选装饰"] --> Assets
  Assets --> Scene
  Assets --> FX
  Assets --> Sound
  Platform["浏览器平台适配"] --> Input
  World --> Save["存档数据"]
  Platform -->|注入存储和文件选择能力| Save
  Platform -->|注入输出设备和偏好存储| Sound
  Display --> Screen["网页画布与触屏控件"]
  Display --> HUD["graphics/canvas · HUD 与界面层"]
  HUD --> Screen
```

**依赖方向**。入口负责组合游戏、平台和表现对象。游戏核心只接收输入意图和数据，不导入 PixiJS、DOM 或 WGSL。表现层读取核心定义的状态和事件，memory 管理 GPU 缓冲分配，compute 持有任务和绑定，graphics 持有绘制管线与纹理。平台提供存储、输入、音频输出和生命周期。界面发出“使用道具”等意图，由模拟层校验并更新库存。

**状态归属**。角色世界坐标、施法阶段、伤害和随机结果属于模拟层。相机震动、粒子、动画插值与滤镜时间属于表现层。资源清单保存稳定 ID 和文件版本，存档只引用游戏内容 ID。特效随机数单独取样，调整粒子数量不能改变掉落序列。

### 图 2 · 一帧如何从输入走到屏幕

```mermaid
sequenceDiagram
  participant Host as 网页主循环
  participant Game as 游戏模拟
  participant View as 场景表现
  participant FX as 特效与声音
  participant Compute as compute
  participant GPU as graphics 与共享队列
  Host->>Game: 提交输入意图
  loop 累积时间允许时执行固定步
    Host->>Game: update(STEP)
    Game->>Compute: 取已就绪候选，不阻塞
    Game->>Game: 校验或 CPU 补算，提交移动、伤害与状态
    Game->>Compute: 提交允许延迟的批量任务
    Game-->>View: fire 命中等一次性事件
  end
  Host->>View: 提交本帧视口与模拟时间
  View->>Game: 查询相机范围内的只读实体
  Game-->>View: 位置、锁向、受击动作、动作时钟与首次命中快照
  View->>View: 更新精灵、骨骼挂点与遮挡顺序
  View->>FX: 消费积累的事件并采样持续效果
  FX-->>View: 可见粒子、光源和屏幕反馈
  FX->>Compute: 提交粒子和天气参数
  Compute->>GPU: 上传变化区间，先提交依赖的计算
  View->>GPU: 提交世界、后处理与 HUD
  Host->>Host: 回收已消费的 CPU 帧数据
  GPU-->>Compute: 异步报告批次完成，回收安全槽位
```

一次绘制前可能有零到多个模拟步。订阅者在回调中保存发生时的坐标、事件 ID 和模拟时刻，防止目标已销毁时丢失命中位置。每个事件只消费一次，跨帧持续效果通过实体 ID 查询当前挂点。镜头震动只影响绘制变换，点击目标使用对应帧的逆变换。暂停冻结世界效果，菜单按界面时钟独立更新。

## 领域入口与模块依赖

### 目标模块图

箭头从调用方指向允许使用的公开入口或注入协议。运行时数据可以沿返回值和订阅反向流动。入口组装具体实现，领域只声明需要的能力。

```mermaid
flowchart TD
  A["application"] --> P["platform/web、input、audio"]
  A --> S["scenes"]
  A --> Save["saves"]
  A --> C
  A --> M
  A --> D["combat、quests、crafting、loot、dialogue"]
  S --> V["ui、animation、effects"]
  S --> G["graphics"]
  S -->|命令、查询、订阅| D
  V -->|effects 批量任务| C["compute"]
  V --> M
  S --> R
  D -->|按需注入| R["characters、world、inventory、equipment、economy、progression、story"]
  D --> C
  D --> M["memory"]
  R --> M
  R --> Data["data"]
  D --> Data
  C --> M
  G --> M
  G --> Assets["assets"]
  V --> Assets
  World["world"] --> Assets
  UI["ui"] --> Animation["animation"]
  UI --> Economy["economy"]
  Economy --> Quests["quests"]
  Save --> Quests
  Save --> Inventory["inventory"]
  S --> Input["input"]
  S --> Data
```

图中包含注入的调用协议。源码导入以[各模块白名单](modules/README.md)为准。分组仅表示同类调用关系，组内没有隐含的互相访问权限。存档与领域通过 application 传递快照。compute 与 graphics 通过应用注入的设备及有生命周期的结果引用协作，禁止相互导入内部实现。

### 运行时入口与目录对照

以下按职责列出调用入口。应用内部的会话文件不作为其他领域的导入路径。

| 当前入口 | 目标职责与公开操作 | 状态与边界 |
| --- | --- | --- |
| [main.ts](../../src/main.ts)、[application](../../src/application/index.ts) | application 组装平台和会话，startBrowser 连接网页，createSession 提供 advance、commit、snapshot、dispose | 会话管理标题、选档、序章、游玩和暂停模式。切场景只替换区域实例，读档才重建本局状态 |
| [world](../../src/world/index.ts)、[data](../../src/data/index.ts) | data/maps 与 world 提供区域定义、碰撞、出生点、传送与可见区查询 | 地形规则和交互范围独立于图集。画布缓存和精灵归表现层，远处剔除不能改变任务判定 |
| combat、characters、loot、effects | combat 校验施法、推进投射物和计算伤害，loot 计算掉落 | characters 持有生命，combat 持有冷却和命中记录。技能定义引用表现 ID，视觉时长不能决定伤害 |
| inventory、economy、equipment、progression、quests、story | economy、equipment、quests、story 分别处理购买、装备、任务和剧情 | 背包、货币、进度标记各有唯一写入者。任务奖励与完成标记同一步提交，读档不重复发奖 |
| input、ui | input 将键鼠与触屏映射到同一意图，界面通过只读查询展示结果 | UI 持有焦点、滚动和悬停，模式决定输入归属。暂停或失焦清除按住状态，菜单点击不穿透世界 |
| [saves](../../src/saves/index.ts) | saves 负责规范化、校验、读写与摘要 | 会话负责采集和恢复，存储实现负责持久化，UI 根据写入结果决定是否离开 |
| [audio](../../src/audio/index.ts) | audio 根据模式切换音乐，按战斗事件播放一次性音效 | audio 根据平台事件处理首次交互解锁和后台挂起。离场停止场景音源，设备重建不重播历史声音 |

### 世界数据与地图绘制解耦

区域数据构建独立于 createWorld 的 tileset、环境图片和装饰资源。两种绘制路径共享区域 ID、世界坐标、碰撞边界和传送落点。依赖图片像素的碰撞掩码在构建时导出。渲染层按区块加载纹理，玩法查询不触发图片下载。城镇、地牢和第二页均须在无 DOM 环境查询通行、边界和出生点。第二页 P1 的 data/VALLEY 定义稳定区域 ID 与局部坐标；world/createValleyQuery 与 createValleyWorld 从同一格网提供实体碰撞与共享 terrainSurface，96格区域按6×6分块，主世界384格按原24×24分块和原 worker 协议。区域查询本身不切换会话，不写存档。 `world/interiors` 只提供批准室内静态艺术布局、绘制与前景层次；现有区域选择、碰撞、入口和存档所有者不在美术模块内。

### 场景中的物理实体

```text
application/sessions ─┐                      ┌→ data/balance 与 data/maps
scripts/simulation ───┴→ combat/projectiles ─→ world/simulation ─→ memory
                         战斗适配与受击体         组件、运动、接触     代际池与分列存储
                               │                  │
                         原角色命令与状态      碰撞查询和空间网格
```

这里的 ECS 以场景为边界。两端使用同一组系统和公开接口。宿主交付不可变的受击体路径和地图查询，战斗适配层传回结算请求。场景物体由 [world](modules/world.md#场景物理与组件) 管理，角色扣血、掉落和成长继续走现有所有者。表现只读快照。角色的权威状态不复制进第二套实体表。

### 领域调用与提交边界

```mermaid
flowchart LR
  App["application · 固定步与结算"] -->|只读事实| Quest["quests · 每局阶段、计数与目标"]
  App --> Story["story · 剧情标记、序章与结局决策"]
  App --> Dialogue["dialogue · 台词、游标与完成动作"]
  App --> Progress["progression · 技能、有效操作与成长计划"]
  App --> Gear["equipment · 装备实例、衣裤和切换计划"]
  App --> Trade["economy / crafting · 报价"]
  App -->|grant / spend / prepare| Stock["inventory · 每局库存快照"]
  App -->|advance / income| Clock["world · 时钟与据点"]
  App -->|查询| Map["world · 区域布局与碰撞"]
  App -->|只读视图输入| UI["ui · HUD、背包与地图标记"]
  App --> Battle["combat · 技能阶段、弹道与命中"]
  App --> Monster["characters · 伤害、复活与压制"]
  Monster --> Pool["memory · CPU 行池"]
  Battle --> Pool
  Battle -.只读命中订阅.-> Graphics["graphics · 精灵、冲击波"]
  App --> Effects["effects · 拖尾与夜景"]
```

### 会话能力与状态归属

装配根只在局内保存完整命令表。调用形如 `createTownDialogue(townDialoguePort(session))`，工厂拿到冻结的访问器对象，读取命令时解析当前实现。第一个字段列表允许读取和调用，第二个列表仅允许替换该适配器维护的应用字段。端口是浅层能力约束，嵌套领域对象仍由各自的只读视图和命令保护。新增消费者应声明自己的字段集，禁止把完整会话透传给领域或场景。

| 目录 | 写入者与调用示例 | 失效条件 |
| --- | --- | --- |
| `combat/skills` | `casting.begin(plan)` 返回本次施法凭据。连击、锁定、跳斩、突进和命中集合归 `actions` | `cancel(handle)` 拒绝旧凭据。切场取消未完成动作 |
| `combat/projectiles` | `flight.read()` 给出成员列表，实体登记表维护列数据。用 `finish(batch, remaining)` 提交有序子集 | 替换后旧批次不能覆盖新成员。取消蓄力保留在飞弹道，离开遭遇时另行清空 |
| `world/strongholds` | `occupation.view` 为稳定查询。修复用 `prepareRepair` 参与结算 | 版本不符拒绝写入，回滚仅能撤回自身最后一次应用 |
| `graphics/camera` | `camera.move`、`shake` 与 `advance` 独占位置及震动计时 | 销毁后旧命令失效 |
| `scenes/overworld`、`scenes/dungeon` | 两种场景从 `presentationFor` 获取绘制数据，通过 `worldSceneFor` 读取当前世界 | 怪物与装饰缓存按场景释放，重新进入按需创建 |

箭头表示调用方到领域入口。命中虚线表示通知方向。图形层只持有订阅接口。场景替换先使旧订阅失效，应用关闭先解绑实体再重置内存。主世界和地牢可单独调用 `createWorldQuery()`、`createDungeonQuery()`，无须创建画布。

免费奖励使用 `inventory.grant(reward)` 返回实际入包量，复合付费使用 `inventory.spend(cost)` 原子扣减。跨领域交易先取得报价，再将 `inventory.prepare(next.items)` 交给结算器。结算失败按逆序回滚，不提前播放交易反馈。读取数量只通过 `inventory.read()`。绘制 HUD 和另一个背包视口可共用同一快照。

应用调用 `planTownDialogue(id, facts)`，保留对话结束时机与副作用。主线引导调用 mainQuestTarget、mainQuestView、mainQuestGuide。技能与装备变更由对应领域生成计划。新增展示方式只需将只读事实适配到 playerHud 或 playerInventory，无需导入会话实现。

主线进度与剧情标记由 createQuests 和 createStory 分开管理。世界时间由 createWorldClock 接收模拟步长，读档时由 set 同时校准日期与小时。createConversation 在取消或替换时释放旧回调。触发结局、发放奖励和更新存档均由应用按命令结果执行。场景不得从只读视图中反向修改这些状态。

应用创建每局独立的菜单光标。输入意图经当前页面校验后调用 `focus.select('forge', index)`，绘制时只读 `focus.read('forge')`。选项与交易结算相互独立。离开选档、切槽或关闭页面会取消未完成的文件读取，取消后到达的结果无权写入。

战斗结算由 application/sessions 把同一动作的有效结果交给 progression。经验提交时才更新最近遭遇。data/balance 为读档、运行时及仿真提供相同的边界与成长计算。菜单只读派生值，模块目录与依赖方向保持不变。

生产玩家视图只读。角色坐标、朝向、步态和动作计时由 characters 的行池维护，冷却由 combat 更新，等级、经验、点数与技能由 progression 维护。新角色替换旧代次。玩家升级通过 prepareExperience 预计算，先验证生命上限调整，再提交经验计划。一级门槛为 40，旧档超出门槛的经验自动结转。首领奖励、剧情标记和任务阶段在胜利对话开始前完成同步更新，避免定时保存或切后台留下半次结算。

### 命令、查询与事件

以施法为例，键盘快捷键和触屏技能槽提交相同意图。调用方立即获得受理或拒绝结果，具体命中由后续模拟步确定。事件类型限定在当前会话，只有拥有该事件的系统可以 fire。以下为接口契约。

```ts
type Cast = { skillId: string, target: { x: number, y: number } }
type HitEvent = Readonly<{
  element: string
  position: Readonly<{ x: number, y: number }>
  id: number
  targetId: number
  damage: number
  tick: number
}>
type CombatEvents = { hit: HitEvent, cancelled: Readonly<{ castId: number }> }
interface Combat {
  cast(intent: Cast): { ok: true, castId: number } | { ok: false, reason: string }
  cooldown(skillId: string): number
  on<K extends keyof CombatEvents>(key: K, fn: (event: CombatEvents[K]) => void): void
  off<K extends keyof CombatEvents>(key: K, fn: (event: CombatEvents[K]) => void): void
}
```

通用全局事件总线容易让旧场景继续收消息。场景注册订阅时同步登记清理函数，销毁、换场或替换来源时自动用同一引用 off，事件源销毁时清空监听。保留 onFireHit / offFireHit 等已有兼容命名，适配到同一事件源，避免双发。特效、音效和飘字可独立订阅。扣蓝、结算和任务推进由模拟层显式调用并校验结果，禁止依赖监听器执行顺序。取消蓄力先由玩法确认，再通知表现停止。关闭所有表现订阅后模拟结果应完全一致。

## 游戏模拟与领域协作

[各领域输入、输出、状态和依赖白名单](modules/README.md)与实际目录共同构成约束。优先级表示验收风险。以下是目标行为，目录和测试约定已经预置，运行时仍需单独验收。

### 固定步长与一致性提交

```mermaid
flowchart TD
  I["input 操作边沿"] --> Queue["application/player-intents 按步排队"]
  Clock["application/clocks 时间累积"] --> Step["application/simulation-steps"]
  Step --> Ready["采纳或补算已到期结果"]
  Queue --> Intent["消费意图，推进状态与冷却"]
  Ready --> Intent
  Intent --> AI["characters/behavior 产生行动意图"]
  AI --> Move["characters/movement 与 world/spatial"]
  Move --> Collision["world/collision 产生候选和接触结果"]
  Collision --> Combat["combat 校验并结算"]
  Combat --> Plan["loot、quests、progression 生成变更计划"]
  Plan --> Commit["application/settlements 提交"]
  Commit --> Notify["所有者发布事件，允许 saves 采集"]
  Notify --> More{"仍有可用模拟步？"}
  More -->|是| Step
  More -->|否| Draw["graphics/extraction 提取绘制数据"]
```

- `application/sessions` 持有本局和预览实例。沿用 60 Hz 固定模拟、单帧最多追赶 5 步的上限，超额时间丢弃并计数。零模拟步仍可绘制。后台恢复重置累积，不补算离线产出。世界时间由 world/time 按规则换算，表现时间随暂停冻结，界面时钟可独立推进。
- `application/player-intents` 区分连续按住与单次边沿，命令按模拟步和入队序号消费一次。状态剩余时间在命中前更新，过期效果不参与本步计算。依稳定顺序处理命中，死亡后拒绝新动作，已经独立发射的投射物按技能定义继续或取消。
- `memory/handles` 管理身份校验，领域维护句柄到各自数据列的关联。一个角色可同时有关联的移动、状态、装备和技能数据。不同池的相同索引不表示相同实体。遍历中先标记失效，提交时批量增删并清理关联，禁止跨领域遍历可写列。
- `application/random-streams` 为战斗、掉落、行为和表现分配独立序列。按稳定实体身份和命令顺序消费，不按 Worker 返回顺序抽样。跨存档精确恢复随机序列需要保存序列状态或可重建的计数；现有 v7 不保证逐步回放。
- `application/settlements` 只协调执行。以制作装备为例，crafting 根据同一版本快照生成扣料、扣款、入包计划，各所有者预检版本与容量。全部通过后进入无异步、无外部回调的提交区，使用预留容量和已验证写入。无法保证无失败的步骤先保留恢复数据，失败按逆序恢复。成功才发布事件、允许采档；回调发起的新命令进入下一步。持久化失败保留已提交内存进度与重试提示。不得由观察者决定奖励或写入顺序。

### 世界分区、感知与行为

```mermaid
flowchart LR
  Chunk["world/chunks"] --> Stream["world/streaming"]
  Stream --> Tier["world/simulation 激活等级"]
  Pos["characters 已提交位置"] --> Grid["world/spatial/grid"]
  Grid --> Query["world/spatial/queries"]
  Grid --> Cull["world/spatial/visibility"]
  Query --> Broad["collision/broadphase"]
  Broad --> Narrow["collision/narrowphase"]
  Query --> Sense["behavior/perception"]
  Tier --> Sense
  Sense --> Decide["behavior/decisions"]
  Decide --> Act["behavior/actions"]
  Act --> Rules["复用玩家移动与战斗命令"]
```

`world/chunks` 记录分区身份和变化量，streaming 管装载、预取、卸载与请求代次。simulation 根据玩法距离与事件重要性选择完整、降频、规则推进或休眠。远处据点按世界时间产出。剔除、降低画质、卸载纹理不得改变收益。离开区块先保存必要状态，迟到结果不得覆盖新区域。

空间网格只持有派生索引。移动后收集跨格变化，范围查询覆盖相交格并按句柄去重。高速弹以整个步长内的扫掠范围筛选，再做连续相交测试，按接触时间与稳定 ID 排序。GPU、Worker 和 CPU 候选与小规模暴力参考结果对照，允许保守多报，不允许漏报。

`characters/behavior/states` 保存行为记忆，scheduling 按优先级分频，perception 只读感知，decisions 根据状态机或首领阶段生成决策，actions 输出意图。由会话路由到玩法命令，禁止角色模块反向导入战斗或世界实现。

### 并行任务与渲染通道

```mermaid
flowchart TD
  Scheduler["compute/scheduling"] --> CPU["compute/cpu 即时规则"]
  Scheduler --> Worker["compute/workers/tasks"]
  Worker --> Pool["workers/pool 与 transport"]
  Scheduler --> GPU["compute/webgpu"]
  CPU --> Owner["领域按步采纳"]
  Pool --> Owner
  Owner --> Extract["graphics/extraction"]
  Extract --> Graph["graphics/graph 依赖排序"]
  GPU --> Graph
  Graph --> Pass["graphics/passes 世界与光照"]
  Targets["graphics/targets 临时纹理"] --> Pass
  Pass --> FX["发光、扰动、调色"]
  FX --> HUD["HUD 与输出"]
```

`compute/workers/pool` 限制并发和队列深度。tasks 描述寻路、地图生成与批量决策的只读输入、结果、取消和截止步。transport 优先转移专用 ArrayBuffer，禁止转移仍有活跃视图的 Arena 整页。共享内存仅在平台能力满足且有明确同步协议时启用。队列满时优先丢弃过期任务，必要任务按期限回退 CPU。迟到结果校验同 GPU 任务。

`graphics/extraction` 按可见集提取只读帧数据；graph 声明资源读写依赖、拒绝循环并裁去无消费者通道。passes 组织 PixiJS 场景、光照、扭曲、辉光和最终合成。targets 按尺寸、格式、用途与最后一次使用复用目标。关闭辉光时不分配对应中间纹理，仍保留技能预警和 HUD。

### 数据生产和诊断边界

- `data/schemas` 描述配置版本、稳定 ID 和数值范围。构建校验入口分为 `scripts/verify/data`（格式、范围、布局）、`scripts/verify/references`（缺失引用、禁止的环）、`scripts/verify/assets`（资源、图集与着色器）。以火球为例，逐项检查技能、弹道、状态、动画、音效和特效引用。CPU 字段与 WGSL 布局由 memory/layout 对照。
- `tools/inspector` 读取实体、目标和冷却，`tools/profiler` 观察系统耗时、丢弃模拟步、订阅数、池峰值、预测槽占用与全忙跳过次数、在途任务与同步字节，`tools/benchmarks` 固定输入规模和种子，`tools/visualizations` 显示区块、网格、碰撞候选和渲染通道。只使用公开诊断快照，关闭工具不得改变游戏结果。
- `scripts/architecture` 负责源码边界，`tests/architecture/fixtures` 保存隔离工程生成器和行为验收样本。详见[执行方式与检查边界](verification.md)。

```mermaid
flowchart LR
  Layers["分层原稿"] --> ArtTools["tools/art、assets、skeleton、animation"]
  ArtTools --> Bake["tools/atlas"]
  Bake --> AssetsCheck["scripts/verify/assets"]
  Definitions["data 公开只读目录"] --> Tables["scripts/verify/data"]
  Tables --> References["scripts/verify/references"]
  WorldQuery["world 只读地图"] --> Maps["tools/maps"]
  Maps --> Unit["tests/unit"]
  AssetsCheck --> Build["生产构建与 scripts/build 离线清单"]
  References --> Build
  Build --> E2E["tests/e2e 与 tests/visual"]
  Reports["试玩、性能及带预测槽用量的帧报告"] --> Inspect["tools/inspector、profiler、benchmarks"]
  Inspect --> Summary["tools/visualizations"]
```

## 函数式编程与数据所有权

### 领域入口与调用方式

以领域命名目录。跨模块只依赖对方公开入口和明确的类型协议，禁止深层导入、循环依赖和传递可写的内部状态。每个代码文件最多 500 个物理行，超限按职责拆分。公开入口说明输入、返回值、错误、允许依赖、写入范围、通知和释放时机。下文的函数名和类型均为目标契约示例。

- **计算用纯函数。** 伤害公式、属性合成、经验曲线和目标筛选只读显式输入。时间步、随机样本、规则版本作为参数传入。禁止在公式中读取系统时间、全局随机数或设备。表现和玩法各自维护随机序列。
- **有状态的领域用工厂函数。** 每次调用 `createCharacters`、`createCombat` 创建一套私有状态和闭包。按模块创建方法，实体只占数据槽位。模块内部的批处理函数可以原地写入自有列或明确授予的输出区间。热循环以零临时分配为目标，复用查询输出、临时数组和批量命令。
- **限制自定义类。** 禁止业务类、继承体系和全局可变状态。自定义类仅允许用于应用级单例资源，优先由入口创建一次并注入。允许调用 PixiJS 等第三方类。设备和音频上下文可以共享，角色池、战斗记录和事件源随游戏实例隔离。
- **入口负责组装。** `application` 注入最小能力，管理创建、更新顺序和销毁。战斗只接收角色查询、扣血命令、地形查询等所需能力。禁止向所有领域传入完整 Game 或可任意检索模块的全局注册表。

### 实例与资源生命周期

箭头表示持有或创建关系。共享设备由应用统一协调，作用域决定资源何时失效。

```mermaid
flowchart TD
  App["application · 应用入口"] --> Services["只读 data、共享 assets、音频与设备"]
  App --> Runs["application/sessions · ownRuns"]
  Runs -->|预检成功后接管| Game["Game + createSession · 当前存档"]
  Runs -->|预检失败仅销毁候选| Candidate["独立候选会话"]
  App --> Preview["createGame · 独立试用或战斗预览"]
  Game --> Domains["world、characters、combat、inventory 等实例"]
  Game --> SessionMemory["本局 Arena 与领域池"]
  Game --> Scene["scenes · 当前区域"]
  Scene --> Scope["场景订阅、特效、临时投射物"]
  Scene --> SceneMemory["场景 Arena"]
  Scene --> Frame["每帧临时区与提交记录"]
  Preview --> Isolated["独立状态、句柄空间、随机序列和订阅"]
```

普通切图保留本局属性、背包和任务进度。退出场景先停止新命令和调度，退订并取消异步任务，再释放场景资源。读档或重新开始时销毁旧会话，按依赖逆序释放消费者与提供者。重复销毁安全。旧会话的异步结果即使实体编号相同也必须丢弃。

### 数据分层与唯一写入方

`data/` 只放只读定义和稳定内容 ID。运行时状态由各领域工厂私有持有。查询给出标量、只读快照或限定有效期的读取接口。TypeScript 的 `readonly` 无法隔离底层可写数组，禁止把领域池、Map、TypedArray 或原始缓冲区交给外部任意修改。

| 数据 | 唯一写入方 | 其他模块如何使用 |
| --- | --- | --- |
| 会话切换、场景实例、按键状态 | `application` 管会话，`scenes` 管场景，`input` 管输入 | `platform/web` 提供页面、设备和存储能力。输入只提交意图，不直接操作角色 |
| 资源引用、加载与缓存 | `assets` | 场景申请和释放引用，实例不销毁共享图集 |
| 角色、怪物、技能、物品、地图、配方、动画、特效和数值定义 | `data/` 构建与加载阶段 | 通过内容 ID 查询不可变定义，实例只记录引用和变化值 |
| 地形、建筑、区域、天气、世界时间 | `world` | 移动与战斗查询通行和碰撞，表现读取天气参数 |
| 坐标、生命、法力、基础属性、状态效果和外观 | `characters` | 接受移动、消耗、受伤和状态变更命令，提供派生属性查询 |
| 施法阶段、冷却、投射物、命中去重 | `combat` | 校验攻击，读取属性，调用角色命令，结算后通知订阅方 |
| 物品实例与堆叠、装备槽、货币、成长 | `inventory`、`equipment`、`economy`、`progression` 各管对应字段 | 装备槽引用物品 ID，属性加成由规则合成。交易先校验再统一提交，失败不留下部分变更 |
| 制作批次与掉落记录 | `crafting`、`loot` | 通过 inventory 命令扣料或入包，失败时不得提前标记已领取 |
| 任务进度、剧情标记、对话游标 | `quests`、`story`、`dialogue` 各管对应字段 | 通过命令推进，领奖依据已提交标记去重 |
| 动画采样、粒子、相机、界面焦点、播放实例 | `animation`、`effects`、`graphics`、`ui`、`audio` 各管对应字段 | 读取玩法快照和事件，禁止反写战斗、移动或掉落结果 |
| 存档格式、槽位、迁移与校验 | `saves` | 从领域导出稳定快照，经校验后交由领域恢复。禁止保存池索引、运行时句柄、GPU 数据和临时视图 |
| 分配记录、空闲槽和代次 | `memory` | 接受容量与布局请求，授予领域独占的数据范围，不决定生命、死亡或伤害 |
| 任务依赖、同步版本与在途提交 | `compute` | 按领域授权写指定输出，返回完成记录或只读结果。由领域决定是否采纳 |

### 一次命中怎样更新数据

```mermaid
sequenceDiagram
  participant C as combat
  participant P as characters
  participant D as 纯函数 calculateDamage
  participant V as 特效与声音
  C->>P: 查询有效句柄和只读属性
  P-->>C: 攻防参数
  C->>D: 属性、技能定义、随机样本
  D-->>C: 预期伤害
  C->>C: 检查命中去重键，重复时结束
  C->>P: applyDamage 目标与数值
  P-->>C: 拒绝或实际扣血与死亡结果
  opt 有效命中
    C->>C: 提交命中记录
    C-->>V: fire 只读 hit 快照
  end
```

战斗在发出扣血命令前校验施法、目标和命中去重键。角色模块再次检查句柄与状态，处理免疫、护盾和血量下限。战斗只记录结果，不缓存第二份 HP。无效目标或重复结算不能扣血或发出命中。新增飘字订阅者只改表现侧组装，替换角色存储不改变调用协议。

## 连续内存与池化

### 目录和分配边界

| 目录 | 负责内容 | 约束 |
| --- | --- | --- |
| `memory/arena/cpu` | 按页申请连续的 ArrayBuffer，按对齐要求推进分配游标，创建 TypedArray 视图 | 一次分配位于一页内，避免扩容搬迁导致旧视图失效 |
| `memory/arena/gpu` | 按用途分组申请 GPUBuffer，子分配偏移和长度，记录在途引用 | 独立预算、对齐与回收，设备由应用提供。CPU 和 GPU 地址不可互换 |
| `memory/layout` | 字段类型、列偏移、容量、步长、对齐、总字节数与布局版本 | 在申请前检查溢出和上限。CPU 与 WGSL 布局不兼容时显式打包 |
| `memory/pool` | 从 Arena 取得整批数据列，维护活跃集合和初始化策略 | 单个实体归还槽位，整池随所属 Arena 释放 |
| `memory/handles` | 槽位、代次和作用域校验 | 句柄与稳定内容 ID 分开，外部不能用裸索引定位实体 |
| `memory/tracking` | 脏区间、占用、峰值、池耗尽及回收统计 | 记录变更范围，不发起 GPU 上传。同步时机由 compute 决定 |

### 两种 Arena，三种生命周期

```mermaid
flowchart TB
  Owner["application 创建作用域"] --> Game["本局"]
  Owner --> Scene["场景"]
  Owner --> Frame["帧"]
  subgraph CPU["memory/arena/cpu · ArrayBuffer"]
    CG["角色属性、背包槽位"]
    CS["投射物、区域状态"]
    CF["寻路和碰撞临时列、上传源"]
  end
  subgraph GPU["memory/arena/gpu · GPUBuffer"]
    GG["持久实例和静态地形数据"]
    GS["粒子池、弹幕工作区"]
    GF["计算临时区、上传和回读环"]
  end
  Game --> CG
  Game --> GG
  Scene --> CS
  Scene --> GS
  Frame --> CF
  Frame --> GF
  CF -->|合并变化区间| Sync["compute/synchronization"]
  Sync -->|提交复制| GF
  GF -->|提交已完成且解除映射| Free["归还对应环形槽"]
```

- **本局**随新游戏、读档或关闭释放。存档所需数据必须能够从 CPU 权威状态重建。GPU 设备重建允许独立更换其资源。
- **场景**随区域退出失效。跨场景仍应生效的冷却与持续状态放在本局池。场景失效后立即拒绝旧句柄，仍在执行的 GPU 工作保留原分配直至安全回收。
- **帧**按消费完成时间回收。CPU 临时区在最后一个同步读者结束且上传源已被复制后重置。异步任务持有独立租期或复制必要数据，禁止跨帧保存失效视图。GPU 临时区按提交完成记录独立推进。

### SoA 数据布局与槽位复用

角色、投射物、冷却、状态效果和粒子采用按字段连续存储的 SoA。地形按区块复用，寻路和碰撞复用临时区。低频剧情、任务和界面状态可使用普通结构。无需为每个实体创建对象、方法和闭包。

以容量 N 的角色池为例，以下仅列出四列，不含活跃索引、代次和对齐填充。

| 列 | 类型 | 页内相对字节偏移 | 写入者 |
| --- | --- | --- | --- |
| hp | Int32Array | 0 | characters 的生命值命令 |
| maxHp | Int32Array | 4N | characters 的属性重算 |
| x | Float32Array | 8N | characters 的移动命令 |
| y | Float32Array | 12N | characters 的移动命令 |

四列合计 16N 字节。移动只遍历活跃位置列，独立记录 x、y 的变化范围。遍历使用紧凑的活跃索引，删除时可以交换末尾索引，保持实体槽位稳定。纯查询无需复制整池。

1. 申请时取空闲槽，初始化全部字段，登记活跃索引，返回携带作用域、池身份、槽位和代次的逻辑句柄。作用域和池可由绑定的访问器校验，编码位宽由容量和复用频率决定。
2. 读取、写入、回收和异步结果提交前校验作用域、槽位范围、活跃标记和代次。回收后递增代次，重复回收必须拒绝。代次耗尽时退役槽位或换新池身份，禁止回绕后旧引用重新生效。
3. 追踪弹锁定槽 42 的旧怪物，槽 42 复用给另一只怪物后，旧目标查询必须失败。战斗按技能规则停止追踪或重新选目标。
4. 容量不足时，装饰粒子按优先级限流。玩法池在安全点按预算增页或显式拒绝生成，调用方处理失败，禁止覆盖活跃实体或静默丢失命中。帧中禁止无界扩容和逐帧创建、销毁 GPUBuffer。

## CPU 与 GPU 并行计算

### compute 目录的执行契约

| 目录 | 输入与输出 | 允许的副作用 |
| --- | --- | --- |
| `compute/scheduling` | 接收任务、作用域、读写集合、模拟步、完成期限和预算，输出无环执行顺序 | 排序、批处理、选择已注册的执行实现、取消失效任务 |
| `compute/buffers` | 用字段布局和用途向 memory 请求范围，返回带版本的绑定描述 | 保留租期和绑定缓存。不得另建一套 Arena 或持有领域状态 |
| `compute/synchronization` | 消费脏区间和版本，输出上传、回读与完成记录 | 跟踪复制、映射和在途资源，只有提交成功才确认对应版本 |
| `compute/cpu` | 接收只读输入、授权的输出范围和批量计算函数 | 在 CPU 执行参考算法，供小批量、无设备和确定性校验使用 |
| `compute/webgpu` | 接收已注册的 WGSL、布局、工作组和绑定参数 | 复用计算管线、编码 dispatch、提交到共享队列，向调度方报告失败 |

应用从 `combat/projectiles/shaders`、`effects/magic/shaders` 和 `effects/weather/shaders` 注册领域计算实现。对应领域定义语义、输入输出和 CPU 规则。调度器不导入具体领域，领域规则不导入设备 API。通用绘制着色器在 `graphics/shaders`，实例绘制在 `graphics/particles`，绘制后端在 `graphics/webgpu` 和 `graphics/canvas`。应用协调 PixiJS 8 和计算执行器共用同一 GPUDevice 与队列，禁止各自申请互不兼容的设备。

### 按字段选择数据驻留方式

| 模式 | 写入权与数据路径 | 适用场景 |
| --- | --- | --- |
| CPU 常驻 | 领域写 CPU 列，GPU 只接收所需字段的已提交版本 | 生命、装备、任务、冷却、需要当步裁决的弹道 |
| GPU 常驻 | 表现领域授权计算通道写 GPU 状态，CPU 只提供生成、取消和环境参数，绘制直接读 GPU 输出 | 火星、烟雾、雨雪、装饰弹幕 |
| 混合 | 为每个字段指定唯一写入方。CPU 提交稳定输入，GPU 写独立的候选结果区，领域校验后更新权威状态 | 弹幕碰撞候选、邻域查询、批量状态筛选 |

```mermaid
flowchart TD
  Source["characters、combat、effects 提交任务"] --> Plan["compute/scheduling 检查依赖与期限"]
  Plan -->|小批量或必须当步完成| CPU["compute/cpu 批量计算"]
  Plan -->|允许异步或直接绘制| Sync["compute/synchronization 合并脏区间"]
  Sync --> Bind["compute/buffers 绑定 GPU Arena 切片"]
  Bind --> CS["compute/webgpu 执行 WGSL"]
  CS -->|常驻状态| Next["下一次计算读取"]
  Night["effects/environment · 夜景萤火虫"] --> Source
  Sparks["effects/magic · 命中火花"] --> Source
  CS -->|可直接绘制| Draw["graphics/webgpu 实例绘制"]
  CS -->|仅必要结果| Compact["候选压缩与溢出标记"]
  Compact --> Read["compute/synchronization 异步回读"]
  Read --> Check{"作用域、步号和代次仍有效？"}
  Check -->|有效| Rule["领域校验、去重和提交"]
  Check -->|过期| Drop["丢弃并释放租期"]
  CPU --> Rule
```

### 调用方与调度规则

下面展示 `combat/projectiles` 通过注入的计算接口请求候选集。缓冲区参数是受限范围的引用，业务方不接触 GPUBuffer。示例展示任务协议，热路径复用描述符和输出区。

```ts
const ticket = compute.dispatch({
  kernel: 'projectileCandidates',
  scope: sceneScope,
  tick,
  count: activeCount,
  reads: [projectileSnapshot, targetBounds],
  writes: [candidatePairs, overflowFlag],
  deadline: 'nextTick',
})

// 后续模拟步查询一次，截止时未就绪则按下文补算
const result = compute.tryRead(ticket)
if (result.ready) combat.acceptCandidates(result)
```

- **调度。** 声明读取和写入的范围、版本以及依赖。相交范围的读写、写写冲突必须排序或报错，拒绝循环依赖。邻居更新采用前后两份缓冲交替读写，独立元素可原地更新。按元素数向上取整计算工作组数，内核检查越界，零元素跳过。跨工作组依赖拆为有序的多个计算阶段。
- **当步结算。** 需要当前步结果的攻击直接走 CPU。允许异步的任务必须保留对应步的输入和期限。到期仍无结果、结果区溢出、任务失败或设备丢失时，在 CPU 上用同一输入补算并关闭票据。禁止在模拟循环等待 GPU。已取消场景直接废弃任务。
- **确定性。** 用会话、场景代次、模拟步、任务版本和实体句柄校验结果。候选检测必须保守覆盖，边界不确定时交 CPU 复核。按稳定键排序去重后执行精确碰撞，命中只提交一次。浮点差异或并行写入顺序不得改变掉落、伤害和任务进度。
- **扩展。** 暴雨和魔法火花共享调度、同步和回收协议，各自注册内核和预设。替换后端只改变执行器与绑定方式。大规模状态计算优先并行处理互相独立的列，例如到期标记和区域影响候选。跨角色连锁效果、触发顺序和最终状态变更由领域统一提交。

### 上传、回读和显存复用

```mermaid
sequenceDiagram
  participant D as 领域所有者
  participant M as memory/tracking
  participant S as compute/synchronization
  participant Q as WebGPU 队列
  participant G as graphics/webgpu
  D->>M: 标记变化范围和版本
  S->>M: 取得待上传区间
  S->>Q: 上传合并范围与生成指令
  S->>Q: 提交依赖这些输入的计算
  G->>Q: 同队列提交读取输出的绘制
  opt 玩法需要少量候选
    S->>Q: 复制结果到独立回读槽
    Q-->>S: 异步映射完成
    S-->>D: 可查询的带版本结果
  end
  Q-->>S: 对应批次完成
  S->>M: 记录可回收范围和统计
```

1. **少传数据。** 首次绑定或设备重建时初始化所需列。之后按列合并变化区间，比较调用次数和传输字节成本，必要时整列上传。禁止逐帧无条件同步全量游戏状态。提交期间发生的新写入保留在下一版本，失败时保持待同步标记。
2. **校验布局。** 对照 [WGSL 内存布局](https://www.w3.org/TR/WGSL/#memory-layouts) 检查结构体、数组和向量。按设备限制校验绑定偏移、最大尺寸和用途。用 [writeBuffer](https://developer.mozilla.org/en-US/docs/Web/API/GPUQueue/writeBuffer) 时目标带 COPY_DST，目标字节偏移和写入字节数按 4 字节对齐。小字段合并写入时保护相邻数据。
3. **避免往返。** 计算输出直接供下一通道或绘制使用，创建时声明所需 STORAGE、VERTEX 等用途。十万粒子每个 32 字节，整池每帧上传相当于 3.2 MB，60 帧每秒约 192 MB/s。此为理论传输量。GPU 常驻方案只上传新发射指令与参数，不读回粒子列。
4. **独立回读。** 仅把候选数量、有限记录和溢出标志从 COPY_SRC 复制到 MAP_READ 与 COPY_DST 的独立暂存区。通过 [mapAsync](https://developer.mozilla.org/en-US/docs/Web/API/GPUBuffer/mapAsync) 异步读取，复制必要结果后解除映射。过期、取消和异常也必须完成清理。
5. **按完成信号回收。** 上传、回读和计算临时区分别使用环形槽，初始三槽。跟踪批次完成、映射状态与最后消费者，满足全部条件才复用。按批次异步跟踪 [队列完成](https://www.w3.org/TR/webgpu/#dom-gpuqueue-onsubmittedworkdone)，禁止每帧阻塞等待。无空槽时减少装饰任务或走 CPU，禁止覆盖在途数据。
6. **设备失效。** 停止提交并递增设备代次，废弃旧绑定、管线和未完成结果。恢复时从 CPU 权威快照和资源描述重新上传，装饰粒子可以重新生成。计算管线单独失败时先切 CPU，绘制仍可保留 WebGPU。绘制设备无法恢复时暂停并提供 WebGPU 重试。


## 存档、恢复与离线更新

```mermaid
flowchart LR
  Run["application 当前会话"] --> Collect["saves/snapshots 采集稳定数据"]
  Collect --> Write{"saves/slots 写入目标槽"}
  Write -->|成功| Disk["已保存进度"]
  Write -->|失败| Retry["保留当前会话并提示重试"]
  Disk --> Read["saves/validation 校验"]
  Import["导入 JSON"] --> Read
  Read -->|通过| Normalize["saves/migrations 版本迁移与规范化"]
  Normalize --> Apply{"在独立会话恢复并重建场景"}
  Apply -->|成功| Swap["取消旧输入、订阅与计算，替换会话"]
  Apply -->|失败| Keep["清理候选并保留原局"]
  Read -->|失败| Reject["拒绝覆盖原档"]
```

- 沿用 SAVE_VERSION 6、三个槽位和既有读写格式。将 collectSave、applySave 与 readSlot、writeSlot 分开验证。维持 saveNow 的同步成功语义。
- 复用 parseSaveJson 与 normalizeSave。校验旧档默认值、损坏 JSON、未知未来版本、导入失败和存储满。先确认可恢复再替换活动会话。恢复后重算派生属性，清理旧挂点和瞬时效果。对照存读前后的装备、任务、区域和技能槽。
- 保留页面隐藏和 pagehide 存档。将 GPU 恢复与重新读档分开，显卡设备重建不得回退玩家进度。
- [Service Worker](../../src/sw.js) 目前按构建版本预缓存资源。新增 WGSL、图集和清单必须来自同一构建。验证子路径部署、已缓存后的离线启动和新旧版本切换。

## 渲染子系统与资源管理

### 模块入口与现有代码映射

| 归属 | 负责的状态和公开操作 | 约束 |
| --- | --- | --- |
| [main.ts](../../src/main.ts) | 启动、输入、可见性、固定步长更新、尺寸变化 | 沿用现有 requestAnimationFrame，关闭 Pixi 自动播放，每帧只提交一次世界画面 |
| [application](../../src/application/index.ts) | application 推进时钟，各领域维护自身状态，saves 管理快照 | 向表现层提供只读数据和事件，存档不含纹理、GPU 句柄或 Pixi 对象 |
| 场景渲染器 | 初始化、resize、render、destroy，管理相机变换和实体 ID 到精灵的映射 | 复用精灵，剔除视口外对象，退场时释放场景实例 |
| [assets](../../src/assets/index.ts) 与 GPU 资源层 | 沿用资源路径和图集元数据，按需上传、共享、释放纹理 | 保留 Canvas 离线加工，避免逐帧上传全屏世界或整张大地图 |
| 动画与特效 | 根据游戏时间采样帧、更新挂点、回收粒子和临时目标 | 暂停时冻结，恢复后不补发后台期间的特效 |

场景渲染器读取统一的玩法查询结果。HUD 独立合成，保持输入目标与坐标映射一致，纯显示层不截获指针。

### 图 3 · 场景分层、光照与后处理

```mermaid
flowchart TD
  Map["可见地图分块、水面、道路"] --> Ground["地面标记与预警"]
  Ground --> Sort["按脚底 Y 排序的角色、怪物、建筑"]
  Sort --> Front["屋顶、前景与世界粒子"]
  Front --> Color["场景颜色 A"]
  Day["昼夜、天气、区域色调"] --> Light["环境光与局部光照图"]
  Lamps["火把、法术光源、遮挡遮罩"] --> Light
  Color --> Lit["光照合成 B"]
  Light --> Lit
  Lit --> Warp["局部折射与冲击波 A"]
  Distort["扰动方向与强度纹理"] --> Warp
  Emit["发光遮罩"] --> Blur["降采样与分离模糊"]
  Warp --> Mix["叠加辉光与色彩调整 B"]
  Blur --> Mix
  Mix --> Final["屏幕合成"]
  UI["HUD、文字、菜单"] --> Final
```

- **世界层**按相机可见范围加载地块，边缘预留最大外扩半径。树干与人物共享排序域，脚底相同时用稳定 ID 打破平局。树冠和屋顶按遮挡规则独立处理。武器拖尾需要随人物被墙体遮挡，不能统一放到最上层。
- **环境层**以区域和游戏时间采样基础光色。灯光与遮挡可先使用低分辨率纹理。火球移动时更新局部光源位置，昼夜参数不需要重绘静态地图。雨雪跟随可见区，水面扰动只作用于水域遮罩。
- **屏幕层**按启用效果安排通道。A、B 是交替读写的逻辑目标，单次绘制不能采样当前写入的同一纹理。无扭曲时跳过扰动图和折射，无发光时跳过模糊。HUD 在世界后处理完成后合成，预警边界需在强光下保持可辨。
- **工程边界**通过 Pixi 容器、RenderTexture 和自定义 Filter 实现。只对明确受限的通道使用原生 WebGPU。计算管线与 Pixi 的设备共享和提交顺序必须单独验证。

### 图 4 · 资源加载、显存和设备恢复

```mermaid
flowchart TD
  Boot["入口与启动资源"] --> Load["按场景清单异步加载"]
  Load --> Check{"场景仍有效？"}
  Check -->|否| Drop["丢弃迟到结果并释放引用"]
  Check -->|是| Cache["共享图集、材质、音频缓存"]
  Cache --> Bind["创建场景实例与临时目标"]
  Bind --> Live["正常绘制"]
  Live -->|切换场景| Exit["退订、停止效果、释放场景引用"]
  Exit --> Load
  Live -->|设备丢失| Stop["暂停提交、失效设备代次和未完成任务"]
  Stop --> Restore["重建 GPU Arena、计算绑定与绘制资源"]
  Restore -->|成功| Live
  Restore -->|失败| Safe["暂停模拟，释放显示资源，提示重试 WebGPU"]
```

| 生命周期 | 所有者 | 释放条件 |
| --- | --- | --- |
| 应用 | 入口与资源管理器 | 关闭时停止主循环、注销平台监听、销毁渲染器 |
| 共享素材 | 资源管理器 | 场景与预加载引用归零后按预算淘汰，禁止角色实例销毁共享图集 |
| 场景 | 场景表现对象 | 退出时先停止接收事件，再取消加载、清理精灵映射和音频实例 |
| 技能 | 特效实例 | 自然结束、打断、宿主消失时回收发射器、光源及挂点，重复停止安全 |
| 帧与尺寸相关 | 渲染器 | 临时目标按尺寸和格式复用，窗口变化时淘汰旧规格，设备重建后废弃全部旧句柄 |

### 启动、降级与恢复

1. 线上通过 HTTPS 加载，本地开发使用 localhost。动态加载锁定版本的 PixiJS 8，检查安全上下文、适配器与实际后端。旧网址中的渲染器参数不再改变后端。
2. 先检查安全上下文与 navigator.gpu。graphics 宿主申请设备并通过 PixiJS 8 的设备选项注入。绘制、命中特效和弹道筛选共享这台设备。以下为成功分支，完整失败清理见 [renderer.ts](../../src/graphics/webgpu/renderer.ts)。

```ts
const adapter = await navigator.gpu.requestAdapter()
if (!adapter) throw new Error('No WebGPU adapter')
const device = await adapter.requestDevice({ label: 'Pixel Isekai scene' })
const app = new Application()
await app.init({ preference: 'webgpu', gpu: { adapter, device }, autoStart: false, width, height })
if (app.renderer.type !== RendererType.WEBGPU || app.renderer.gpu.device !== device) {
  app.destroy()
  device.destroy()
  throw new Error('WebGPU renderer unavailable')
}
```

3. 首帧通过设备错误检查后才显示 GPU 画布。提交后立即关闭独立错误作用域，异步处理结果。绘制失败或 HUD 上下文不可用时销毁宿主、清理输入并暂停模拟。报告失败阶段并提供重试按钮。可选粒子管线失败只影响对应效果。
4. 设备丢失时停止提交，断开计算连接，释放失效的缓存与订阅。应用自动重建一次。再次丢失或重建失败时保持暂停，用户重试沿用本局、存档和时钟。主动销毁及过期回调不触发重建。工坊终止试播，保留草稿，可再次打开试播。

[PixiJS 8 渲染器文档](https://pixijs.com/8.x/guides/components/renderers) 仍将 WebGPU 标为实验性。升级时重跑自定义滤镜、设备恢复和移动端测试。

### 分辨率、渲染目标与性能

- 横屏沿用 480×270 逻辑坐标，竖屏按现有比例扩展高度。CSS 尺寸、逻辑尺寸和绘制缓冲区分开处理，DPR 仅应用一次。鼠标、触摸、相机、挂点共用同一变换。尺寸变化时同步重建受影响的渲染目标。
- 像素角色与地块优先最近邻采样，按实际显示尺寸对照现有素材。发光、扭曲和文字分别设置采样与分辨率。静态地形按可见区块缓存，动态角色按脚底排序。
- 以 2880×1620 的 RGBA8 为例，一张颜色纹理约 17.8 MiB，两张约 35.6 MiB，尚未计入深度、抗锯齿和其他缓存。辉光先尝试宽高各减半，限制滤镜区域，复用临时目标。低档先关折射、降低粒子密度，再调世界渲染比例，保留技能预警和 HUD 清晰度。

普通粒子使用精灵批处理，高密度粒子使用 WGSL 计算通道。共享缓冲区的计算与绘制使用同一 GPUDevice，计算先于绘制提交，禁止逐帧读回 CPU。

## 角色动画生产与运行时架构

### 图 5 · 多视图、骨骼与 AI 局部重绘

```mermaid
flowchart TD
  Source["标准角色原画与配色"] --> Views["正面、侧面、背面参考"]
  Studio["骨骼工坊 · 项目 JSON 与 AI 指令"] --> Kit["三视图分件表、枢轴和提示词"]
  Kit --> Views
  Studio --> Keys["骨骼层级、共用绑定与关键帧"]
  Studio --> Angles["视角修正、遮挡顺序与独立曲线"]
  Angles --> Keys
  Keys --> Def["actor-rig.json · 动作、骨骼、视角和区域"]
  Def --> Package
  Parts --> Extra["去重的三视图分件 PNG"]
  Extra --> Package
  Keys --> Pose
  Pose --> Physics["布娃娃关节与胶囊快照"]
  Pose --> Fit["三视图整段边界 · 相同缩放与脚底基准"]
  Fit --> Master["128 px 母版、遮罩和逐帧挂点"]
  Master --> Game["96 px 图集与 custom 动作清单"]
  Game --> Preview["独立场景 · PixiJS 8 WebGPU"]
  Game --> Package["角色包 · 游戏格号、居民 ID、同名动作隔离"]
  Package --> Preview
  Package --> Review{"审核后登记？"}
  Review -->|是| Registry
  Review -->|否| Studio
  Views --> Parts["分层拆件与遮挡区域补全"]
  Parts --> Rig["逐视角绑定枢轴、层级和关节"]
  Templates["普通、裙装、长袍骨骼模板"] --> Rig
  Rig --> Pose["按方向采样姿势"]
  Clips["待机、走路、奔跑、攻击、施法动作库"] --> Pose
  Pose --> Check{"轮廓与接缝是否合格？"}
  Check -->|是| Bake["离线渲染"]
  Check -->|否| Mask["生成可编辑遮罩与姿势参考"]
  Mask --> Paint["AI 局部重绘四肢、衣摆或特殊动作"]
  Paint --> Merge["按层级合成原脸、帽子等保护区域"]
  Merge --> Bake
  Bake --> QA["像素对齐、脚底锚点、循环、调色板检查"]
  QA --> Sheet["图集与逐帧挂点清单"]
  Rig --> Runtime["两套主角与 14 位居民 · 三视图部件与枢轴"]
  Diagonal["主角斜前、斜后分件"] --> HD["MZ Animate · 五视图骨骼和分件图集"]
  Rig --> HD
  HD --> Hero["主角八向 · 左向镜像"]
  Heading["角色朝向、攻击瞄准与命中快照"] --> Hero
  Hero --> Display
  Runtime --> Live["animation/skeletal · 通用人形关节链"]
  Live --> Guide["pose-guide · 实战姿势、近远肢、剑尖、保护区"]
  Guide --> Mask
  Sheet --> Registered["14 位居民 · 每向八步和逐帧挂点"]
  Registered --> Registry["assets/atlases · 按角色格号与动作登记"]
  Registry --> Library["assets · 资源租期内的图集与骨骼只读索引"]
  EnemySource["art-source/creatures + 章节工程"] --> EnemyExport["tools/art/chapter-one.mjs"]
  EnemyExport --> Enemies["creatures.json 索引 + 八向骨架与纹理"] --> Library
  Core["data · 首领时钟、挑战位置和纸影条件"] --> Monsters["characters/monsters · 提交动作、更新与取消"]
  Factory["scripts/art-factory/boss-duels.mjs · 初始配装、位置和输入"] --> Sim["scripts/simulation · 原生战斗和画室碰撞"]
  Sim --> Monsters
  Monsters --> Frame["只读场景快照或仿真回放帧"]
  Library --> Sampling["animation/skeletal · creaturePose"]
  Frame --> Sampling
  Sampling --> Display
  Sampling --> Replay["工厂审片与回放绘制"]
  Rig --> BossNote["哥布林王 · 独立部件和关节曲线"]
  BossNote --> Finite["animation/frames · 哥布林王与擦除团的程序帧回退"]
  Library --> Greeting["镇民对话 · greet 实时手臂曲线"]
  Library --> Atlas["animation/frames · 史莱姆和哥布林四向取帧"]
  Clock["当前场景模拟时间"] --> Atlas
  Clock --> Finite
  Clock --> Landscape["world/generation · 水轮、晾衣绳、草木与水面"]
  Clock --> Lights["scenes/overworld · 灯火强度"]
  Landscape --> Display["scenes 组装 → graphics/webgpu"]
  Finite --> Display
  Lights --> Display
  Atlas --> Display
  Greeting --> Display
```

保护区域保留原始像素并跟随骨骼做整像素位移。遮罩外的内容由程序复合，AI 输出只进入允许修改的区域。保留分层源文件、动作曲线和人工修正版本，以便重新烘焙。对同一批素材同时输出原始尺寸与放大预览。

[骨骼工坊](../art/rig-studio.md) 维护创作项目和历史记录。编辑器与命令行共用项目校验、采样和导出。试播使用独立资源，审核后才能登记到正式角色表。

### 图 6 · 角色骨骼层次与游戏挂点

```mermaid
flowchart TD
  Root["根节点：脚底世界坐标"] --> Pelvis["骨盆：步态与重心"]
  Pelvis --> Legs["左右腿 → 靴子 → 脚步挂点"]
  Pelvis --> Skirt["裙摆与长袍"]
  Pelvis --> Body["躯干：呼吸与转身"]
  Body --> Arms["左右手臂 → 手部 → 武器与施法挂点"]
  Body --> Head["头部 → 帽子、表情与羽毛"]
  Body --> Cape["披风与后发"]
```

骨骼父子关系决定变换如何传递，绘制层级由视角决定。背面披风可覆盖躯干，侧面远手先画、近手后画。根节点由玩法位置驱动，骨盆起伏只影响画面。用脚底接触时刻校准步幅与移动距离，避免支撑脚滑动。

### 图 7 · 运行时选择动作与采样挂点

```mermaid
flowchart LR
  Resident["assets.residentCell · 居民包或原头像映射"] --> State
  Command["residents.playMotion · 替换、到期或单次取消"] --> Clock["居民 CPU Arena · 独立播放时钟"]
  Clock --> Snapshot["scenes · 只读动作 ID 和秒数快照"]
  Snapshot --> State
  State["角色、动作、方向、阶段"] --> Resolve["解析视角、镜像与相位"]
  Resolve --> Mode{"可用资源"}
  Mode -->|同名烘焙片段| Packed["还原打包倍率与基准线"]
  Mode -->|实时动作| Motion["animation/skeletal · 分数帧、共用键与分视角键"]
  Source["assets · 基础皮肤、分件表与骨架曲线"] --> Motion
  Motion --> Bones
  Packed --> Frames
  Mode -->|图集| Frames["animation/frames 采样帧与锚点"]
  Mode -->|已绑定的人形角色| Bones["animation/skeletal 实时关节姿势"]
  Curves["三段斩击、格挡与躲闪姿势"] --> Bones
  Bones --> Parts["visitSkin · 残影、剑轨、身体、受击亮层"]
  Parts --> Pixi["scenes → graphics · 同一部件图集的精灵批次"]
  Parts --> Bake["animation · 离屏烘焙与校样"]
  Mode -->|哥布林王| King["assets · 重锤和躯干骨骼"]
  King --> Cached["animation · 有限姿势缓存或直接绘制"]
  Mode -->|缺失| Legacy["现有程序动画或站姿"]
  Frames --> Pose["animation/attachments 挂点与姿势"]
  Bones --> Pose
  Legacy --> Pose
  Pose --> Draw["人物排序与绘制"]
  Pose --> Attach["装备、脚步、施法效果"]
```

图集清单记录角色 ID、动作、朝向、帧矩形、时长、循环方式、脚底枢轴和手部坐标。调用方只请求动作和相位。局部挂点减去脚底枢轴后应用镜像、缩放及角色变换得到世界坐标，再统一经过相机。缺少挂点时使用预设胸前位置。切换实时骨骼后继续提供相同的挂点查询。

### Web 运行时绑定

主角换装选择皮肤，换武器只切换手部附件。移动相位取自 characters 的实际位移，每 26 个世界单位一周。animation 按脚底、骨盆、躯干、肩肘与双手、髋膝与双足的顺序求解。支撑期侧向脚掌反向抵消半周期位移，脚离地后向前摆回。动作优先级依次为冲刺、跳跃、显式防御姿势、挥击、施法、走路与待机。当前躲闪、格挡仅用于动作校样。受击叠加在当前姿态上。命中时刻、碰撞、技能消耗和存档不读取关节数值。

对同一动作，已登记的烘焙片段优先，其次使用实时皮肤，最后由原图集和程序绘制兼容路径接管。主角的实时部件与整体图集互斥。实时与烘焙共用一次姿态结果的绘制顺序与挂点，WebGPU 逐部件引用静态纹理区域。切场或取消时不复用上一动作的武器和施法挂点。美术制作与复查见[骨骼绑定与素材说明](../art/character-rigs.md)。

### 从工坊接入实时角色

工坊和游戏都调用 `animation.solveRigMotion`。同一套基础关节先求姿势，再从父到子叠加绑定、共用关键帧和视角修正。三视图仅在选区与局部曲线上分开。手套子骨的局部原点位于掌心。刀、灯、帽饰和人物共用静态纹理，沿遮挡次序提交。基础皮肤提供关节长度，新增分件按轴心贴合。实时模式以连续小数帧取样。烘焙模式先做整段防裁切，再恢复到同一脚底坐标系。

应用通过 `startBrowser({ actorRigs })` 传入已审核定义，资源租期负责加载与释放。角色运行时只保留动作标识和时间。播放调用返回与本次请求绑定的取消函数。居民换局或销毁时旧函数失效。UI、渲染和战斗无法通过动作数据反写居民位置或判定。仅有行走、待机图集时，指定的实时手势仍优先于待机回退。正式内容不会自动扫描用户草稿。调用示例见[工坊接入](../art/rig-studio.md#让游戏实时驱动新角色)。

### 人形动作与 AI 姿势引导

[通用求解器](../../src/animation/skeletal/humanoid.ts) 只接收三视图皮肤、姿势、脚底和尺寸。关节长度由皮肤枢轴决定，动作曲线不按角色 ID 分支。14 位居民的日常走路优先复用烘焙动作，专属动作未登记时可直接调用实时骨架。姿势导出通过同一求解器生成骨架、引导图和保护区，离线回贴时校验身份与素材版本。详见[三段挥击与新角色迁移](../art/character-rigs.md#三段挥击与新角色迁移)。

### 方向与动作复用

四方向使用正、背、右侧三套分层素材，左侧镜像。八方向移动沿用四个朝向。需要独立斜向画面时再增加斜前和斜背，共五套。持剑手、文字和单侧帽饰需要独立附件或反向补图。

同类角色共享关节命名、父子关系和步态时序。每个视角单独保存绑定姿势、枢轴、遮挡顺序和运动曲线。正面靠脚底高差、缩短和遮挡表现纵深，侧面靠跨步和摆臂，背面重排头发与披风。换向保留步态相位。长袍角色可以去掉可见腿部，用衣摆跟随骨盆。

1. 从红发角色正面开始，拆出头、躯干、双臂、双腿、裙摆和羽毛。AI 辅助补全手臂后面的衣料和裙下腿部。保存原图、透明部件、遮罩和枢轴，检查肩、腰、膝的接缝。
2. 骨骼先生成接触、承重、经过、抬升及左右互换的八个姿势。复杂动作只重绘指定区域，最后按层级贴回原脸和帽子。固定的是部件内部像素，头部仍可跟随身体移动。AI 遮罩效果尚待验证。
3. 离线导出每帧 96×96、每行 768×96 的行走图及逐帧手部、脚底锚点。按角色和动作优先选取专属行，缺失时保留 [townWalk](../../src/assets/index.ts) 生成的行。主角有独立四列图集和取帧表，不能直接替换。检查 [animation](../../src/animation/index.ts) 的额外起伏和旋转，避免重复。
4. 对比原切片、骨骼、局部重绘和混合版本。用实际显示尺寸检查滑步、换向跳帧、脸部漂移和首尾衔接。再用长裙角色检验动作复用。

## 战斗特效与环境系统

### 图 8 · 同一套技能表现如何组合与取消

```mermaid
flowchart TD
  Cast["施法开始"] --> Charge["手部挂点：法阵、向心粒子、光源"]
  Charge -->|打断| Cancel["停止发射、移除光源、清理挂点"]
  Charge -->|释放| Flight["跟随投射物：核心、拖尾、热浪"]
  Flight -->|未命中或超时| Fade["拖尾淡出"]
  Flight -->|命中事件| Hit["按命中位置触发爆发"]
  Hit --> Part["序列帧、火星、地面灼痕"]
  Hit --> Post["冲击波、辉光、镜头震动"]
  Hit --> Audio["空间音效"]
  Part --> Pool["分别按寿命回收"]
  Post --> Pool
  Audio --> Pool
  Fade --> Pool
  Cancel --> Pool
```

技能定义引用表现预设。预设按阶段声明挂点、贴图、发射曲线、持续时间、混合方式、光源、扰动和声音。战斗系统决定释放、命中及打断时刻。粒子只在表现层模拟，弹道碰撞可由 compute 筛选候选，combat 负责最终判定。火球换成冰弹时替换纹理、色调、碎裂和霜冻预设，命中订阅保持不变。持续暴雨由场景持有，不随单个角色销毁。

### 图 9 · 粒子模拟与 GPU 分工

```mermaid
flowchart TD
  Preset["预设、发射位置、时间与预算"] --> Mode{"粒子实现"}
  Mode -->|默认| CPU["CPU 更新粒子池"]
  CPU --> Batch["Pixi 批量绘制"]
  Mode -->|高密度粒子| Spawn["上传新增粒子与少量参数"]
  Spawn --> Compute["compute/webgpu 更新位置、速度和寿命"]
  Compute --> Buffer["memory/arena/gpu 常驻粒子列"]
  Buffer -->|下帧继续模拟| Compute
  Buffer --> Draw["graphics/particles 实例化绘制"]
  Batch --> Out["世界颜色、发光或扰动目标"]
  Draw --> Out
```

按效果优先级分配发射预算。超额时先减少装饰性火星和远景粒子，保留危险范围、弹体轮廓和命中反馈。GPU 路径不向玩法返回粒子状态，也不依赖逐帧读回。设备或管线不满足条件时使用同一预设的简化版本。

### 火球命中的绘制契约

用相同输入和随机种子验证移动、施法、命中和切场。关闭或破坏表现能力时，结算结果必须与正常 WebGPU 一致。

- 蓄力时火星向手部锚点聚集。飞行时按路程采样拖尾，命中时爆开火花，在发光层做降采样模糊后叠加。
- 地图、角色和遮挡物共同写入场景纹理，供折射着色器采样。HUD 最后独立绘制。禁止每帧上传整张高清 Canvas。
- 绘制顺序为地面 → 脚下法阵 → 按脚底排序的角色和遮挡物 → 前景火花 → 场景纹理 → 局部冲击波折射与辉光 → HUD。折射读上一张纹理、写另一张，禁止同时读写同一目标。用遮罩限制墙后漏光。
- 低档保留命中轮廓和预警范围，减少粒子、关闭折射和辉光。WebGPU 初始化失败时显示原因，禁止推进模拟。

### 调用方与生命周期

战斗系统拥有命中判定与世界坐标。一次性通知沿用有作用域的 on/off 模式，只有战斗系统触发事件。需要取消句柄的持续效果直接调用。以下为接口示意。

```ts
const onHit = (hit: HitEvent) => fx.burst(hit.element, hit.position)
combat.on('hit', onHit)
const charge = fx.attach('charge', actorId, 'hand')
charge.stop() // 施法结束或打断
combat.off('hit', onHit) // 离开场景
fx.destroy()
```

效果层拥有粒子池、挂点跟踪和临时纹理。角色消失时停止挂点，场景销毁时退订并释放自有资源，共享图集由资源管理器保留。冰弹复用命中通知，仅换效果配置。替换渲染器时战斗逻辑不持有 Pixi 对象。动画帧和伤害判定不依赖粒子播放完成。

### 特效验收

- 同一设备、分辨率和随机种子，比较无特效、单发、十发同时命中。记录桌面和手机的帧耗时中位数、P95、峰值粒子数与渲染目标尺寸。目标为桌面 60 FPS、手机低档 30 FPS。桌面 Chrome 和触屏模拟结果见[生产构建实测](https://github.com/mizy/pixel-isekai/blob/d5bab70766a79c1f31f62b2516e44568d2aa76c5/docs/archive/architecture-review.md#生产构建实测)，尚未测量手机真机。
- 验证移动镜头下手部对齐、墙体遮挡和 HUD 清晰度。取消蓄力不残留，重复进出场景不重复触发，关闭特效后命中结果一致。

## 网页平台与发布

### 图 10 · 构建、缓存与启动

```mermaid
flowchart TD
  TS["TypeScript 与 PixiJS 8"] --> Build["Vite 构建"]
  Data["图集、地图、动作与 WGSL"] --> Build
  Studio["骨骼工坊与独立示例"] --> Build
  Build --> Release["两个入口 · 同一提交标识"]
  Release --> Site["HTTPS 静态站点"]
  Site --> Cache["游戏离线包 · 含共享模块和 Worker"]
  Site --> App["游戏首页"]
  Site --> Editor["tools/skeleton/studio/ · 在线编辑与试播"]
  Editor --> Draft["本地草稿与下载的角色包"]
  Draft --> Review["审核角色标识、格号和素材"]
  Review --> Data
  Cache --> App
  App --> GPU{"WebGPU 初始化和首帧成功？"}
  Main -->|设备丢失| Retry{"本次页面已尝试重建？"}
  Retry -->|否，保留模拟状态| GPU
  Retry -->|是| Compat
  GPU -->|成功| Main["PixiJS 8 与 WGSL"]
  GPU -->|失败| Compat["停止模拟并提示 WebGPU 要求"]
  Compat -->|手动重试| GPU
```

platform/web 提供浏览器事件、存储和设备能力，input 管理输入映射，audio 处理音频解锁，assets 解析资源 URL。网页入口按部署子路径解析资源，同一构建在桌面和移动浏览器运行。游戏存档独立于应用缓存，回滚静态产物时保留玩家进度。

构建从实际静态与动态依赖图中扣除工坊独占的脚本、样式和示例。游戏目录交付检查沿用同一份筛选结果，避免编辑器的引用掩盖正式游戏缺失的实现。Service Worker 只对游戏根路径和 `index.html` 导航返回游戏外壳。两个入口都写入 Actions 提供的 `GITHUB_SHA`。发布后按[网页发布复验](verification.md#网页发布复验)检查提交标识、实际交互、网络和控制台。

### 会话内决策与表现接线

```mermaid
flowchart LR
  A[application/sessions] --> C[characters 登记编号与批量决策]
  A --> D[data 技能与阶段预设]
  A --> B[combat 施法和命中回执]
  A --> U[audio 场景音源]
  B --> W[world 增量空间索引和风动画]
  S --> W
  C --> P[compute Worker 池]
  A --> S[scenes 冻结快照与灯光格]
  A --> E[effects 天气和冰系]
  A --> G[graphics WebGPU]
  S --> G
  E --> K[compute 内核]
```

```text
src/
  characters/monsters/enrollment.ts    登记、只读别名与归还
  combat/skills/casting.ts            每场独立施法命令与结束订阅
  combat/projectiles/membership.ts    验证并发布飞行成员
  combat/projectiles/roster.ts        校验初值与批量登记
  combat/projectiles/forecast.ts      登记预测页与回收迟到结果
  memory/arena/cpu/arena.ts           核对列区间与代次
  memory/pool/lifecycle.ts            准备新行后回收旧槽
  world/streaming/terrain.ts          切图清场与预取取消
  data/effects/presets.ts             元素阶段定义
  graphics/passes/world.ts            颜色与发光附件、合成顺序
  world/spatial/grid/targets.ts       跨批次更新格子
  characters/behavior/decisions/
    batch.ts              登记身份与采纳期限
    decision.worker.ts    隔离的批处理入口
    proximity.ts          按输入顺序生成候选
  effects/weather/shaders/
    rain.ts               雨滴
```

命中通知只读本次结果，衍生攻击延到下一模拟步，取消、换代和资源复用沿用会话身份。详见 [application](modules/application.md)、[characters](modules/characters.md) 和 [compute](modules/compute.md)。以下验收条件仍须分别举证。

### v1.15.3 接线与寿命

```mermaid
flowchart LR
  App[application 每局] -->|发布时 enterScene 并绑定本场订阅| Host[graphics WebGPU]
  App -->|读取冻结热区和操作意图| UI[ui 面板]
  App -->|技能前摇与弹道寿命| Data[data 冻结目录]
  App -->|每场施法与扫掠，追帧末步提交预测| Combat[combat 只读弹道]
  App -->|切场撤销动作与重取命令| Actors[characters 登记表]
  App -->|查询 worldSceneId 和只读遮挡| Scenes[scenes 场景展示]
  App -->|实际落点揭雾与切图清场| World[world 探索查询]
  App -->|导入保留探索位| Saves[saves 三槽]
  App -->|可撤销文件选择| Platform[platform web]
  Combat -->|候选掩码| Compute[compute 上传、临时区、回读各三槽]
  Compute --> Memory[memory Arena]
  Combat -->|整批登记数值列| Memory
```

目录树中的 `application/clocks` 决定一批固定步的末步，`application/sessions` 注入提交条件，`combat/projectiles` 仍在下一步校验，`compute/scheduling` 统一撤权后释放。`memory/pool` 在取完输入后检查行身份。`scenes/overworld` 提供场景标识，`graphics/webgpu` 在绘制前即可按此标识切换订阅。面板热区由 `ui` 各面板定义并在加载时冻结。

目录与允许依赖保持不变。场景标识包含会话与场景代次。重新进入同一张地图也会换订阅来源和战斗命令。目录树沿用上文的 application/sessions、characters/monsters、combat/projectiles 和 scenes/overworld。远处感知可降频，巡逻的随机决策、逐步碰撞和收益仍按固定步推进。调度器先失效再释放，读档候选准备失败时不替换原局。具体调用和错误处理见 [战斗](modules/combat.md)、[计算](modules/compute.md) 和 [应用](modules/application.md)。

沿用目录树中的 application/sessions、platform/web、scenes/prologue、scenes/overworld、compute/webgpu 和 world/streaming。sessions/cleanup.ts 是应用内部的同步清理函数。换局先撤销监听、写入和调度提交权限，再释放文件、地形和导航资源。换图重取命令，延迟动作在模拟步末复核场景。序章更新接收逻辑屏高，绘制不写剧情状态。场景只用已有碰撞查询裁剪尾迹，命中由 combat 决定。

## 系统验收标准

| 范围 | 通过条件 |
| --- | --- |
| 目录与协议 | tests/architecture 覆盖公开入口、禁止深层导入、无环依赖、业务类限制和每文件 500 行上限。合法调用通过，越界样例必须失败 |
| 领域隔离 | tests/unit 和 tests/integration 验证两局同编号角色互不影响，错误命令不改状态，重复命中只结算一次，换场、取消、销毁后无回调，兼容订阅不双发 |
| 内存 | 验证列对齐与越界、池耗尽、重复释放、代次复用、Arena 重置、在途槽保护。多次切图后占用回到稳定范围 |
| 计算 | 验证零元素、非整工作组、脏区间合并、回读过期、结果溢出、设备丢失和 CPU 补算。GPU 候选覆盖 CPU 命中，最终结算一致 |
| 性能 | tests/performance 对照 CPU、GPU 常驻和混合路径，逐级增加粒子、弹幕和状态数量，记录每帧上传与回读字节、调用数、池峰值、环形槽等待、CPU 与 GPU 耗时、P95 和内存分配。依据实测选择阈值 |
| 游戏模拟 | 相同输入与随机种子在关闭表现、表现故障和正常 WebGPU 显示下得到一致的伤害、掉落及任务结果 |
| 世界与交互 | 城镇和地牢碰撞、传送落点一致。键鼠与触屏结果一致，暂停不穿透，重复领奖和余额不足不改状态 |
| 渲染 | 确认实际后端为 WebGPU 并成功绘制自定义 WGSL 冲击波。强制初始化失败验证暂停与手动重试，不计入 WebGPU 通过 |
| 角色动画 | 从分件建立角色和新动作，交叉核对实时骨骼、烘焙图集与游戏挂点。两个同名动作能独立播放和取消。WebGPU 在正常入口和旧网址下均须通过实际游戏验收，普通批次不受影响 |
| 生命周期 | 打断施法和离开场景后无残留监听或挂点，设备丢失能重建或安全暂停，恢复时不重复结算 |
| 保存与发布 | 三槽旧档往返一致，写入失败不离场，更新不清档，已缓存版本能离线启动 |

记录浏览器版本、设备、视口、DPR、实际后端、特效档位、帧耗时和控制台及网络异常。覆盖桌面 Chrome、手机浏览器与禁用 WebGPU 的负例。

### 1.14 童年画册

`data/maps/pages.ts → application/sessions/pages.ts + relics.ts → scenes/overworld/pagePainting.ts` 表示数据流。场景通过 Presentation 查询 day 和 drawn(id)，不依赖 application。会话通过 saves 公开入口写入 v7 pages，旧档无标记。命令在模拟步内同步结算，场景更换清理受伤历史与延迟命中，未添加全局监听器。

[山麓街与历史书的数据流](../decisions/016.md#山麓街的警情与世界历史书)沿用现有目录和依赖。下图列出参与这条路径的目录，箭头指向使用的公开协议。

```mermaid
flowchart LR
  A[application/sessions] --> R[application/simulation-steps]
  R --> C[characters/npcs]
  R --> W[world/simulation]
  A --> W
  A --> S[saves/snapshots 与 migrations]
  A --> P[scenes/overworld]
  A --> U[ui/settings]
  P --> U
```

### 装备共鸣

[数据流与取舍](../decisions/017.md) · [玩家获得表](../design/player-guide.md#共鸣技能与衣裤)

```text
src/
  data/skills/resonance.ts       款式、技能和效果说明
  crafting/index.ts             熔炉材料和容量检查
  equipment/workshop.ts         生成独立实例
  combat/skills/resonance.ts     命中、控制和图形坐标
  application/sessions/trade.ts   熔炉结算与存档回滚
  application/sessions/battleControls.ts  技能释放与命中提交
  scenes/overworld/bladePainting.ts      像素轨迹
```

## 角色资产与场景调用

[五层架构、源目录和运行包](../decisions/021.md)定义工厂、共享角色库、数据与使用场景的依赖方向。
