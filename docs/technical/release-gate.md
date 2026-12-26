# 提交与 Pages 发布检查

新工作区安装锁文件依赖和 Chrome 后，运行 `git config --local core.hooksPath .githooks`。已有自定义钩子时先合并原逻辑。依赖变更后先运行 `pnpm install --frozen-lockfile`。

## 本地提交

`pre-commit` 调用 `scripts/architecture/gate.sh HEAD`，在临时仓库里验证暂存树的架构、夹具、行为、资源、构建产物、契约和类型。成功后记录树哈希。可用 `sh .githooks/pre-commit` 复验。

检查器、夹具、钩子或工作流变更时，先用上一个提交的夹具验证新规则。保留已有架构脚本、夹具与契约适配器，变更规则时补充正反例。

## 本地推送

`pre-push` 读取 Git 提供的目标引用和本地提交号。更新 `refs/heads/main` 时，如果该树缺少本地验收记录，先用独立索引补跑提交检查。再从实际推送的提交导出干净目录，按 `/pixel-isekai/` 构建，启动临时端口进行完整 Chrome 试玩。断言失败、页面异常、控制台或网络错误均阻止推送。工作区、暂存区和已有预览服务不参与试玩。

运行 `sh scripts/architecture/push.sh HEAD` 可提前验证。同一提交重推复用本地 `.git/release-checks/<提交号>/passed` 和同目录报告。改动提交后重新验证。日常开发可推送其他分支，不触发 Pages 试玩。

## Pages

main 更新或手动发布 main 时，Actions 只安装依赖、用 Vite 构建、上传并部署本次产物。仅部署任务有 Pages 写权限。[线上复验](verification.md#网页发布复验)另行核对版本和真实游戏、工坊。

Git 克隆不会自动启用钩子。未配置钩子的机器、网页合并、跳过钩子和手动触发工作流均没有远端检查兜底。发布者应从已配置钩子的工作区推送验收通过的版本。
