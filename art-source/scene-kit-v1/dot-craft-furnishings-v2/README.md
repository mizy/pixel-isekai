# 手作工坊 · Benchmark V2 第五批实际原子

4 个全新、独立可重组的二次元异世界场景原子：织布工坊木织机、商贩黄铜秤台、陶工转轮工作台、药剂陈列柜。四款造型/用途差异真实，不是换色。保留 [ImageGen 原图](source/craft-furnishings.png) 与 [创作请求](source/prompt.txt)，原始输出 1254×1254。原图虽请求透明，却实际有半透明白色底；原始 alpha 完整不改，独立分件依据高 alpha 连通主体与边缘软过渡去除底色，保留木纹、玻璃、织物等真实源细节及孔洞。原始未处理白底的实际负例为 FAIL（50分），不是合格原稿。源裁片独立保存，真实原分辨率直接降低采样到统一 64 逻辑画布的 1×/4×，绝不将 1×放大当高清。

每件 1×/4× 投影和接触遮蔽都是独立纹理层，来自实际轮廓与足部 alpha，左上灯光向下右。投影源、支撑锚点、原料 hash 与两种场景布局详见 [asset-manifest](asset-manifest.json)。场景工厂的原生画布锚为 (128,256)，作者的实际底部接触支撑点 (128,232)（4×）独立声明；组合 box 依据后者及真实阴影裁片配准，不将两者混为一谈。四种道具当前为刚性静态原子，未强行动画，没有介入正式工坊 NPC/动作行为。

## 量化证明
- 新通用道具结构检查：真实画布、透明边界和有效占比、接触锚、双密度 alpha IoU、未放大的原始尺寸。四件均为结构候选 100/100；双密度 IoU 99.58–99.96%，最大中心偏差 0.5 逻辑像素、底部偏差0；独立阴影分均100，实际1×/4×接触覆盖全100%。这不是审美评分、更不是正式审批；alpha IoU 单独不能检测原背景，未经清理的原图 IoU 达99.92%仍因透明度/锚点失败。
- 原始 atlas 底色、实际白底、真实 4×层偏4逻辑像素、实际32×32低清退化放大四种负例全部拒绝（50/30/55/90）。[实证 JSON](preview/prop-quality.json) · [正反例](preview/prop-negatives.png)。最后一种即使分数90也触发硬门禁，不得入库。
- 实际 Scene Kit 生产批次 34249d6fccdefa70；4件候选原生输出与独立 PNG 的解码像素完全一致。两种原生组合含4件换位、每种各8阴影层；开关阴影不动任何物体，两个布局35,441不透明物体像素完全保持，每个布局分别20,602/21,089像素实际变暗，无变亮。见 [实证](preview/native-scene-review.json)。
- 质量工作台新增独立道具专项，可检索4件并打开实际回执，旧182角色、24装备、57地表、8老家具阴影、14特效结果不改；真实 Chrome 1440/390 都打开4件场景工厂候选、复验两布局/独立阴影、质量页和独立验收页无溢出，0页面/HTTP错误。[浏览器证据](preview/browser-review.json) · [交互审片](../../../tools/workbench/README.md#原子质量检测benchmark-v2)。
- 原图生成工具耗时35秒；从实际源图输出至首次真实工厂+浏览器完整候选237秒，加入更多真实负例重新验收288秒。初始原料底色不合格、布局越界、工厂ID过长均在过程中修正；与角色、装备批次的复杂度并不相同，不能以此声称同类量产速率提升。 [生产计时](preview/production-receipt.json)。

## 复现
从仓库根执行（Python需 Pillow/NumPy/SciPy）：
```sh
D=art-source/scene-kit-v1/dot-craft-furnishings-v2
python3 "$D/pack.py"
node tools/scenes/build.mjs "$D/kit.json" > "$D/build-receipt.json"
node "$D/check-v2-props.mjs"
node "$D/check-native-scene.mjs"
# 另开终端 STUDIO_PORT=5289 node tools/workbench/index.mjs serve
node "$D/check-browser.mjs"
```
仅独立工厂候选供应。未注册正式项目场景、碰撞或玩法系统。

附加复验：四件场景工作台均实际显示对应 4× 源路径；Benchmark/质量页108/108单测与既有场景/布局10/10集成测试通过。
