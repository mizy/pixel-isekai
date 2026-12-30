---
name: pixel-world-rules
description: 为《像素尽头》实现实体、材质反应、物理接触和来源无关的统一游戏规则。
---

# 统一世界规则

从项目根目录执行。先确定本次任务、输入版本与可复现样例。按需查[主要契约](../../../docs/technical/modules/world.md)和[相关约束](../../../docs/design/game-spec.md#83-世界规则优先于技能规则)。

## 操作

列出质量、材质、相对速度、入射面、部位和目标状态。生成和归属由来源决定，结算交给世界。对照技能与踢石，加入速度变化、未碰撞、重复提交、移除后旧引用。

## 验证与交接

运行 `pnpm benchmark physics` 与 `node --test tests/integration/stone-impact.test.mjs`。比较游戏与仿真逐步位置、事件次数、伤害和击退；元素扩展再测 rules 组。

失败时记录最短复现、预期与实测差异，引用[清单](../../../TODO.md)中的任务。跨域时按[路由](../../../docs/README.md#按任务选工具)选择下一入口。

[冲击公式与反例](../../../docs/mathematics/impact.md) · `pnpm benchmark:impact`

## 专项入口

运行 `pnpm skill:check world-rules`。范围见[测试清单](check.json)，加 `--list` 只查看文件。专项不能替代完整门禁。
