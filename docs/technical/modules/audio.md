# 声音播放 · audio

[模块索引](README.md) · [目标目录](../../../src/audio/) · [架构契约](../architecture.md)

公开入口为 `src/audio/index.ts`（目标协议）。允许直接依赖：assets、data。

| 契约 | 约束 |
| --- | --- |
| 输入 | 音乐意图、环境状态与音效通知 |
| 输出 | 播放结果与停止能力 |
| 独占状态 | 音源和音量 |
| 副作用与清理 | 播放与停止，离场释放音源 |
| 验收场景 | 设备恢复不重播旧命中 |

## 内部目录

`ambience/`、`music/`、`sounds/`。仅供本领域内部组织实现。

音乐时间与播放游标按 AudioEngine 实例隔离，music 从 data 的原有只读音序读取。ambience 生成每台设备独立的共享噪声缓冲，sounds 合成音效。页面隐藏时 `audio.setHidden(true)` 淡出主增益并丢弃新音效，返回时跳过错过的调度。销毁清理音源引用与上下文，迟到的解锁事件不能重建已销毁设备。

`AudioEngine(devices)` 从调用方取得 openAudio 和 storage。未注入时保持无声，存储不可用时开关只在本局生效。音频域不读取窗口对象。主机提供输出设备，音频域独占本局播放调度、音量与关闭操作。

## 场景音效释放

`audio.stopScene()` 同步停止并断开本实例仍在播放或等待开始的振荡器和噪声源，重复执行安全。自然结束时移出集合，背景音乐保持自己的调度。切图由 application 调用，页面隐藏和销毁由引擎调用。接口不返回设备对象，不增加领域依赖。见 audio-lifetime 回归。

### [战斗表现](../combat-presentation.md)

`AudioEngine.battle(cue)` 播放挥击或命中。变体与同类音效间隔归当前实例，未解锁、隐藏、静音或销毁时忽略通知。`stopScene()` 取消待发声源并重置间隔。
