---
name: pixel-combat
description: 为《像素尽头》处理战斗命中、消耗、连段、盾反、技能取消和表现时钟。
---

# 战斗与表现

从项目根目录执行。先确定本次任务、输入版本与可复现样例。按需查[主要契约](../../../docs/technical/modules/combat.md)和[相关约束](../../../docs/technical/combat-presentation.md)。

## 操作

沿输入、资格、前摇、命中、恢复记录一次动作。将挥击级消耗与逐目标伤害分开。用同一动作空挥、打两人、被打断，核对死亡与掉落只触发一次。

## 验证与交接

运行 `pnpm benchmark rules` 并在回放检查接触前后帧。报告命中 tick、取消结果和残留特效，表现不能延长碰撞。

失败时记录最短复现、预期与实测差异，引用[清单](../../../TODO.md)中的任务。跨域时按[路由](../../../docs/README.md#按任务选工具)选择下一入口。

## 专项入口

运行 `pnpm skill:check combat`。范围见[测试清单](check.json)，加 `--list` 只查看文件。专项不能替代完整门禁。
