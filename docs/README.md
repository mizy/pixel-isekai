# 《像素尽头》文档目录

玩家从[玩家指南](design/player-guide.md)开始。开发时按下表选择一个维护位置，同一条规则只在负责人文档修改。其他页面用相对链接引用。版本号、测试数字和设计目标分别留在对应的发布、验收和设计记录中。

**[游戏系统设计 V2](design/game-spec.md) 是唯一玩法设计依据。** [六大玩法领域](design/game-spec.md#一整体游戏架构) · [角色与装备](design/game-spec.md#二角色与装备) · [底层统一规则](design/game-spec.md#八底层统一规则设计)。设计与实装有差距时，玩家指南说明当前可用行为，清单记录差距，技术协议只描述实际接口与限制。

## 产品与协作

| 想回答的问题 | 唯一维护位置 | 内容边界 |
| --- | --- | --- |
| 如何统一制作与 AI 验收 | [工作台入口](../tools/workbench/README.md) · [分期计划](project/factory-workbench.md) | 九类工厂、共用界面、数值实验与仿真验收规划 |
| 游戏由哪些系统组成 | [二级架构图](project/game-system-map.md) | 系统结构、玩家路径和依赖关系 |
| 做到哪了，下一项是什么 | [执行清单](project/pixel-isekai-todo.md) | 五色状态、优先级、里程碑、验收条件和协作进度 |
| 两章交付到哪里，谁负责 | [阶段目标](project/next-stage-goals.md) | 产品范围、责任边界、交付判据 |
| 每次发布包含什么 | [版本记录](project/releases.md) | 版本差异，不在这里排期 |

## 游戏设计

| 主题 | 维护位置 | 内容边界 |
| --- | --- | --- |
| 玩家的实际路径 | [玩家指南](design/player-guide.md) | 操作、路线和恢复提示 |
| 玩法约束 | [游戏系统设计 V2](design/game-spec.md) | 十章完整目标，含装备、技能、同伴、事件、远征与家园 |
| 世界与剧情 | [六章主线故事大纲](design/main-story.md) · [世界观设定集](design/world-bible.md) | 设定、角色动机、章节因果和用语 |
| 地图与探索 | [地图工厂](../tools/maps/README.md) · [发现点与坐标](design/map-details-v1.4.md) · [扩图参考](design/expand-map-v2-2026-12-22.png) | 地点索引和历史坐标，实际落点以地图数据为准 |
| 战斗与资源 | [敌人招式](design/enemy-combat.md) · [图集目录](design/monster-art-roster.md) | 前者维护招式与反制，后者维护素材、锚点和实战证据 |
| 手机横屏 | [界面与输入](design/game-ui.md) | 尺寸、安全区、交互与误触恢复 |

## 美术与制作

- [室内素材库](art/interior-isekai-art-library.md)定义通用尺寸、拼装和遮挡。[遗忘画室](art/forgotten-studio-art.md)只写该场景的环境语言和专属资源。
- [角色骨骼](art/character-rigs.md)定义绑定，[四向骨骼动作库](../tools/art/hero-four/README.md)供新动作制作，[骨骼工坊](art/rig-studio.md)维护存量工程，[动画验收](art/web-animation-review.md)说明检查方法。
- [AI 生产管线](art/ai-pipeline.md) · [参考图](art/style-key-v1-2026-12-22.png) · [风格参数](art/style-key-v1.json) · [晨曦提示词](art/dawn-prompts.json) · [半身像](art/cast-portraits.txt)
- [许可与署名](art/credits.md) · [逐项素材清单](art/asset-manifest.md)

## 工程与验证

- [工程架构](technical/architecture.md)维护目录、依赖和跨域约束。[领域索引](technical/modules/README.md)通往 26 份接口协议，每份只管理本域输入、输出、状态和清理。
- [运行与故障恢复](technical/runtime.md)面向使用者。[存档协议](technical/modules/saves.md)维护版本和迁移。[数值引擎](technical/pixel-balance-engine.md)维护证明范围与分析方法。[战斗仿真与回放](technical/battle-simulation.md)说明无渲染对战、配置和回放文件。
- [智能 AI 架构](technical/character-ai.md)规划共享生活决策、参数化角色工厂、全角色气泡和批量验收。
- [战斗表现系统](technical/combat-presentation.md)说明角色动作、武器挂点、命中反馈和声音如何在游戏与回放中复用。
- [验证手册](technical/verification.md)说明怎么复现。[发布门禁](technical/release-gate.md)说明何时允许交付。[线上复验](technical/verification.md#网页发布复验)核对实际部署的版本和可玩路径。

## 历史与追溯

[归档索引](archive/README.md)收录旧方案、制作样板、测试记录与当时的决策。历史数字只适用于记录中的版本。旧稿由固定提交追溯，不在当前目录保留平行方案。

## 按任务选工具

从[当前状态](../STATUS.md)和[能力矩阵](../benchmarks/MATRIX.md)定位问题。只读对应入口和关联原文。跨域结论进入[架构决策](decisions/README.md)，外部资料与推导见[研究](research/README.md)和[数学](mathematics/README.md)。

|入口|用途|
|---|---|
|[玩法设计](../.agents/skills/pixel-game-design/SKILL.md)|评审新玩法、成长、职业组合或两章范围，确定玩家选择与规则复用|
|[技术架构](../.agents/skills/pixel-architecture/SKILL.md)|拆分模块、评审依赖与生命周期或记录架构决策|
|[统一世界规则](../.agents/skills/pixel-world-rules/SKILL.md)|实现实体、材质反应、物理接触和来源无关的统一游戏规则|
|[战斗与表现](../.agents/skills/pixel-combat/SKILL.md)|处理战斗命中、消耗、连段、盾反、技能取消和表现时钟|
|[角色智能](../.agents/skills/pixel-ai/SKILL.md)|调整 NPC 感知、人格、效用决策、记忆或战斗策略|
|[AI 仿真竞技场](../.agents/skills/pixel-ai-arena/SKILL.md)|配置单挑、队伍、混战、跨地图对战和确定性回放|
|[数值验证](../.agents/skills/pixel-balance/SKILL.md)|评估装备收益、伤害边界、掉落期望与异常组合|
|[世界观与剧情](../.agents/skills/pixel-worldbuilding/SKILL.md)|设计区域、两章剧情、角色动机与选择延续|
|[横屏交互](../.agents/skills/pixel-ui/SKILL.md)|设计和验收 HUD、行囊、触控操作与移动端布局|
|[工程交付](../.agents/skills/pixel-delivery/SKILL.md)|运行项目门禁、核验生产构建、检查版本与部署证据|
|[MZ Animate](../.agents/skills/mz-animate/SKILL.md)|[独立工具接入](../tools/art/hero-motion/README.md) · 分件装配、骨骼动画、网格形变、工作台与导出|
|[世界地图](../.agents/skills/world-map/SKILL.md)|地表候选、河网山系、街巷、野外与通行审核|
|[角色工厂](../.agents/skills/pixel-character-factory/SKILL.md)|五向拆件、统一角色配置、八向拼装与游戏对照|
|[美术工厂](../.agents/skills/pixel-art-factory/SKILL.md)|分件、骨骼、动作、纹理与审片|
|[特效工厂](../.agents/skills/pixel-vfx-factory/SKILL.md)|元素、粒子、流体和技能视觉原子|
|[能力评测](../.agents/skills/pixel-benchmark/SKILL.md)|评测场景、反例、快照与退化|
|[内容生产](../.agents/skills/pixel-content-production/SKILL.md)|按现有接口接入装备、怪物、任务和场景|
