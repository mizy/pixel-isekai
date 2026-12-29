# 《像素尽头》文档目录

玩家从[玩家指南](design/player-guide.md)开始。开发时按下表选择一个维护位置，同一条规则只在负责人文档修改。其他页面用相对链接引用。版本号、测试数字和设计目标分别留在对应的发布、验收和设计记录中。

**[游戏系统设计 V2](design/game-spec.md) 是唯一玩法设计依据。** [六大玩法领域](design/game-spec.md#一整体游戏架构) · [角色与装备](design/game-spec.md#二角色与装备) · [底层统一规则](design/game-spec.md#八底层统一规则设计)。设计与实装有差距时，玩家指南说明当前可用行为，清单记录差距，技术协议只描述实际接口与限制。

## 产品与协作

| 想回答的问题 | 唯一维护位置 | 内容边界 |
| --- | --- | --- |
| 游戏由哪些系统组成 | [二级架构图](project/game-system-map.md) | 系统结构、玩家路径和依赖关系 |
| 做到哪了，下一项是什么 | [执行清单](project/pixel-isekai-todo.md) | 五色状态、优先级、里程碑、验收条件和协作进度 |
| 两章交付到哪里，谁负责 | [阶段目标](project/next-stage-goals.md) | 产品范围、责任边界、交付判据 |
| 每次发布包含什么 | [版本记录](project/releases.md) | 版本差异，不在这里排期 |

## 游戏设计

| 主题 | 维护位置 | 内容边界 |
| --- | --- | --- |
| 玩家的实际路径 | [玩家指南](design/player-guide.md) | 操作、路线和恢复提示 |
| 玩法约束 | [游戏系统设计 V2](design/game-spec.md) | 十章完整目标，含装备、技能、同伴、事件、远征与家园 |
| 世界与剧情 | [世界观设定集](design/world-bible.md) | 设定、角色动机、章节因果和用语 |
| 地图与探索 | [发现点与坐标](design/map-details-v1.4.md) · [扩图参考](design/expand-map-v2-2026-12-22.png) | 地点索引和历史坐标，实际落点以地图数据为准 |
| 战斗与资源 | [敌人招式](design/enemy-combat.md) · [图集目录](design/monster-art-roster.md) | 前者维护招式与反制，后者维护素材、锚点和实战证据 |
| 手机横屏 | [界面与输入](design/game-ui.md) | 尺寸、安全区、交互与误触恢复 |

## 美术与制作

- [室内素材库](art/interior-isekai-art-library.md)定义通用尺寸、拼装和遮挡。[遗忘画室](art/forgotten-studio-art.md)只写该场景的环境语言和专属资源。
- [角色骨骼](art/character-rigs.md)定义绑定，[骨骼工坊](art/rig-studio.md)说明制作操作，[动画验收](art/web-animation-review.md)说明检查方法。
- [AI 生产管线](art/ai-pipeline.md) · [参考图](art/style-key-v1-2026-12-22.png) · [风格参数](art/style-key-v1.json) · [晨曦提示词](art/dawn-prompts.json) · [半身像](art/cast-portraits.txt) · [背面](art/cast-back.txt)
- [许可与署名](art/credits.md) · [逐项素材清单](art/asset-manifest.md)

## 工程与验证

- [工程架构](technical/architecture.md)维护目录、依赖和跨域约束。[领域索引](technical/modules/README.md)通往 26 份接口协议，每份只管理本域输入、输出、状态和清理。
- [运行与故障恢复](technical/runtime.md)面向使用者。[存档协议](technical/modules/saves.md)维护版本和迁移。[数值引擎](technical/pixel-balance-engine.md)维护证明范围与分析方法。[战斗仿真与回放](technical/battle-simulation.md)说明无渲染对战、配置和回放文件。
- [战斗表现系统](technical/combat-presentation.md)说明角色动作、武器挂点、命中反馈和声音如何在游戏与回放中复用。
- [验证手册](technical/verification.md)说明怎么复现。[发布门禁](technical/release-gate.md)说明何时允许交付。[线上复验](technical/verification.md#网页发布复验)核对实际部署的版本和可玩路径。

## 历史与追溯

[归档索引](archive/README.md)收录旧方案、制作样板、测试记录与当时的决策。历史数字只适用于记录中的版本。旧稿由固定提交追溯，不在当前目录保留平行方案。
