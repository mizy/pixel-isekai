# 存档 · saves

[模块索引](README.md) · [目标目录](../../../src/saves/) · [架构契约](../architecture.md)

公开入口为 `src/saves/index.ts`（目标协议）。允许直接依赖：data、inventory、quests。

| 契约 | 约束 |
| --- | --- |
| 输入 | 已提交的领域快照、槽位与存储能力 |
| 输出 | 迁移校验后的 v8 数据、明确的写入结果 |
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

原有 POI 状态（兼容 v6 并迁移至 v7）可选保存 `travelerOutcome`（helped/rested/directed）；迁移只接受森林旅人 POI 且 found/opened 为真时的合法枚举值，旧档缺省和其他 POI 均不添加此字段。没有选择的旧档沿用首次已开启状态，不重复初始金币；临时对话与选择面板不入档。v6 明确返城（directed/rested）或非后日谈已访问的旧档迁移补 rescued；v6 后日谈无结果不假定返城；现有 v7 标记原样保留，新的 v7 opened/未决定不推断返城；directed/rested 或北山道已访问明确可恢复返城，给药等待不会自行返城。


## v8 区域持久化

第一页坐标和地牢存档语义保持兼容。完成第一页终章并进入后日谈后，真实第二页访问保存可选 `region: {id:"faded-valley",x,y}`（区域局部坐标），`player.x/y` 始终为安全的第一页返回点。旧 v1–v7、未知 ID、非法坐标、未进入后日谈的输入丢弃 region，仍恢复第一页。读档先准备真实地形并检查落点，阻塞则安全回入口。进入、退出先调用唯一 saveSlots owner 保存未来完整快照，成功再改变活动区域，失败保留位置、区域和短期画册历史。活实体、图块、UI、撤销历史均不写盘；第一页夜潮和时钟在访问期间冻结。第二页剧情和一次性决定由 P3 后续增量实现，不在本契约内伪造进度。

v8 增量 `quest.valleyChoice` 仅接受有效 lamp/memory、stage10、epilogue、portalUsed；旧 v1–v7、未知选择或未有合法前提一律不继承该字段。它是一次性完成终态，未选不生成假默认。选择确认前写未来完整快照，写成功后同步提交 owner；取消/写拒绝不改变终态；重载只恢复已持久化结果。槽位摘要明确区分「失色河谷」「二章已落笔」与普通后日谈。灯下休息先保存未来 hp/mp 再回满，不修改资源。

v8 本页永久 mark valley_bridge 只有在 stage10/epilogue/portalUsed 的合法 v8 中接受。旧版本/非法阶段去掉保留 mark，其他第一页画册标记保持。桥上正常读档使用修复 terrain 保留位置；若合法 region 的 mark 缺失导致局部落点变为阻塞，restoreValley 使用安全入口恢复，v7 仍回第一页。米拉等原页 learn_bridge 不被第二页修复命令改变。

v8 增量 valley_guard_defeated 永久 mark 与固定资源奖励一并写入既有稳定快照。普通读档不序列化活怪物，只根据该 mark 恢复“未击败重建一只/已击败不再生成”；旧版本或非法前提不认该 mark。死亡、返回、场景解除必须释放本页敌人，不修改第一章夜潮/任务事实。

v8 的可选字段 `equipment.finds` 保存已获得长枪词条的 rolls 和可选 selected。无此字段沿用基础武器。读档时仅持有长枪才保留收集记录，去重并丢弃未知档位，选中值须属于已收集列表且当前武器为长枪。保存不包含可篡改的加成数值。

### 装备随机序列

v8 可选 `gearRolls` 只存制造 `forge`、猎装 `hunt` 两个无符号 32 位整数。范围含 0 和 4294967295。任一缺失、类型错误或越界都丢弃整组，保留已有的物品。旧档用同一世界种子和已记录的游玩时长恢复稳定起点。换浏览器、换槽、重复导入不会改变同一操作序列的下一次结果。换配方或改变抽取顺序仍可能得到不同物品。离线文件可编辑，这项机制不提供防篡改保证。

### 衣裤与传奇

可选 equipment.kit 记录 items、marks、armor、ring。读档经 readKit 过滤非法词条、错槽和重复实例，无字段按空仓。派生加成及临时确认不写档，既有档无需升级。

### 横屏战斗界面

读档用 combatSlots 迁移旧画笔槽，技能冷却仍按原 ID 读取。

### v8 酒馆访问

沿用 `region` 可选字段。已完成序章的 v8 存档允许 `{id:"moon-deer-tavern",x,y}`，玩家主坐标保持门外返回点。未标区域的旧档不推断室内。非有限坐标忽略区域，有限但越界或压在家具上的脚点改用安全入口。返回点须在原门交互范围内且可通行，否则回退到原门。图片不可用时恢复室外。出门成功后去掉区域字段，不触发河谷或重新结算对话。

v8 同一 `region` 支持 `morningstar-guild`。既有门外坐标、房内脚点、有效ID校验和缺资源退回室外规则不变；不会从未标记的旧档推断进入室内。

同一 v8 可选 `region` 增加合法 `morningstar-smithy` ID，无新增字段；门外返回点仍在主世界坐标，武器和金币仍由原会话持久化。

v8 可选 region 支持 `star-tower`；露娜教学状态仍由原 fireLearned 字段持久化。室内脚点、朝向和门外坐标使用原控制流程，未增加存档版本。

## 药园居民

SaveData.garden 可选，类型取自 data.GardenSave。normalizeSave 只接受两位居民和三株月光草的有限记录，丢弃未知来源、过期小事与无效计时。缺字段返回无药园经历的旧档，不用 savedAt 推进约定。存储副作用仍归原槽位入口。

河谷存档的可选 studio 字段标识厅室，旧档无字段时仍处河谷。已过关页与唯一结局独立校验。equipment.loadouts 仅恢复仍可用的实例编号，不按同名替换。

equipment.tone 和 loadouts 各项的 tone 可省略，旧档按 neutral 处理。shelter 和 bind 为另两种合法值。非法当前值回到均衡，非法方案单独剔除，防止错误替换。

可选 practice 保存起算等级 from、有效遭遇计数 encounters 和最近六场 recent。缺失或整个字段非法时以恢复后的等级起算，保留技能和原余额，不追溯奖励。派生比例、伤害加成、未结动作及弹体身份不落盘。

## 童年画笔与技能

normalizeSave 把旧 skills.rewrite 的 0–3 点返还到 skillPoints（上限 999），再清零旧级别。存档保留合法画法 ID，应用层 applySave 将超出等级的当前画法退回均衡，保留配装记录和原冷却。

`createMemorySlots(data)` 复用同一槽位校验与读写流程。每次独立创建，只写本局内存，销毁试验后不保留槽位。
