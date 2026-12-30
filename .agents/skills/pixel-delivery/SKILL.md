---
name: pixel-delivery
description: 为《像素尽头》运行项目门禁、核验生产构建、检查版本与部署证据。
---

# 工程交付

从项目根目录执行。先确定本次任务、输入版本与可复现样例。按需查[主要契约](../../../docs/technical/verification.md)和[相关约束](../../../docs/technical/release-gate.md)。

## 操作

记录 HEAD、工作区和测试范围，运行 `pnpm verify`、`pnpm build`，再按发布手册核对相同产物的 Chrome 路线、资源和错误。结果关联实际版本。

## 验证与交接

失败保留命令、输入和最短反例。代码变化后标明旧证据失效范围。提交、推送与部署按用户授权分别处理。

失败时记录最短复现、预期与实测差异，引用[清单](../../../TODO.md)中的任务。跨域时按[路由](../../../docs/README.md#按任务选工具)选择下一入口。

## 专项入口

运行 `pnpm skill:check delivery`。范围见[测试清单](check.json)，加 `--list` 只查看文件。专项不能替代完整门禁。
