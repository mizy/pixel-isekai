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
