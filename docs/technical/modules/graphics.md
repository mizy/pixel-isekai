# 画面绘制 · graphics

[模块索引](README.md) · [目标目录](../../../src/graphics/) · [架构契约](../architecture.md)

公开入口为 `src/graphics/index.ts`（目标协议）。允许直接依赖：assets、memory。

| 契约 | 约束 |
| --- | --- |
| 输入 | 视口、只读表现数据和计算输出 |
| 输出 | 帧提交结果和性能统计 |
| 独占状态 | 相机、绘制通道、临时目标与渲染管线 |
| 副作用与清理 | 设备上提交绘制，释放已完成的临时纹理 |
| 验收场景 | 无辉光仍保留预警，设备恢复不回退进度 |

## 内部目录

`camera/`、`canvas/`、`extraction/`、`graph/`、`lighting/`、`materials/`、`particles/`、`passes/`、`postprocessing/`、`shaders/`、`sprites/`、`targets/`、`terrain/`、`webgpu/`。仅供本领域内部组织实现。

## 运行时调用

WebGpuRendererHost 接收场景查询、命中订阅和应用注入的 sparkFactory。start 完成后检查 actualBackend，首帧失败或设备丢失时恢复原画布。destroy 回收订阅、纹理和在途租期。宿主不向调用方开放 Pixi Application 或内部缓存。
