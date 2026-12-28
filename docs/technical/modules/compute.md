# 批量计算 · compute

[模块索引](README.md) · [目标目录](../../../src/compute/) · [架构契约](../architecture.md)

公开入口为 `src/compute/index.ts`（目标协议）。允许直接依赖：memory。

| 契约 | 约束 |
| --- | --- |
| 输入 | 任务依赖、授权范围、时限和内核 |
| 输出 | 结果票据、完成状态或失败原因 |
| 独占状态 | 绑定、任务队列、同步版本和在途租期 |
| 副作用与清理 | 提交 CPU、Worker 或 GPU 任务，不直接结算玩法 |
| 验收场景 | 迟到、取消、溢出和设备丢失不能造成重复结算 |

## 内部目录

`buffers/`、`cpu/`、`scheduling/`、`synchronization/`、`webgpu/`、`workers/`、`workers/pool/`、`workers/tasks/`、`workers/transport/`。仅供本领域内部组织实现。

## 当前执行协议

- `createScheduler().dispatch({ deadline, cpu, commit, release })` 返回单次 resolve 与 cancel 能力。异步结果只入队。advance 在截止模拟步按登记顺序采纳，超时、溢出或设备失效时用相同输入补算。release 清理任务租期，GPU 资源回收另受队列完成信号保护。
- `createWorkerPool(spawn, concurrency, queueLimit)` 由宿主提供 Worker 构造能力。run 仅复制输入视图的字节范围再转移，避免分离整页 Arena。等待队列满则拒绝。AbortSignal 可移除排队任务或废弃在途结果，运行中取消不抢占正在计算的线程。dispose 终止线程并拒绝剩余任务。
- `createComputeKernel(device, code, label, width, bindings)` 接收已共享的设备与连续编号绑定。WGSL 使用入口 main、工作组覆盖常量 width，内核自行做索引上界检查。encode 写入调用方的命令编码器，提交与释放由调用者协调。实战中火球命中使用 Pixi 所持设备，计算通道写入的实例缓冲直接作为绘制通道的顶点输入。Chrome 验证另覆盖候选掩码与 CPU 连续碰撞对照。

火花与萤火虫均使用 `createComputeKernel(device, code, label, 64, bindings)`。调用方按实例数量调用 `encode(encoder, count)`，同一编码器随后直接读取计算输出进行实例绘制。参数写入、提交和完成后释放由 graphics 的共享粒子通道负责。两者均无模拟步回传结果，场景退出只需失效绘制命令，无需等待任务票据或回读。

`createDeadlineResult(cpu)` 封装只允许一次采纳的候选结果。调用 `resolve(value, overflow)` 接收首个候选，设备丢失时 `invalidate()`，期限到达后 `take()` 取得有效值或执行 CPU 规则，退出时 `cancel()`。取消后不能再触发计算。调度器仍决定步号、提交和租期释放。buffers 在异步创建管线前固定偏移和长度，拒绝已映射、未对齐或越界的切片。调用方保留缓冲所有权直到 GPU 完成使用。

实际命中原点使用 `createSparseUpload(binding, queue)`。每个原点写完整的 16 字节行并标记脏区间。提交计算时合并相邻范围，失败不确认，后续只上传发生变化的范围。未初始化行不进入 shader 的实例计数。

## 异步回读与独立槽位

- `createComputeConnection(device => createResource(device))` 管理宿主借出的共享设备。连接后首次 `ensure()` 才创建资源，`current()` 只查询。重复连接同一设备保留资源，切换、断开或设备丢失会清理旧实例。旧设备的迟到通知无效。`dispose()` 永久关闭连接，不销毁宿主设备。
- 弹道筛选通过 `createReadbackBatch(device, [16 * shots, 16 * actors], bytes, createCandidateKernel, 3)` 登记布局。内核工厂按顺序接收输入绑定和一个输出绑定，复用已有 WGSL 与管线。其他内核可改变输入个数与尺寸。compute 通过 memory 的 GPU Arena 租用独立页，批次提供 `run(paths, circles, masks)`、`runPadded(paths, circles, masks)` 与 `dispose()`。输入为定长 Float32Array，输出为 Uint32Array。调用方在成功完成前不得采纳输出。
- 最后一项可取 1 或 3，省略时保留单批互斥。生产弹道使用三个独立的环，每环初始化三槽，设备页按需分配。上传绑定和计算临时区在队列完成后可再借，回读还要完成复制并解除映射。排满时立即拒绝，调用方用 CPU 复核。每个上传槽记录自己的上次长度，避免短输入继承旧尾部。`usage()` 返回按环冻结的 capacity、used、peak 和 misses。
- 关闭后拒绝新任务，等待在途消费者退出再释放设备页。调度器销毁时先禁止提交，再一次性清理所有排队任务。单项清理失败后仍处理其余项，最后上抛 AggregateError。compute 只依赖 memory。

## 会话调度与范围校验

`createSession` 把会话的调度器与可选执行器传给 `createProjectileForecast(scheduler, compute)`。独立调用 `createProjectileForecast()` 保留私有调度器。默认预测只使用宿主交给 `connect(device)` 的设备。注入的执行器遵循 [combat](combat.md) 的候选协议，共享同一截止、取消与范围校验规则，调度器无需依赖 combat。小批量、没有可用槽、尚未完成编译和零元素时均不派发任务。表现层火花和萤火虫沿用同一帧编码器内先计算后绘制的顺序，无回读或空闲票据。

```ts
const scope = Symbol('scene')
const ticket = scheduler.dispatch({
  kernel: 'projectileCandidates', scope, tick, version, count,
  reads: [pathsRange, circlesRange], writes: [maskRange],
  deadline: tick + 1, gpu, cpu, commit, release,
})
scheduler.advance(tick + 1, scope)
// 若提前退出，调用 ticket.cancel() 或 scheduler.cancelScope(scope)
```

- 新任务一起声明作用域、步号、版本、内核名和正元素数。兼容原有手动 `ticket.resolve(value, overflow)`。调度器先验证并保留范围，再调用注入的异步 `gpu()`。当步任务直接采纳 CPU 路径。无作用域参数的 `advance(tick)` 推进整个会话，预测的 `begin` 还可按自身模拟步推进对应作用域，避免独立运行时推进其他任务。
- `ComputeRange` 使用 `{ resource, offset, size, version }`，单位为字节。传入视图时以视图为界校验，再按底层缓冲归一化比较。范围为非空半开区间，读读与相邻范围可并行。版本变化不能消除物理重叠。同一任务允许独立元素的整段原地更新，拒绝部分重叠与重复写入。跨任务的读写、写读和写写重叠在 `dispatch` 时拒绝。逻辑取消或到期后仍保留未完成执行器的范围，直到其 Promise 结束。
- 多阶段编码用 `submitBatch([{ id, after, reads, writes, submit }])`。先验证完整依赖图，拒绝缺失依赖、重复标识、环和没有直接或传递依赖的冲突，再按拓扑顺序同步调用各阶段的提交函数。顺序由同一编码器或同一队列保证，不等待异步任务。
- 预测按设备页与场景创建独立作用域，按提交递增版本。回读仅提供保守掩码，采纳时再检查场景、下一步、目标标识与位置界限、弹道对象和线段。逾期或失败时 CPU 分支返回 `undefined`，由已有的 `sweep.trace` 对同一条实际线段执行 `grid.first`，避免重复建立索引。空命中 `null` 只用于已验证的掩码。取消只释放票据。设备丢失时 `createComputeConnection(create, onLoss)` 通知调度器失效候选并断开旧页，新连接重新编译，旧回读不能进入新页。

`batch.runPadded(paths, circles, masks)` 允许非空的活动输入前缀，编码时先清零上次有效而本次退出的范围，输出仍定长。普通 run 继续拒绝短输入。错误关闭批次并等待资源栅栏。`pool.run(kernel, input, signal, deadline)` 可传截止模拟步，默认无限。相同期限先进先出，早到期优先。所有者用 `pool.advance(tick)` 淘汰已到期任务并拒绝其 Promise，回包前仍占用执行槽。取消和过期均不提交玩法，无新增领域依赖。

`createComputeConnection` 在释放旧资源前切换设备和丢失通知。旧回调不能断开在 onLoss 中重新接入的设备。同步清理失败向调用者抛错，异步丢设备时记录错误。dispose 先永久关闭再释放，抛错或回调重入也不能复活连接。沿用现有设备端口。

## 取消与重入

`scheduler.cancelScope(scope)` 先移除本次选中的全部票据并关闭 resolve，再逐项执行 release。释放中调用 advance 看不到已撤销任务，其他作用域不受影响。若已有 CPU 生产者正在执行，取消立即生效，生产者返回时复核资格并在 finally 释放。重复取消无效，已发起的异步读写保留范围至完成。批量清理抛出 AggregateError 时其余项已经尝试释放。没有新增依赖。
