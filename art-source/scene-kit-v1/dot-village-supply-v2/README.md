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

工作台场景工厂可选择4原子，质量页保留原28个版本全部原始测量与2个旧FAIL，不覆盖原报告；新增4行后32版本/30独立原子，30候选通过/2历史FAIL。两真实浏览器宽度1440/390：打开4实际源、检索、布局切换、独立阴影开关和无溢出，0错误。[综合回执](preview/aggregate-quality.json) · [浏览器回执](preview/browser-review.json) · [交互HTML](review.html)。119 Benchmark+工作台单测与10原有场景集成测试通过。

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
