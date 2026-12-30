---
name: pixel-ai-arena
description: 为《像素尽头》配置单挑、队伍、混战、跨地图对战和确定性回放。
---

# AI 仿真竞技场

从项目根目录执行。先确定本次任务、输入版本与可复现样例。按需查[主要契约](../../../docs/technical/battle-simulation.md)和[相关约束](../../../docs/technical/modules/combat.md)。

## 操作

先用 `pnpm arena list` 查合法阵容。执行 `pnpm arena run party --seed 7 --runs 1 --replay 0 --out .verify/arena/demo`，用 `pnpm arena verify --out .verify/arena/demo --replay 0` 重演。换成 melee 或场景 JSON 时另选输出目录。

## 验证与交接

用 `pnpm arena replay` 打开播放器。核对规则摘要、首个分歧、伤害及结果。一次回放仅解释该场；策略胜率需相同种子集、地图和换边。

失败时记录最短复现、预期与实测差异，引用[清单](../../../TODO.md)中的任务。跨域时按[路由](../../../docs/README.md#按任务选工具)选择下一入口。

普通对局运行后用 `pnpm arena replay latest` 打开最后一份回放。多局对比按指定输出目录选择。

## 专项入口

运行 `pnpm skill:check ai-arena`。范围见[测试清单](check.json)，加 `--list` 只查看文件。专项不能替代完整门禁。
