---
name: pixel-balance
description: 为《像素尽头》评估装备收益、伤害边界、掉落期望与异常组合。
---

# 数值验证

从项目根目录执行。先确定本次任务、输入版本与可复现样例。按需查[主要契约](../../../docs/technical/pixel-balance-engine.md)和[相关约束](../../../docs/mathematics/README.md)。

## 操作

运行 `pnpm balance`，读取 .verify/balance/report.md 与 results.json。固定阶段、等级与合法配装，拆分爆发、持续输出、射程和取整。最强单项不能直接拼成一件装备。

## 验证与交接

报告可达组合、极值、反例与搜索范围。使用实际战斗核对代表样本，标记证明、穷举或抽样。未经授权不调参。

失败时记录最短复现、预期与实测差异，引用[清单](../../../TODO.md)中的任务。跨域时按[路由](../../../docs/README.md#按任务选工具)选择下一入口。

## 专项入口

运行 `pnpm skill:check balance`。范围见[测试清单](check.json)，加 `--list` 只查看文件。专项不能替代完整门禁。
