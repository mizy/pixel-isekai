# 村落补给 · Benchmark V2 第七批实际原子

四件全新独立原创道具：药草晾晒架、村落补给木车、乡野祈愿石台、丰收藤编篮。原画风为异世界 3/4 俯视、左上光线、木、布、石及藤编的有质感纹理；并非换色。独立 [原图](source/village-supply.png)（1254×1254）与真实源分件可回溯。给出 64 逻辑画布的1×、4×原生采样，以及4×独立投影及足接触阴影、1×投影及接触遮蔽；作者真实底锚128,232与工厂画布锚128,256明确分开。

## 实验结论

| 原子 | 结构候选分 | 1×/4× alpha IoU | 锚偏差 | 阴影结构 / 支撑覆盖 |
|---|---:|---:|---:|---:|
| 晾晒架 |100|99.34%|0|100 / 100%|
| 补给木车 |100|99.84%|0|100 / 100%|
| 祈愿石台 |100|99.71%|0|100 / 100%|
| 丰收藤篮 |100|99.87%|0|100 / 100%|

与上一批半透明白底实际不合格不同，这次原始 atlas 对照结构检测本来通过（100）；仍做低 alpha 小散点清理，原始字节留存。源密度的独立连通域诊断检出4原始裁片低alpha小于12像素碎点120/38/39/24px，经真实归一化源均为0；阈值只用于该源密度诊断，合法独立图形不因此自动被拒。说明下采样后的纯轮廓结构分未必暴露源级边缘噪点，而不是更改门禁让原图失败。真正故意的白底、4逻辑像素偏移、32×32低清放大三负例分别30/55/90，全部硬拒。[分件质量](preview/prop-quality.json) · [高清源连通诊断](preview/source-alpha-review.json) · [实际负例图](preview/prop-negatives.png)。

Scene Kit 原生生产批次 94bdcb05f01e1e68，4件4×解码像素与源分件完全相同。两个场地真实复用已测地表 meadow/earth；每个布局8独立阴影层，24,470不透明物体像素与阴影关闭时完全相同。开启阴影分别18,109/18,929像素变化，其中18,091/18,929为RGB总亮度下降，剩余18不满足严格变暗，未做进一步归因，不宣称全部严格下降。场地是道具陈列验证，不是正式关卡。[真实原生证据](preview/native-scene-review.json)。

工作台场景工厂可选择4原子，质量页保留原28个版本全部原始测量与2个旧FAIL，不覆盖原报告；新增4行后32版本/30独立原子，30候选通过/2历史FAIL。两真实浏览器宽度1440/390：打开4实际源、检索、布局切换、独立阴影开关和无溢出，0错误。[综合回执](preview/aggregate-quality.json) · [浏览器回执](preview/browser-review.json) · [交互HTML](../../../tools/workbench/README.md#原子质量检测benchmark-v2)。119 Benchmark+工作台单测与10原有场景集成测试通过。

复用第五批场景生产脚本，实际源图复制到完整原生+双宽浏览器回执65.25秒（不含图像生成）；上一批相似4件首次同层次候选237秒。但原图和制作难度不同，非相同输入，不能以两次测量声称严谨3.6倍或全流程加速。[生产计时](preview/production-receipt.json)。累计34件原创候选（18角色、8装备、8场景）与修复分开。所有分数均为结构候选指标，并非审美评价、正式审批或地图玩法接入。

## 复现
```sh
D=art-source/scene-kit-v1/dot-village-supply-v2
python3 "$D/pack.py"
python3 "$D/check-source-alpha.py"
node tools/scenes/build.mjs "$D/kit.json" > "$D/build-receipt.json"
node "$D/check-v2-props.mjs"
node "$D/check-native-scene.mjs"
node "$D/aggregate.mjs"
# separate server: STUDIO_PORT=5297 node tools/workbench/index.mjs serve
DOT_WORKBENCH_ORIGIN=http://127.0.0.1:5297 node "$D/check-browser.mjs"
```

## 已备源的可控复演基线（05:16）

新增通用命令 `atom-scene-production.mjs <run> --batch=...`：真实已备源 SHA、实际双密度/阴影样本、历史原始指标（旧版无 mount 仅补明确的 ground 默认）、原图对照及故意负例，调用现有 Scene Kit 内存全新构建，核对实际原生图层、每件像素及两个阴影开关布局的解码像素与历史证据严格相同；独立输出，不改原源或历史结果。两批8件、16阴影样本、8真实布局 PNG 两次无结果缓存 2.936/2.932 秒，历史实际行、负例、原生层及输入/工具SHA逐项相同。工具以实际原清单删阴影、偏移影层、错误遮挡顺序、漏原子行、改旧质量事实验证拒绝。 [实际完整门禁](preview/replay/combined-native-audit.json) · [重复对照](preview/replay/combined-repeat.json)。

从两批真实源图分别重新执行每批原pack脚本（新隔离目录，产物所有PNG和清单字节完全一致）、原图对照及负例、原生工厂 fresh build、原始实际 Chrome 双宽工厂脚本（使用已与 fresh build 严格像素核对的已发布候选）。交替批次顺序，共先热身一次、每批三次测量；每次源与历史接收证据保持完整。未出现新的资产，不计入新品数量或正式验收。

| 机器执行阶段（中位，范围见JSON） | 手作工坊4件 | 村落补给4件 |
|---|---:|---:|
| pack | 407ms | 381ms |
| 独立高清源连通诊断 | 未要求 | 345ms |
| fresh native + 静态质量门禁进程 | 1594ms | 1593ms |
| 真实双宽浏览器 | 3412ms | 3415ms |
| 以上阶段合计 | **5428ms** (5361–5508) | **5731ms** (5726–5792) |

native 门禁内部实测静态+负例仅82/63ms，fresh native build/对照1379/1398ms。双宽浏览器验证约占机器时间60%–63%，但历史从原源至交付耗时明显来自人工判断与返工，不先以删浏览器覆盖冒称提速。此前工坊237s从源准备好开始（含71s复制前跨度），同起点复制至初候选为166s；村落65.25s从复制后开始。166 vs65.25仍因输入难度和返工不同不可直接当提速。真实来源的早期底色路由，工坊4个原始格外边100%不透明、无透明区；村落4格49.77–63.77%清空、边缘0占据；独立廉价检查将4/4旧路由MATTE_REVIEW、4/4新为TRANSPARENT_CONTROL；而未缩放源存在碎点另由高清源连通域审阅处理。路由不扣候选分、不误将有意边像素自动硬拒。 [阶段计时](preview/replay/timing-baseline.json) · [实际原图预检](preview/replay/source-matte-preflight.json)。

```sh
B=.agents/skills/pixel-benchmark/scripts
node "$B/atom-scene-source-preflight.mjs" --batch=dot-craft-furnishings-v2 --batch=dot-village-supply-v2
node "$B/atom-scene-production.mjs" fresh-run --batch=dot-craft-furnishings-v2 --batch=dot-village-supply-v2
# 独立启动 Studio，STUDIO_PORT=5297 node tools/workbench/index.mjs serve
python3 "$B/atom-scene-replay.py" controlled-run --repeats 3
```
