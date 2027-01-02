# 铁艺庭门 · 五样板 3/5

候选交付，未经正式标准批准。只拆固定石柱框和左/右活动门扇，保留旧铁门的原始开启图、哈希和独立阴影；不另拆锁、徽记、栏杆装饰。两种门扇状态是同一真实部件的不同投影，不计为新原创或五个不同物件。关闭状态来自原真实门扇纹理的平面横向投影及阈值对齐，固定石柱框不动；不是整图旋转、不是生成新的原画。静态开关两端可用，连续开关动画和正式碰撞/导航还未接入。

- [可操作双密度原生预览](review.html) · [量化证据](preview/gate-quality.json) · [浏览器回执](preview/browser-review.json)
- [开门实景](preview/open-yard.png) / [关门实景](preview/closed-yard.png)
- [原生工厂配方](kit.json) · [装配空间与状态合同](recipe.json) · [来源](source-manifest.json) · [状态阴影](shadow-manifest.json)
- 真实 Scene Kit 批次 `9f8e8b7c3b0ed9b8`，1 个固定框、2 门扇、2 状态 L2、2 显式 L3 同位置双状态。逻辑 anchor [32,58] → native [96,174]；左右挂点 [17.25,55.5]、[46.75,55.5]；固定框及两门扇状态的挂点、占地统一。因碰撞变化，不允许直接使用普通资产 swap 来切视觉状态。
- 实测 1×/4×/实际 3× 开启图与旧源完全一致；不变的固定框不透明像素 611/10759，变化 **0**。中央 6 逻辑像素宽图像感知区域开启时有效墨迹0，关门123/1765。关闭阴影由实际新状态轮廓和原先左上光照投射系数生成，四倍密度投影/接触阴影实际变化5084/1278像素，保留旧开门阴影。
- 状态通行采用美术空间测量后的显式局部地面候选（并非游戏碰撞引擎）。同一路径93点，开门碰撞/未声明0/0、最小连续余量1.75逻辑px；关闭碰撞27、未声明49，拒；另外穿门扇/石柱路径各35碰撞，拒。碰撞半径1.5px、步长.25px；连续余量保守验证。
- 两真正原生 L3 由实际层重组与原生输出逐像素一致；双宽浏览器实际打开两个 L2 与两 L3、三独立层隐藏/恢复、开/关和1×/4×切换，零网页错误及溢出。保留独立真实3×适配，不冒充新的正式场景Benchmark审批。

复现（从仓库根）：

```sh
D=art-source/scene-kit-v1/dot-gate-assembly-v1
python "$D/pack.py"
node "$D/build-adapter.mjs"
node "$D/build-plan.mjs"
node tools/scenes/build.mjs "$D/kit.json" > "$D/build-receipt.json"
node "$D/check-native.mjs"
STUDIO_PORT=5317 node tools/workbench/index.mjs serve
# 另一终端
node "$D/check-browser.mjs"
node --test tests/integration/scene-gate-assembly.test.mjs
```
