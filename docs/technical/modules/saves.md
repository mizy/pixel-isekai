# 存档 · saves

[模块索引](README.md) · [目标目录](../../../src/saves/) · [架构契约](../architecture.md)

公开入口为 `src/saves/index.ts`（目标协议）。允许直接依赖：data、inventory、quests。

| 契约 | 约束 |
| --- | --- |
| 输入 | 已提交的领域快照、槽位与存储能力 |
| 输出 | 迁移校验后的 v7 数据、明确的写入结果 |
| 独占状态 | 槽位、版本和序列化协议 |
| 副作用与清理 | 通过注入能力读写，禁止持有活实体 |
| 验收场景 | 坏档和未来版本不覆盖现有槽，写失败不退出 |

## 内部目录

`migrations/`、`slots/`、`snapshots/`、`validation/`。仅供本领域内部组织实现。

## 输入与版本边界

应用层每局创建一次 `createSlotStore(devices.storage)`，菜单、读写与调试共用它。槽位只使用 getItem、setItem 和 removeItem。存储被禁用或配额不足时写入返回 false，读取缺失或损坏的槽位返回 null。validation/parse 解析 JSON 并转换错误，validation/fields 负责标量校验。migrations/normalize 迁移阶段、区域坐标、装备、探索与夜潮字段，使用 snapshots/slots 的版本、契约和默认值。摘要和默认记录不依赖浏览器。重复规范化不得再次移动旧角色或跳过主线阶段。详见 tests/integration/save-migrations.test.mjs。

首领首次死亡时先结算奖励、剧情标记和任务阶段，再进入胜利对话。此时的页面离开和定时存档均可得到完整的地表进度。普通地牢退出时如果已有槽位且写入失败，保留现场和原朝向，允许在出口再次尝试。导入流程在选档页面退出、切槽、开始新局和销毁时取消。

### 空槽、损坏数据和离页

写入前调用 `slots.inspectSlot(i)`。只有 `empty` 允许新游戏直接写入。`readable` 携带已校验的数据，`unreadable` 覆盖损坏、未来版本及存储访问失败。后两者都需要明确确认才能覆盖。查询不写入，展示和继续游戏仍可使用 `readSlot` 和 `listSlots`。读档完成恢复后才绑定可写槽位。死亡到复活之间保留上一份存档，复活位置和首次死亡标志一并结算后再保存。见[存档生命周期测试](../../../tests/integration/save-lifecycle.test.mjs)。

## 三槽边界和旧会话

validSlot 只接受整数 0 至 2。非法槽 inspectSlot 返回 unreadable，readSlot 返回 null，写入或导入失败，删除无存储操作。应用用 `createSlotStore(storage, active)` 注入本局写权限，退出后仍可只读检查。旧异步回调在选档取消或换局后失效。读档复制合法的 v6 explored 数组，初次查询不补写探索位。未提供有效探索数据时沿用迁移与初始化规则。

v7 pages 为可选字符串标记列表，旧档补空。应用按槽复制，战斗历史不写盘。

pageCooldowns 保存指环和撤销剩余秒数，上限分别为 90 和 15。旧档均从零开始。临时命中、怪物引用和位移历史只在当前场景生效。

## 基础系统 v1.15.0

v7 可选 skills.power 和 skills.guard 限 0 到 3，equipment.sheathed 只在有武器时有效。skillCooldowns 按合法技能 ID 及基础冷却上限归一化。旧档默认属性为零、武器正常装备、冷却为零。技能槽按原顺序去重补齐。

文件导入和读档是两个操作。导入只保存规范化的原探索记录，空记录保持未探索。应用读档完成碰撞修正后才揭开实际落点，原阻挡坐标不增加探索位。格式和依赖不变。
