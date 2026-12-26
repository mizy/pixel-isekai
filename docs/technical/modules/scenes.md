# 场景 · scenes

[模块索引](README.md) · [目标目录](../../../src/scenes/) · [架构契约](../architecture.md)

公开入口为 `src/scenes/index.ts`（目标协议）。允许直接依赖：ui、animation、effects、graphics、audio、world、characters、combat、dialogue、assets、data、input。

| 契约 | 约束 |
| --- | --- |
| 输入 | 模式、区域、游戏公开接口 |
| 输出 | 场景实例、退出结果 |
| 独占状态 | 标题、序章、大世界、地牢与结局各自的订阅和资源租期 |
| 副作用与清理 | 退出取消任务、退订、释放场景引用 |
| 验收场景 | 进出地牢两次，命中只播放一次 |

## 内部目录

`dungeon/`、`ending/`、`overworld/`、`prologue/`、`title/`。仅供本领域内部组织实现。

## 运行时调用

createSceneSnapshot 复制世界或地牢的相机、角色与投射物。buildWorldSceneInput 将快照、图集和区块查询转换为 SceneInput。场景只向渲染层交付画面描述，无法发出战斗事件。切换区域时先让旧命中订阅失效，再清理粒子、飘字、弧光、目标和待执行动作。图形宿主的首帧提交前重新查询当前场景，避免异步初始化完成后显示旧区域。
