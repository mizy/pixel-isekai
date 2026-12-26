# 游戏会话 · application

[模块索引](README.md) · [目标目录](../../../src/application/) · [架构契约](../architecture.md)

公开入口为 `src/application/index.ts`（目标协议）。允许直接依赖：platform、input、scenes、data、world、characters、combat、inventory、equipment、economy、crafting、loot、progression、quests、dialogue、story、saves、memory、compute、assets、animation、effects、graphics、audio、ui。

| 契约 | 约束 |
| --- | --- |
| 输入 | 玩家意图、时间增量、平台能力 |
| 输出 | 已提交的模拟步、场景切换结果 |
| 独占状态 | 本局实例、时钟、随机序列与提交顺序 |
| 副作用与清理 | 组装和逆序释放领域，提交后才通知和保存 |
| 验收场景 | 同一输入在不同帧率得到相同规则结果，取消预览不影响正式局 |

## 内部目录

`clocks/`、`player-intents/`、`random-streams/`、`sessions/`、`settlements/`、`simulation-steps/`。仅供本领域内部组织实现。

## 已接入的入口与调用约定

- `createClock()` 已接入网页主循环。输入秒数，每步回调收到 dt 与 tick，失焦隐藏时暂停并清空累积。游戏内的三类玩法随机和特效随机改用 `createRandomStreams(seed)`，同一种子的历史抽样顺序会改变。
- `createSession<Intent>(seed, bytes)` 是一局模拟的组装入口。enqueue 保存边沿意图，advance 提供仅本步有效的命令数组，回调中新命令推迟到下一步。各领域只注入所需能力，禁止传递整个 session。
- commit 先预检，失败按逆序回滚已尝试的写入。预检不得写入。snapshot 在模拟步或提交区内拒绝采集。dispose 取消任务并重置本局 CPU 页。网页端交易已使用 commit。存档由会话采集，交给 saves 规范化并持久化。
- 网页用 `Input(runtime.enqueue)` 把键盘、虚拟按钮和摇杆方向边沿送入 player-intents。clocks 决定模拟步，simulation-steps 依序交给输入所有者，连续按住状态通过查询取得。失焦与隐藏取消本代输入，顿帧期间按键保留到下一次实际消费。
- 页面生命周期由 platform 统一绑定，切后台暂停输入、音频和模拟。设备丢失先恢复 Canvas，下一帧只允许重建一次 Pixi 宿主。若再次失败则保留 Canvas，销毁宿主时断开弹道预测设备，旧代次回调不允许重新连接。

## 网页装配与重开

Game 装配玩家动作、经验结算、NPC 行动、拾取、菜单与场景命令。UI 持有菜单焦点，dialogue 持有对话游标，progression 持有等级、经验、技能和点数。菜单装配只连接各工厂，不持有第二份状态。新局切换角色代次并重设光标，旧的运动、生命、冷却命令失效。生产玩家视图为冻结的只读属性，开发预览通过显式选项启用旧的调试赋值入口。

平台设备由应用注入音频和存档。画质偏好由平台查询，低配置和全量特效共享行为和掉落规则。浏览器页面关闭会移除本局的本地预览对象，旧页面的清理不会删除新会话。

本地调试桥的 diagnostics() 按需读取当前模拟步、命中订阅数量、怪物与弹道同存峰值、在途预测数和碰撞网格快照。它不提供发布或改变订阅的命令。运行时不会导入 tools 或 tests。
