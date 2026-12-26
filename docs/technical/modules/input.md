# 操作意图 · input

[模块索引](README.md) · [目标目录](../../../src/input/) · [架构契约](../architecture.md)

公开入口为 `src/input/index.ts`（目标协议）。允许直接依赖：无。

| 契约 | 约束 |
| --- | --- |
| 输入 | 按键、指针、触控与绑定设置 |
| 输出 | 按模拟步编号的操作意图 |
| 独占状态 | 按住、边沿和焦点状态 |
| 副作用与清理 | 失焦清除，禁止直接移动角色 |
| 验收场景 | 同帧多个模拟步不重复施法 |

## 内部目录

`bindings/`、`keyboard/`、`pointer/`、`touch/`。仅供本领域内部组织实现。

## 运行时调用

`mountTouchControls(handlers)` 返回本页的 TouchControlHandle。调用 `handle.cancel()` 停止长按定时器，释放按键与摇杆并保留 DOM。重复取消没有第二次抬起通知。已排队的旧回调即使指针编号复用也无效。`destroy()` 还移除根节点。应用随后调用 `input.cancel()` 使旧键盘、点击和轴输入失效，按键自动重复不能恢复已经取消的按压。

Input 返回冻结的命令和查询表。setTouchMode、setPanelOffset 修改坐标策略，rebindPointerTarget 切换当前画布。dispose 清除键鼠监听和按住状态。触摸控件的 destroy 同时取消连按定时器。

应用把界面模式、页签和三枚技能槽的按键传给 `touchActions(id, mode, panelTab, slots)`，由 bindings 返回本次逻辑键。松开时使用按下时记住的键，防止切换菜单留下按住状态。pointer 独占画布监听、坐标变换和一次性点击，换画布、失焦或销毁时丢弃未消费的点击。键盘与触屏不读取游戏会话。
