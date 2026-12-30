---
name: pixel-architecture
description: 为《像素尽头》拆分模块、评审依赖与生命周期或记录架构决策。
---

# 技术架构

从项目根目录执行。先确定本次任务、输入版本与可复现样例。按需查[主要契约](../../../docs/technical/architecture.md)和[相关约束](../../../docs/decisions/README.md)。

## 操作

从调用者写出命令、只读查询和订阅的最小例子。画出状态所有权和清理方向，模拟第二个调用方、替换实现、跨场景销毁。按 technical/modules 更新允许依赖。

## 验证与交接

运行 `pnpm check:architecture` 与 `pnpm test:fixtures`，核对目录树、模块契约、循环和行数。决策追加记录，禁止覆盖历史。

失败时记录最短复现、预期与实测差异，引用[清单](../../../TODO.md)中的任务。跨域时按[路由](../../../docs/README.md#按任务选工具)选择下一入口。

## 专项入口

运行 `pnpm skill:check architecture`。范围见[测试清单](check.json)，加 `--list` 只查看文件。专项不能替代完整门禁。
