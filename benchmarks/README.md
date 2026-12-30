# 能力证据

[矩阵](MATRIX.md)由 [snapshot.json](snapshot.json) 生成。能力目标与判据同仓维护在[评测用例](../.agents/skills/pixel-benchmark/scripts/)，不在此复制第二份目标。快照只保存状态、原因与运行环境，详细样本和回放留在本机报告目录。

```text
pnpm status → pnpm benchmark gaps → pnpm benchmark PHY-001
                                     ↓
                         pnpm benchmark regression
                                     ↓
                     检查报告 → 需要更新时显式 snapshot
```

- 首次或口径改变时运行 `pnpm benchmark all .verify/arena-bench/<新批名>`。确认全量结果后用 `pnpm benchmark snapshot .verify/arena-bench/<新批名>/report.json`。提交时核对矩阵与快照差异。
- 同口径按已通过项检查退化，跨口径禁止直接宣称改善。规则摘要覆盖本地 TypeScript 与部分仿真脚本，不能替代完整构建编号。机器性能仅对报告所列环境有效。
- 单例、运行中发生变化的源码和不兼容的报告不能刷新矩阵。失败留存最短输入与反例，未知项不计通过。自然游戏、真实手机和视觉评价分别留证。

## 认可基线与最新结果分开

`baselines/accepted.json` 保存最初收录的 74 项对照，只有 PASS 项承诺防退化。`snapshot.json` 是最近收录的观察值。常规 `pnpm benchmark regression` 只更新后者、矩阵与本地交接。对照失败退出非零并归档反例。完整报告保留在命令输出的位置。单例与组测不改全量参照。

明确批准提升基线后执行 `pnpm benchmark:accept <全量对照报告.json>`。要求口径、已有用例、规则摘要及基线匹配，无失败、无退化。口径变化需人工核对用例增删及阈值变化，禁止跳过对照。路由在 targets/routes.json 维护，清单销项后提示待关联。运行 `pnpm handoff` 重建 .verify/HANDOFF.md。
