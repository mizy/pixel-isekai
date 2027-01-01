# 光与暗 · 圣辉垂临 / 幽影吞蚀

两个不同运动机理的可复用视觉原子，不是同样贴图换色。

- **圣辉垂临：** 独立高分辨率绘画光柱、棱镜晶星、金色星芒。沿光柱纵坐标推进非均匀光波前沿，细光束错相、主要接触反射在波前到达后激活并随尾势退散。第200→600ms 可见最低前缘从86→237网格像素；接触辉光第600ms 强度0.97。8个独立晶星与22个微粒轨道。表面反光是透明的艺术近似，没有改共享实时光照、不宣称物理光学内核。
- **幽影吞蚀：** 独立黑紫暗核、影丝、黑曜石碎片。实际二维预乘 RGBA 通过向心旋涡反向轨迹输运，由外围三处错时注入向内部收束，场的加权 RMS 600→1200ms 从57.03→41.55网格像素。另有保留近黑中心的暗核空间扰动，26条向内卷收的碎片与7条独立影丝，0时/末尾透明。
- **源与候选：** 6张独立原创透明图，raw及直接采样1×/4×、源SHA、实际裁片位置、两个 MZ Animate 可编辑工程。共66个有效场序列、63条独立粒子轨道、152个真实25FPS组内采样、136个组内唯一。实际技能工厂逐帧播放、切原子/组合，1100/390离线原图、背景/比例/时间轴和同屏验收通过；不冒称正式游戏战斗接入。

查看 review.html、preview/native-context-contact.jpg 和真实 simulation-report.json、animation-report.json、verify-report.json。

## 重建

从仓库根运行：

```sh
uv run --no-project --python 3.12 --with pillow==13.0.0 --with numpy==2.6.0 --with scipy==1.18.1 python art-source/chapter-one/A-light-dark-vfx-lab/simulate.py
MZ_SDK=/path/to/pinned/mz-animate/sdk/index.mjs node art-source/chapter-one/A-light-dark-vfx-lab/build.mjs
uv run --no-project --python 3.12 --with pillow==13.0.0 python art-source/chapter-one/A-light-dark-vfx-lab/review.py /tmp/Pixel-Isekai-Light-Dark.html
node art-source/chapter-one/A-light-dark-vfx-lab/verify.mjs /tmp/Pixel-Isekai-Light-Dark.html
```

重建前另存已有工程、图集和验收证据，不覆盖原图。
