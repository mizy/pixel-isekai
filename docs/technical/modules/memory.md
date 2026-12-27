# 内存与实体句柄 · memory

[模块索引](README.md) · [目标目录](../../../src/memory/) · [架构契约](../architecture.md)

公开入口为 `src/memory/index.ts`（目标协议）。允许直接依赖：无。

| 契约 | 约束 |
| --- | --- |
| 输入 | 作用域、容量、用途和字段布局 |
| 输出 | 受限切片、版本句柄与统计 |
| 独占状态 | CPU 和 GPU 页、槽位、代次与回收记录 |
| 副作用与清理 | 分配、标脏和按提交完成信号回收 |
| 验收场景 | 旧句柄、错误作用域、重复释放、在途复用均拒绝 |

## 内部目录

`arena/`、`arena/cpu/`、`arena/gpu/`、`handles/`、`layout/`、`pool/`、`tracking/`。仅供本领域内部组织实现。

## 当前分配协议

- `createCpuArena(bytes)` 以字节为单位。column 接收类型构造器、元素数和可选字节对齐。reset 清空已用区并提升代次。TypedArray 视图只供拥有者在当前代次内使用，JavaScript 旧视图不会自动脱离底层页。
- `createPool(arena, capacity)` 每槽消耗 16 字节索引元数据，另计领域数据列。acquire 返回只读身份或 null，has、release 校验作用域、代次和活跃标记。forEach 回调只接收本池索引，结构修改安排在遍历后。
- `createGpuArena(buffer, alignment)` 接管传入的专用设备页。acquire 返回偏移、长度和租期，最后一次提交后调用 release(queue.onSubmittedWorkDone())。dispose 拒绝新申请，最后一个在途区间完成后销毁页。共享设备本身仍由宿主管理。

## 运行时调用

createRows(arena, capacity, keys) 分配 Float64 列和带代次的槽位池。调用方通过 acquire、read、write、release 操作，旧代次或其他池的句柄无法写入。网页会话为怪物、投射物各预留 1024 个槽位，另有 512 个 CPU 粒子槽。耗尽与释放属于不同状态，不能覆盖活跃实体。

`createRowPool(arena, capacity, fields)` 管理兼容对象与数值列的绑定。角色和战斗分别持有怪物、投射物登记表。领域决定可用命令和数据含义，外部拿不到行句柄。一个对象同一时间只能归一个池所有，跨池登记会抛出异常。切换所有者先 release。正常关闭时会话先执行 entities.dispose()，使保留引用恢复为普通数值属性，再由运行时重置 Arena。跳过解绑直接重置会使旧属性访问失效。

handles 负责创建冻结的槽位身份并核对池、槽位范围和代次，pool 另核对 Arena 代次与在线位置。tracking 按版本记录脏区间，保留提交过程中产生的新写入。

## 兼容对象的只读列

createRowPool 第四参数为 internal 或 readonly，前者用于所有者内部，后者在登记期间仅绑定 getter。怪物、投射物选择 readonly，只有领域持有 write。release 将末值复制回脱离池的对象。外部写入不能改动活跃列或下一代对象。

## 行池登记

`validateIncoming(rows)` 检查新增对象的归属、可扩展性和可配置数值列。sync 先准备全部新增行，准备失败恢复属性并抛错，保留原成员和命令。成功才退旧槽、录入初值。仅接收正常可变数据对象，登记中禁止外部重定义或冻结对象。行池容量不超过 65535 时三个索引列使用 Uint16，代次仍为 Uint32。普通 createPool 默认继续使用宽索引。memory 不结算角色状态。

`createRowPool(arena, capacity, fields, 'immutable')` 仅接受普通可扩展数据行。登记前拒绝访问器。登记后对象冻结，所有者仍可通过池命令写数值列。释放时把终值保存在该对象的私有记录中，旧视图保持冻结且不得重新登记。其他模式的回收协议不变。

## 行池输入与重入

`rows.acquire(values)` 先读取所有数值，随后由池检查代次和容量并占槽。取值抛错不占槽，非数值抛 TypeError，重置或耗尽返回 null。写入只接受 number，避免写列时发生隐式转换。`pool.slotOf(handle)` 读取一次身份并校验当前 Arena，返回当前槽号或 -1，槽号只在当次同步操作有效。行读写遇过期身份抛错，release 返回 false，遍历中重置立即停止。无新增依赖。

### 构造和登记的提交时机

`arena.column(Float64Array, count, alignment)` 只返回给定页、偏移与长度的 ArrayBufferView。构造期间若发生嵌套分配或重置，外层抛错，保留已经完成的分配或新代次。构造失败不会回写旧游标。

不可变行先用初值准备 getter，批量换入多个新行时使用结构化克隆检查可复制性，避免部分冻结。容量、列绑定、冻结和代次检查完成后才退旧槽。准备期间再次修改行池会抛错。失败保留原成员、数值和移动能力。仍由 memory 独占列和代次，无外部领域依赖。
