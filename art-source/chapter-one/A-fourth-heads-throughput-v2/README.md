# 莉莉与妮可 · Benchmark V2 第九批真实角色原子

从两张独立全新原图制作实际已有NPC的4个可复用脸/发原子：
- 莉莉（杂货商）暖棕眼脸、栗棕短卷发。
- 妮可（采药角色）绿眼脸、苔绿叶形短发。

20 个真实五向透明原始裁片（下、东南、右、东北、上），角色运行时真实八向，左侧采用现有镜向规则。不新造完整角色、不改正式 cast 或运行时；当前只是备选配装。 [莉莉原图](source/lily.png) · [妮可原图](source/nico.png) · [实际源件记录](source-provenance.json) · [交互审片](../../../tools/workbench/README.md#原子质量检测benchmark-v2)。

## 检测到的真实质量问题和修复

初次原生配装两角色头部露白并遮眼，首次定向候选仅2/4脸通过（发型硬失败），分数本身较高不能算合格。实际五向拟合先修正头顶中心和直接眼嘴ROI，后续肉眼仍发现侧顶和外沿秃边，新增左右头侧、后头皮和实际 native 上轮廓支持采样；严格候选保持眼/嘴区，选择最小挂接变形。没有改游戏骨架、源脸或门槛。两角色真实源点标注独立于表达插值。历史 [初版](preview/hair-fit-center-only.png) · [侧顶修正](preview/hair-fit-flank.png) · [初次顶缘](preview/hair-fit-rim-initial.png) · [最终native拟合](preview/hair-fit-five-view.png)。

另发现妮可绿发原图中皮肤色碎片实际烘焙在刘海和侧耳间。仅对此特定颜色源做实际暖色连通邻接分离；原atlas及原始各方向 hair cut 保留，原始可见暖皮肤色像素 1249/678/426/99/0，清理后均0；不是对通用发色强制套 hue 规则，栗棕发不受该规则影响。最终眼睛由独立真实脸层显示，不再混合源发型皮肤。 [暖肤碎片原切片](atoms/nico-down-hair-original-cut.png) · [清理后](atoms/nico-down-hair-raw.png)。

初次扩展轮廓检查即使基本六维4/4通过，8向五动作的240个独立holdout中30个真实顶部边缘覆盖低于96%。保留真实失败，再以 **99%拟合态顶缘余量** 和原有不低于96%动作态门槛真实再次拟合，未降低阈值；最后240/240动作帧通过：
| 项目 | 莉莉 | 妮可 |
|---|---:|---:|
| 实际8向5动作holdout |120/120|120/120|
| 已标语义眼区最高遮挡 |1.03%|9.47%|
| 独立区域最低头皮覆盖 |99.92%|98.25%|
| 实际顶部轮廓最低覆盖 |97.06%|98.04%|

新复用工具 `atom-head-rim.mjs` 探测实际原生头图的可见顶部轮廓，而非用概念画参考。阈值是本次有头发角色的独立明确诊断，对有意秃头、剃发或不同发型的资产不自动套用，不计入正式六维分。真实 [30失败](preview/hair-holdout-before-margin.json) · [0失败](preview/hair-holdout.json)。

## 原生验收与效率

定向两配置批次及全维范围4/4候选，无硬错，覆盖100%，分数莉莉脸96.80/发99.05，妮可脸96.67/发99.16。480实际八向动作前后帧，全部240非头层不改；实际角色原版与候选画面对比 [图](preview/native-role-comparison.png)。两角色独立原生口型3相位和眨眼均通过、6严负例全部生效且REVIEW；中间较轻实际宽口型变化曾未触发Lily异常，原中间回执保留，选用更强真实源表达锚点扰动，不隐瞒未覆盖负例、不修改原先阈值。[原中间](preview/portrait-center-only.json) · [最终](preview/portraits/placement-report.json) · [口型实际图](preview/portraits/placement-probes.png)。

从两真源复制后，首次定向62.23秒（2/4），中心修正166.88秒（4/4结构但1真实口型负例未拦），初次顶缘296.09秒（定向4/4但动作holdout 30失败），最终定向399.16秒（4/4及实际240动作全部独立合格）。耗时含操作、工具开发、校准和几轮返工，不含原图生成和最终全库重新检测，不能声称比分解较少的早期批次快。最终独立已备源定向一键10.326秒。 [最初门禁](preview/initial-targeted.json) · [中间](preview/center-fit-targeted.json) · [最终](preview/final-targeted.json)。

## 复验
- 原图存在 source/，真实源分件由 pack.py 和独立 landmarks.py 编译；默认 fit.json 是最后实际通过的挂接值。
- 如需复现最后一次拟合，可在独立工作副本中把 fit-rim-initial.json 恢复为 fit.json，运行 pack.py、landmarks.py、真实工厂 pack-parts.mjs、appearance.mjs 后运行 check-hair-fit.mjs --apply（保留中间过程），再重打包及编译；check-hair-holdout.mjs 使用8向/5动作独立检验。不要重写已归档的旧证据。
- 定向命令：
```sh
D=art-source/chapter-one/A-fourth-heads-throughput-v2
node .agents/skills/pixel-benchmark/scripts/atom-head-production.mjs "$D" fresh-label --actors=lily,nico --candidate-gate
node "$D/check-hair-holdout.mjs"
```

## 封存的全量回归

75个实际原生输入文件、同参考 fingerprint `8d3589...`、MZ c4a0f099；quick/batch/full 三档严格交集186/186候选、165S/21A、full最低92.24、最高100、100%覆盖0新硬错，正式0。旧182件逐档测量值全部相同（0变化/0回归）。三个全档实际耗时17.452/54.716/133.768秒；完整源复制至最终全库及双宽浏览器证据 **613.16秒**，因为此批额外发现并修复实际动画发缘、独立口型和皮肤碎片，不是受控同类速率提高。既有角色原生运行时4个背向手遮挡FAIL（Roland11、Ranger2、Bain11、Forest Hunter2）完整保留；独立MZ修复候选未冒称正式切换。 137测试（127单测+10场景集成）全过，实际Chrome 1440/390 打开186质量行及4原子证据端点，审片无错误无溢出。累计42件原创候选（22角色、8装备、12场景），未正式注册或合并main。

[全档成绩](preview/expanded-186-quality-summary.json) · [封存门禁](preview/expanded-186-profile-gate.json) · [旧182零回归](preview/expanded-186-regression.json) · [产线时钟](preview/production-receipt.json) · [双宽浏览器](preview/browser-review.json)。

### 07:12 补齐一键独立原生动画语义与新相位核验

历史10.326秒的定向命令只包含口型、真实角色层与六维batch/full联合；并未自动要求独立头缘240帧。当前为此批显式声明 `head-quality-contract.json`，真正将独立原生 holdout 提到定向命令**第一步**，缺合同、缺/重原生帧、少区域、伪改像素计数或隐藏原失败均为PENDING/REVIEW，不执行后面的口型及全维任务；未声明的历史批明确 NOT_DECLARED，不新增所有发型的普适美术约束。实际原始30失败回执即使当时的六维/口型都过仍被综合门禁阻断。实际新一键240/240通过、4/4目标双档，11.579秒，独立语义耗时1.288秒；在新隔离目录重做实际原生证据，5历史JSON及真实图像字节完全一致不覆盖档案。 [完整新一键证据](preview/fresh-holdout-gate.json)。

原240帧用于选择拟合余量后，它们是回归测试，不属于全新的留出样本或连续动画的全部保证。锁定已发布原fit及75真实编译文件fingerprint后，对接近阈值的两个角色特定实际方向额外真实渲染16个相邻未测相位（各与老组三帧逐RGBA和实际层变换hash区别；16均为不同真实姿态，不用无变化相位充数，未再拟合）。16/16通过；Nico SE/SW 跑步0.625远眼9.944%距10%门槛仅0.056个百分点，虽合格但后续更换动作需继续关注，不宣称所有时间连续通过。Lily额外四帧最低顶缘98.039%。[实际相邻帧](preview/near-threshold-sweep.png) · [逐真实相位实证](preview/near-threshold-sweep.json)。本次复验不增加新原子，不更改用户正式标准。

第二次独立同源全新复跑11.705秒，四分、实际240独立holdout、角色/口型结果及真实输文件fingerprint全部同，五个原档输出字节保持不变。142项测试（132单测+10既有场景集成）全通过。 [两次真实复验](preview/fresh-holdout-repeat.json)。
