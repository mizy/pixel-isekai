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
