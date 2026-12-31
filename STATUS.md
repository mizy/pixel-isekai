# 《像素尽头》接手入口

当前阶段聚焦两章可玩性与共享规则。手机横屏优先。版本与分支随工作区变化，运行 `pnpm status` 读取 HEAD、工作区、能力摘要与证据时效。线上版本以实际部署记录为准。

```mermaid
flowchart LR
  A[工作规范] --> B[状态]
  B --> C[路线与唯一清单]
  B --> D[能力矩阵]
  C --> E[选一个缺口]
  D --> E
  E --> F[选择工具与权威文档]
  F --> G[复现和开发]
  G --> H{验收}
  H -->|失败或未知| I[证据与最小反例]
  I --> E
  H -->|通过| J[更新矩阵和清单]
  J --> B
```

- [路线](ROADMAP.md) · [任务入口](TODO.md) · [实测矩阵](benchmarks/MATRIX.md) · [工具路由](docs/README.md#按任务选工具) · [架构决策](docs/decisions/README.md)
- Codex 维护核心规则、时钟、存档、工具及整体验收。Dot 负责第一章内容、角色与怪物美术及独立动画。[Dot 专项清单](docs/project/dot-todo.md)维护生产与验收，公共阻塞归总清单。
- 物理首批已有[飞石对照](tests/integration/stone-impact.test.mjs)。后续系统先查清单的 K 系列与对应失败用例。场景内容从 Dot 当前分工进入。
- 接手时先检查已有改动。用户指定工作优先，其次处理丢档、崩溃、已证退化、共用接口阻塞，再选本阶段玩家收益最大的缺口。未知项先获取证据。
- 交接时只在阶段、分工或关键入口改变时改本页。测试失败记录用例、输入、预期、实际与证据位置。完成后移除清单对应项，保留回归和决策。

## 交接命令

- `pnpm handoff` 从当前 Git、唯一清单首行、最近收录的全量结果与路由生成 `.verify/HANDOFF.md`。历史结果先重测，缺口推荐不替代用户指令。
- `pnpm skill:check list` 列项目工具。按推荐名执行，例如 `pnpm skill:check pixel-world-rules`。专项之后再按交付范围验收。
- [全量快照与认可基线](benchmarks/README.md)分开维护。出现退化时保留旧基线和失败证据。
