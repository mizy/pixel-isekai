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

Input 返回冻结的命令和查询表。setTouchMode、setPanelOffset 修改坐标策略，rebindPointerTarget 切换当前画布。dispose 清除键鼠监听和按住状态。触摸控件的 destroy 同时取消连按定时器。
