# 游戏内容生产架构

这张图表达生产协作和数据流。代码依赖看[技术架构](../../../../docs/technical/architecture.md)，当前分工看[交付边界](../../../../docs/project/next-stage-goals.md)，完成度只看[项目清单](../../../../docs/project/pixel-isekai-todo.md)。下列 K、T 编号用于定位能力，不代表新增模块或菜单。

```mermaid
flowchart TD
    D["V2 玩家选择与可观察结果"] --> C["内容定义 · 物品、招式、遭遇、任务、场景"]
    C --> A["Dot · 装备、技能、遭遇、对白、场景、美术与实测"]
    C --> B["Codex · 核心规则、公共接口与生产工具"]
    A -->|复用现有数据协议| R
    A --> F["高清 2D 美术工厂 · 枢轴、动作、图集、回退"]
    B --> R["领域所有者 · 属性 → 条件 → 效果 → 事件"]
    F --> P["资源登记与表现绑定"]
    R --> G["正式游戏 · 玩家输入"]
    R --> S["无渲染仿真 · AI 或固定输入"]
    R --> V["自动化验证 · 正反例与边界"]
    P --> G
    P --> Q["回放播放器 · 只读"]
    S --> Q
    G --> E["对照实际状态、事件、帧与成本"]
    S --> E
    V --> E
    Q --> E
    E -->|资源或动作问题| A
    E -->|规则或工具问题| B
```

图中三条运行路径共享结算。正式游戏由 WebGPU 宿主驱动，Canvas 可用于离屏素材和 HUD。无渲染仿真不依赖贴图和音频。回放可展示结果，不拥有角色、任务或奖励状态。

新道具、场景物体和技能先按 [V2 世界规则](../../../../docs/design/game-spec.md#83-世界规则优先于技能规则)描述玩家操作与物体条件。复用 [BODIES、材质与场景实体](../../../../docs/technical/modules/world.md#场景物理与组件)。例如技能生成石头、角色踢石和投掷只提交初始状态和冲量，同一接触不按来源再乘伤害。第二种材质、打空、取消、遮挡、换区和重复通知都要实测。用 `pnpm simulate physics` 与[对照回放](../../../../docs/technical/battle-simulation.md#世界物理对照)核对真实提交。

## 核心能力定位

| 入口 | 内容方提供 | 核心方维护的不变量 |
|---|---|---|
| K01 统一规则、K02 战斗生命周期 | 属性来源、触发条件、目标、动作阶段、取消点 | 结算使用真实时钟，受击、打断、死亡与退场分开。视觉退场不续命 |
| K03 资源、K05 信息可读性 | 资源清单、缺失回退、脚点、轮廓、动效 | 区分加载器可选项与离线安装策略。用动作、气流和材质读招，避免名称和前景遮挡 |
| K04 存档、K06 结算 | 稳定实例 ID、来源、首次和重复收益 | 满栏、取消与读档有明确结果，不重复扣费或发奖 |
| K07 身份、K08 决策、K10 社会关系 | 个体经历、可感知事实、喜好、目标 | 认知有来源，行为能解释，未目击者不能凭空知道事实 |
| K09 寻路、K11 阵营队伍、K12 自主战斗 | 合法站位、可用装备、队友需求、撤退条件 | 沿正式碰撞与可用性查询行动。仿真编组不等于冒险已开放招募 |
| K13 离屏世界、K14 事件与任务 | 时间、区域、进度、依赖与失败去向 | 复访与重载结果一致，离屏推进不重复结算。先核对当前支持范围 |

## 如何选证据

| 改动 | 可用入口 | 需要额外证明的边界 |
|---|---|---|
| 配置、引用、素材 | `pnpm check:content`，T10 [美术工厂](../../pixel-art-factory/SKILL.md) | 登记后看实际机位与单图损坏回退，审片不证明自然可达 |
| 战斗、动作与策略 | T01 [固定步仿真](../../../../docs/technical/battle-simulation.md)、`pnpm replay`、T02 `pnpm simulate drills --seed 41 --runs 3` | 用同场景比对命中时点、血量和中断。重跑一致只证明仿真可复现 |
| 收益与成长 | T03 [平衡引擎](../../../../docs/technical/pixel-balance-engine.md) 的 `pnpm balance` | 区分证明、有限枚举和抽样。T05 长期经济需要记录净流入、消耗与库存，单场伤害无此结论 |
| 路线与任务 | T04 `tests/e2e/natural-route.mjs` 的 `runRoute`、`tests/e2e/thread-knight.mjs` | T07 检查条件可达、失败恢复和二次进入。分段旧档无法证明全新档通关 |
| NPC 与世界 | T06 人物行为用 `tests/integration/garden.test.mjs` 和 `tests/e2e/garden.mjs`，据点收益与昼夜用 `tests/integration/world-simulation.test.mjs` | 对照目击与未见、受阻与恢复、离开与重逢。局部步进不能推出全世界持续运行 |
| 平台与存档 | T08 `pnpm test:stability`、`pnpm test:offline`，T09 `node --test tests/integration/save-lifecycle.test.mjs tests/integration/save-migrations.test.mjs` | 按改动补冷启动、断网升级、反复切区、旧档、断写恢复。环境与构建前提见[验证手册](../../../../docs/technical/verification.md) |

T04–T09 是验证方向，现有脚本各有范围。找不到对应执行器时先用领域专项固定最小样本，明确标出尚未验证的范围。

## 可复现实例

从仓库根目录生成独立批次，避免覆盖旧证据。石像守护者用于检查仿真和回放链路。验证其他玩法时换成相应场景。

```sh
mkdir -p .verify
out=$(mktemp -d .verify/content-skill-XXXXXX) &&
  pnpm simulate stone --seed 41 --out "$out" &&
  pnpm simulate verify --out "$out"
```

记录输出目录、源码摘要是否相同和首次差异。可用 `pnpm replay` 导入该目录的 `000.replay.json`。对照实际游戏时先固定地图、规则、装备与合法输入，再定位首个不一致的固定步。若目标是检查视觉绑定，同时看危险提示、伤害发生与收势是否对应。
