# 冰风高级元素原子 · 霜晶裂生 / 翠风回旋

两种不同机理的视觉资产，不是同一个图形换色，不改战斗、主线引擎或角色动画。

- **冰晶：** 原创晶簇和独立冰片采用实际透明高清绘画，逐帧按根部到尖端的非均匀结晶前沿显露材质细节，峰值后不同晶面按空间裂解遮罩退场。34 条粒子轨道中 10 条滞后破片从晶簇位置飞离下落；其余冰尘及碎片有独立寿命。视觉生长/破裂近似，不声称是真实材料力学。
- **风绸：** 两张不同原创透明风绸在不同时间渐进注入，使用指定的变时涡旋速度场，以 40ms 步长反向轨迹在 256² 网格输运 premultiplied RGBA，并逐步消散。21 条独立叶片沿同一形式的局部速度场积分，不是整图旋转或统一粒子圆周运动。此为离线艺术流场，不是运行时 CFD。
- **源资产：** 原始透明图、分片 raw 和直接采样 1×/4× 纹理、来源 SHA 与裁切坐标见 asset-manifest。网格每帧报告见 simulation-report，真实 MZ Animate 工程原子/组合两个 clip 可单独选用，帧序列与粒子骨骼轨道仍然独立。
- **验收：** 27 张冰晶、30 张风绸独立有效序列，55 条独立粒子轨道，两个工程 144 个真实 25FPS 样本，113 个组内唯一画面；真实技能工厂候选入口播放、切 clip、逐帧操作，1100 / 390 宽度离线预览及透明首尾、边界均通过。背景为实际历史游戏地面截图裁片，属于预览，不宣称运行时接入。

查看 review.html（实际 MZ 采样、时间轴、高清源纹理、组合、同屏），preview/native-context-contact.jpg 及对应验收回执。原始源码均在此目录；技能工厂候选登记在 studio.json。

## 重建

从仓库根运行：

```sh
uv run --no-project --python 3.12 --with pillow==13.0.0 --with numpy==2.6.0 --with scipy==1.18.1 python art-source/chapter-one/A-ice-wind-vfx-lab/simulate.py
MZ_SDK=/path/to/pinned/mz-animate/sdk/index.mjs node art-source/chapter-one/A-ice-wind-vfx-lab/build.mjs
uv run --no-project --python 3.12 --with pillow==13.0.0 python art-source/chapter-one/A-ice-wind-vfx-lab/review.py /tmp/Pixel-Isekai-Ice-Wind.html
node art-source/chapter-one/A-ice-wind-vfx-lab/verify.mjs /tmp/Pixel-Isekai-Ice-Wind.html
```
重建前另存候选工程及证据，从原始透明图重建。
