# 旅人凉亭 · 正交俯视返工 V2

用户 17:06 指出原凉亭斜向透视与地图轴不一致，V1 是装配/遮挡证明，不是视觉验收。旧图和其证据完整保留；本次另做真实原图候选，前屋顶及两前柱、后柱及座椅两个必要层，无新增状态、不逐柱拆。原画生成遵循项目正交俯视、正向零偏航、左上光，真实原生场景和既有角色对照。

- [旧错误轴实测](preview/projection-old.png) · [新轴实测](preview/projection-new.png) · [实际同机位庭院](preview/actual-courtyard-ortho.png) · [双宽审片](review.html)
- 主线的 projection ≤3° 门禁，采用游戏地面方格轴而不是旧错误图为基准。现场人工标注真实可见棱边并记录实际源哈希，旧屋脊角差9.6282° 被拒，V2手工采样四棱均与对应轴对齐，另注入5°错误被拒。此检查严格反映这些标注可见边，不是自动从任意PNG估算全3D相机俯角；所有后续新资产必须记录轴和同场真实参考，角度缺证不能算正式通过。
- 真实源 1254²，按 alpha≥8 裁剪、近不透明归一后放入64逻辑画布，4×真实原画下采；独立阴影由真实新轮廓生成。1×/4×重组与新源精确，真实 3× 工厂同样精确；旧图不替换。实际 native batch `14b1070367d48d74`，锚点[32,58]→[96,174]、sort[96,168]。
- 真局部地面候选路线45点/0碰撞/最小余量0.5逻辑px，错误穿柱与座椅各26碰撞，另错误走未声明边缘29撞，均拒。正确/错误遮挡真像素差，1×亭前/亭内/亭后110/77/171，4×1503/876/2311，与角色无关区域0变化。
- 真 native L2/L3，双宽 1440 与390实际Studio两层、隐藏恢复、真实Prefab、1×/4×和反例互动均通过；庭院重新使用相同地面、照明、其他部件和角色，场景原生渲染批次 `9d8b5b645a580cca`；整体为视觉候选，不是正式地图。未要求此图自动成为正式标准；用户后续统一审阅，其他旧场景亦须复查投影。

复现从根路径：`python art-source/scene-kit-v1/dot-shelter-orthographic-v2/pack.py`，依次执行本目录 `build-adapter.mjs`、`build-plan.mjs`，`node tools/scenes/build.mjs art-source/scene-kit-v1/dot-shelter-orthographic-v2/kit.json > art-source/scene-kit-v1/dot-shelter-orthographic-v2/build-receipt.json`，再执行 `check-projection.mjs`、`check-native.mjs`，工作台5317运行后执行 `check-browser.mjs`。
