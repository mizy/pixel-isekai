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

`mountTouchControls(handlers, icons)` 返回本页的 TouchControlHandle。调用 `handle.cancel()` 释放按键与摇杆并保留 DOM。重复取消没有第二次抬起通知。已排队的旧回调即使指针编号复用也无效。`destroy()` 还移除根节点。应用随后调用 `input.cancel()` 使旧键盘、点击和轴输入失效，按键自动重复不能恢复已经取消的按压。

Input 返回冻结的命令和查询表。setTouchMode、setPanelOffset 修改坐标策略，rebindPointerTarget 切换当前画布。dispose 清除键鼠监听和按住状态。触摸控件的 destroy 释放对应输入。长按连击仅由模拟步推进。

应用把界面模式、页签和三枚技能槽的按键传给 `touchActions(id, mode, panelTab, slots)`，由 bindings 返回本次逻辑键。松开时使用按下时记住的键，防止切换菜单留下按住状态。pointer 独占画布监听、坐标变换和一次性点击，换画布、失焦或销毁时丢弃未消费的点击。键盘与触屏不读取游戏会话。

触控层通过 `mountTouchControls(handlers, icons)` 接收只读的普攻、药水、交互、行囊和暂停格号，无需导入 data。返回值的 `update(state)` 将 `attackLocked`、`potions`、三个槽的格号与冷却映射为 DOM 图案和角标。锁定优先于冷却和法力不足，按下仍转发原操作，由玩法判定结果。面板和标题隐藏触控层，`destroy()` 释放按键、摇杆与节点。

## 基础系统 v1.15.0

Input(enqueue, canAttack) 接受可选游玩状态查询。允许时画布鼠标左键映射为 J，菜单保留逻辑坐标点击。释放、取消、失焦、换画布和销毁会清除相应按住状态。触屏只发送按下和释放，连击由应用步进。

`movementVector(down, axis)` 只读取当前已归一化死区后的触控摇杆和键盘方向。摇杆非零时优先，否则合成 WASD / 方向键；完全相反按键抵消。行走与显式方向技能共用这个无状态查询，技能域自行决定是否把向量归一为承诺方向，输入域不写入角色或战斗状态。

横屏药水在摇杆旁，普通技能在右手区，画笔在普攻上方。游玩时 `touchActions('brush', ...)` 对应 F，药水对应 H。会话通过 `brushSlot` 标记重复的改写槽，触控层只隐藏重复入口，保留存档槽位与原键位。
