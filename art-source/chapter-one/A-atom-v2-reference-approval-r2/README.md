# Benchmark V2 · R2 成人脸/发 56 件正式验收
用户于 2027-01-02 10:09:23 +08:00 明确批准[新版标准](../A-atom-v2-reference-review-r2/README.md)并要求正式验收56件。本次真实三档原生重跑全部通过用户批准的精确范围，不改变分数权重、阈值、原子像素或游戏运行时。R1 历史批准的15个部件已包含在同一56个ID内，不重复计数。

**56/56 = 25脸 + 31发，100%适用覆盖、0硬失败；132其它槽位仍候选。**
基准 `8d3589dd586caed199b711ade2025a1aca9d174138fd75ba89a9456ac3f61232`，最新原生 MZ Animate `c4a0f0995a954800e2d40f3dd26da1d70c0acf02`；76个编译文件封存指纹 `5fac72d8c52045c68f04b03c437d5568c018bb413258481f4e95085dec03aeb3` 与前次候选全库完全相同。

| 原生档 | 明确体型 | 正式通过 | 等级 | 成绩范围 | 复跑耗时 |
|---|---|---:|---:|---:|---:|
| quick | male、female | 56/56 | 51 S / 5 A | 91.87–100 | 19.735s |
| batch | male、female、sturdy | 56/56 | 52 S / 4 A | 92.72–100 | 71.228s |
| full | male、female、sturdy | 56/56 | 52 S / 4 A | 92.72–100 | 144.120s |

全188件精确ID集合贯穿三档，旧188件所有候选分数和覆盖均完全相同，0评分退化。全库状态仍为CANDIDATE_COMPLETE，因为132件不在本次批准范围；各个旧原生运行时角色案例输出仍有4失败（roland、ranger、bain、forest_hunter），legacy进程退出码1保留，不代表所批56件失败，也不消除这些正式游戏运行时问题。MZ底层候选与主线实际接入仍需独立核对。若主线改变标准体型、相关规则或动画工具导致参考指纹变化，必须重新进行该范围的质量定标，不自动继承本批准。

真实浏览器1440/390双宽：质量工作台56正式、25脸/31发筛选、132候选未误转正式；实际原生图和真实逐件明细端点确认，修正旧工作台对正式通过详情仍写“候选达标”的文案错误。静态验收HTML真实原生八向56行，按槽/ID筛选，点图查看1024×128原生图；0错误、无页面溢出。完整168份三档逐件正式原始gzip明细与SHA保留，所有188分数及维度保留于JSON；14项独立评分/审批/联合门禁测试通过。

[验收 HTML](review.html) · [逐项正式成绩与证据](preview/formal-acceptance.json) · [三档联合门禁](preview/formal-188-profile-gate.json) · [旧188零回归](preview/unchanged-188-regression.json) · [真实浏览器](preview/browser-review.json) · [实际原生八向证据索引](preview/native-row-index.json)。旧R1结果独立[保留](../A-atom-v2-reference-approval-r1/README.md)。未合入 main。

复跑（独立开发目录，使用新的唯一报告名，不覆盖历史）：
```sh
node .agents/skills/pixel-benchmark/scripts/atom-profile-suite.mjs new-r2-run
node art-source/chapter-one/A-atom-v2-reference-approval-r2/accept.mjs new-r2-run
node art-source/chapter-one/A-atom-v2-reference-approval-r2/review.mjs
```
