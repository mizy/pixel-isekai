# 第六批 · 潮珊珠环、星穹琉璃独立法器部件

4个全新独立游戏视觉原子：潮珊珠环、星穹琉璃、白桦瓷纹、琥珀胡桃。原始新图1254×1254（ImageGen），各部件的真实源裁片、源hash、相同视觉插槽、1×/4×/8×/16× PNG保留。透明请求仍存在半透明底色，按原真实高alpha连通区域分离，原稿未改；每个视觉逻辑像素实际原图采样密度18.22–36.17，因此先做真实16×归一化、低密度均由该原生高密度降采样，绝非1×放大。四种组合真实轮廓及材质不同，不计排列为新增；本批累计原创候选30个（18角色、8装备、4道具）。

## 真正缺陷与质量验证
- 首轮低密度点采样与视觉连接校准不良，实际4种1×组合全部断缝（重叠0）。保留初始真实校准点并完全重放：[原例/修后](preview/initial-gap-replay.json)。源图不变，调整原图上接点及真实高密度抗锯齿降采样之后四组合均重叠6像素；四密度16组合均有真实连接，未降低门槛。
- 全装备库28件、88张独立分件PNG、272实际共享密度搭配，28/28结构候选、0断接；含此前剑和法器及CC0；新新增80个共享密度组合。实际纹理偏移与握点像素擦空负例仍拒。
- 23,040个实际原生八向动作帧（新增3840），视觉法器只替换真实原生手持层、保持既有pose/身体和其它层完全不变。MZ c4a0f099 external inspectMotion 0握点错误，握点数学坐标零差，端点4.02e-14px，实际握点像素23,040/23,040皆在，最大0.718px。原24部件测量值、旧192真实组合与原19,200帧组逐项相同，不因新增扩大回归。
- 4个真正独立可编辑 MZ 静态拼装项目，分别使用冠体/杖杆两个实际源层，渲染与独立组合PNG的 alpha 完全相同，实质区域最大RGB通道差≤2。当前武器工厂星辉法杖版本能实际打开四项并显示4个不同渲染结果；初版检查视图裁底，独立审片脚点改为[128,230]（不是游戏握点[128,160]），不改原始真实骨骼/素材。静态纹理审片为1向，真实八方向游戏骨骼另有原生候选证据。Chrome 1440/390双宽质量、武器工厂、四密度预览均通过，0错误，质量/独立页无溢出。
- 新图工具33.5秒，源输出到完整工厂候选278秒（含实际返工、4项目和两宽度额外验收）。当前并未建立与此前完全等范围的整线速度对照，不声称已提速。113项单测全通过。

[交互预览](../../../tools/workbench/README.md#原子质量检测benchmark-v2) · [原生八向画面](preview/equipment-native-new-combos.png) · [真实静态逐件](preview/equipment-visual-quality.json) · [实际原生动作](preview/equipment-native-visual-motion.json) · [旧件全部回归](preview/prior-equipment-regression.json) · [生产计时](preview/production-receipt.json)。

## 复现
在仓库根执行：
```sh
D=art-source/chapter-one/A-sixth-modular-focus-atoms
python3 "$D/pack.py"
python3 "$D/verify-initial-gap.py"
node art-source/chapter-one/A-equipment-benchmark-v2/check-visual.mjs A-fourth-modular-sword-atoms sword A-sixth-modular-focus-atoms staff
node art-source/chapter-one/A-equipment-benchmark-v2/check-native-motion.mjs A-sixth-modular-focus-atoms
node "$D/factory-build.mjs"
# 另开工作台 STUDIO_PORT=5295 node tools/workbench/index.mjs serve
node "$D/check-browser.mjs"
```

不做实际技能特效、攻击机制、掉落、登记或主线合入。
