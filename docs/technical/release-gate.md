# 提交与 Pages 发布检查

新工作区安装锁文件依赖后，运行 `git config --local core.hooksPath .githooks`。已有自定义钩子时先合并原逻辑。依赖变更后先运行 `pnpm install --frozen-lockfile`。

## 日常提交与推送

```mermaid
flowchart LR
  A[提交] --> B[暂存区差异]
  C[推送 main] --> D[远端旧提交到本地新提交]
  B --> E[Git 对象快检]
  D --> E
  E --> F[空白与冲突标记、行数、脚本语法、JSON]
  F --> G[通过后继续]
  F --> H[失败或超时则中止并报告]
```

本地每个钩子的检查预算为 10 秒，检查进程限时 8.5 秒。复验用 `sh .githooks/pre-commit` 或 `node scripts/architecture/quick.mjs origin/main HEAD`。只取 Git 对象，不读取未暂存修改。网络、Git 传输和 Pages 部署耗时另计。

## 完整验收

日常钩子不跑全量测试、站点构建或试玩。另行执行 `pnpm test` 检查架构、夹具、行为、资源、契约和类型。需要验证独立的暂存树时执行 `sh scripts/architecture/gate.sh HEAD`。要验证特定提交及构建，执行 `sh scripts/architecture/push.sh HEAD`。

安装 Chrome 并手动运行 `sh scripts/architecture/push.sh HEAD --playtest`。脚本在临时端口运行完整试玩，校验页面异常、控制台和网络错误。同一提交复用本地 `.git/release-checks/<提交号>/passed` 和同目录报告。未运行试玩的提交不写此标记。

## Pages

main 更新或手动发布 main 时，Actions 只安装依赖、用 Vite 构建、上传并部署本次产物。仅部署任务有 Pages 写权限。[线上复验](verification.md#网页发布复验)另行核对版本和真实游戏、工坊。

Git 克隆不会自动启用钩子。未配置钩子的机器、网页合并、跳过钩子和手动触发工作流均没有远端检查兜底。发布者应从已配置钩子的工作区推送验收通过的版本。
