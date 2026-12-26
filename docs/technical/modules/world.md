# 世界模拟 · world

[模块索引](README.md) · [目标目录](../../../src/world/) · [架构契约](../architecture.md)

公开入口为 `src/world/index.ts`（目标协议）。允许直接依赖：data、memory、compute、assets。

| 契约 | 约束 |
| --- | --- |
| 输入 | 地图定义、时间步、已提交的位置变化 |
| 输出 | 通行、邻域、地形、据点与天气查询 |
| 独占状态 | 区域、空间索引、世界时间和据点进度 |
| 副作用与清理 | 更新区块与派生索引，不修改角色坐标 |
| 验收场景 | 越界查询安全，高速弹穿格不漏候选，离线夜潮不推进 |

## 内部目录

`buildings/`、`chunks/`、`collision/`、`collision/broadphase/`、`collision/narrowphase/`、`dungeons/`、`exploration/`、`generation/`、`navigation/`、`regions/`、`simulation/`、`spatial/`、`spatial/grid/`、`spatial/queries/`、`spatial/visibility/`、`streaming/`、`strongholds/`、`terrain/`、`time/`、`weather/`。仅供本领域内部组织实现。

## 运行时调用

createTargetGrid 建立仅含中心点的派生索引。查询按最大半径扩展扫掠范围，contactTime 复核接触时间，同一时刻按稳定 ID 排序。visibleDecorations 只生成可见景物，按脚底深度交给图形层。
