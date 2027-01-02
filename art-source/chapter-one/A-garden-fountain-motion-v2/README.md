# 雕花石泉 · 可选水流原子（MZ Animate）
独立静态构件来自 [庭园原子](../../scene-kit-v1/dot-town-garden-v2/README.md)，128,232 原作者底锚不变。源图 SHA 对齐原提交，静态、动态、只开池面、只开落水四种真实 MZ 工程动作。两个独立可编辑序列，每个48张从原始水材纹理采样的不同图，24fps / 2秒循环。池面从两个实际落点向外传播的位移场取纹理，落水采用向下移动的双相纹理连续交叉淡化；不是整体抖动、几何圆环或新增假水柱。没有改原石材、花朵、阴影或场景工厂主线；固定视角不用八向。仅原有雕花石泉的可选动态层，不重复计入新增原创资产，不声称求解真实流体或正式游戏接入。

## 原生质量证据
- 最新 MZ Animate c4a0f099，97个真实纹理源（1静态+48池面+48落水），SHA 逐件校验。
- 实际 MZ 48/48高清与64px下采样均不同、固定锚偏差0、掩模外变更0、RGBA alpha变更0；每帧至少4560池面及1017落水像素有改变。初版48组合画面不同但单层仅16/28独立纹理，门禁实际拒绝，加入连续双频流动、亚像素纹理采样后全通过。未降低计数。
- 0与2000ms相同只是复位；另外实际最后一个不同帧到第一个帧RGB差总量41322，普通相邻中位37745（1.095倍），不声称连续解析运动全覆盖。
- 两实际落水内部支持区分别215/246像素，真实相邻帧 +1px 向下误差116.18/102.77，小于不位移152.78/144.20和向上367.88/354.09；实际MZ反转序列键后向上误差117.96/106.66小于向下371.68/346.75，方向负例检出。仅素材向下流动的局部运动诊断，非真实速度或水动力认证。
- 实际冻结帧、分别关闭池面/落水均能验出缺失，且作为独立可用轨道在工厂显示。

## 双密度与原生场景组合
真实旧 1× 和 4× 静态纹理、草地/土路各自带影与无影四组合，共6组×48实际 native MZ 水层叠加（288帧）。每组48均不同，掩模外、alpha均0变化，关闭恢复旧底原像素。1×每帧395–397像素、4×5579–5649、实际场景1587–1599变化。发现真实低密度使用普通 source-over 会改变累计96个 alpha 样本（每帧2个），故孤立1×合成需使用 source-atop 保持原 alpha；4×与实际不透明场景 normal source-over 不变。该负例保留于证据报告，独立1×适配为候选合成约束，不宣称游戏引擎已经实现它。
[真实原生采样](preview/native-quality.json) · [真实上下文](preview/context-quality.json) · [动画审片](../../../tools/workbench/README.md#原子质量检测benchmark-v2) · [独立工程](projects/fountain/project.json)

质量页在原40场景道具版本与原结构100分之外单列动态审阅：动态证据缺失或方向、静态源、双密度上下文不合格显示 PENDING，不提高结构分。Chrome 1440/390 真实工厂四种动作、静态回退、HTML实际48帧图集、相位切换、64px显示样式均通过，无错误。场景审片仅直接播放原生采样，不把 HTML 视作游戏正式接入。

复现：
```sh
D=art-source/chapter-one/A-garden-fountain-motion-v2
python3 "$D/pack.py"
node "$D/build.mjs"
node "$D/check-native.mjs"
node tools/scenes/build.mjs art-source/scene-kit-v1/dot-town-garden-v2/kit.json
node "$D/check-context.mjs"
# STUDIO_PORT=5298 node tools/workbench/index.mjs serve
DOT_WORKBENCH_ORIGIN=http://127.0.0.1:5298 node "$D/check-browser.mjs"
```
