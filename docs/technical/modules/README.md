# 领域模块协议

[技术架构](../architecture.md) · [架构测试](../verification.md)

目录决定领域边界。各页描述目标协议。生产构建按末级目录核验执行代码，具体接入与缺口见[验收记录](https://github.com/mizy/pixel-isekai/blob/d5bab70766a79c1f31f62b2516e44568d2aa76c5/docs/archive/architecture-review.md)。允许依赖仅指其他源码领域，且只通过公开入口。跨领域操作由调用方声明所需能力，application 注入实际实现。查询返回只读值，命令直接返回结果，事件仅供订阅。实例销毁时自动退订并归还自有租期。

| 领域 | 目录 | 状态归属 |
| --- | --- | --- |
| [游戏会话](application.md) | `src/application/` | 本局实例、时钟、随机序列与提交顺序 |
| [网页设备](platform.md) | `src/platform/` | 网页监听与设备接入 |
| [操作意图](input.md) | `src/input/` | 按住、边沿和焦点状态 |
| [场景](scenes.md) | `src/scenes/` | 标题、序章、大世界、地牢与结局各自的订阅和资源租期 |
| [内容定义](data.md) | `src/data/` | 角色、技能、物品、地图和表现定义 |
| [世界模拟](world.md) | `src/world/` | 区域、空间索引、世界时间和据点进度 |
| [角色](characters.md) | `src/characters/` | 生命、法力、位置、状态与行为记忆 |
| [战斗](combat.md) | `src/combat/` | 施法、弹道、冷却与命中去重 |
| [背包](inventory.md) | `src/inventory/` | 物品实例、数量与堆叠 |
| [装备](equipment.md) | `src/equipment/` | 槽位到物品的引用 |
| [交易](economy.md) | `src/economy/` | 货币余额、交易标记 |
| [制作](crafting.md) | `src/crafting/` | 制作批次与领取标记 |
| [掉落](loot.md) | `src/loot/` | 掉落实例与领取记录 |
| [成长](progression.md) | `src/progression/` | 有效操作、成长进度与已分配点数 |
| [任务](quests.md) | `src/quests/` | 任务阶段与领奖标记 |
| [对话](dialogue.md) | `src/dialogue/` | 会话游标 |
| [剧情](story.md) | `src/story/` | 剧情标记、序章与结局 |
| [存档](saves.md) | `src/saves/` | 槽位、版本和序列化协议 |
| [内存与实体句柄](memory.md) | `src/memory/` | CPU 和 GPU 页、槽位、代次与回收记录 |
| [批量计算](compute.md) | `src/compute/` | 绑定、任务队列、同步版本和在途租期 |
| [资源加载](assets.md) | `src/assets/` | 加载进度、缓存与引用计数 |
| [角色动画](animation.md) | `src/animation/` | 播放相位和过渡 |
| [技能与环境特效](effects.md) | `src/effects/` | 粒子、发射器与表现随机流 |
| [画面绘制](graphics.md) | `src/graphics/` | 相机、绘制通道、临时目标与渲染管线 |
| [声音播放](audio.md) | `src/audio/` | 音源和音量 |
| [玩家界面](ui.md) | `src/ui/` | 焦点、悬停、面板和滚动位置 |
