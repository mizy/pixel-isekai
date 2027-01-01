# 潮汐震波 V2 · 浅水膜、破碎水冠与真实反射感

15:38 用户反馈：V1水波纹缺少流体感和真实感。保留V1原图、工程与采样，仅将其从当前工厂候选中移除，并在本项目作同时间实际前后对照。V2不增加新的元素计数。

## 独立视觉源层

- **实际浅水膜：** 256×256二维守恒浅水高程/水平动量，Rusanov有限体积数值通量、CFL 0.42自适应时间步、弱视觉阻尼。实际波面高程和速度用于水膜覆盖、统一光向的表面法线、白沫与折射。泡沫为由速度输运的艺术标量，非真实三维界面破碎。初始扰动、6个受落水冲击的二次扰动均在求解场内；二次扰动按总量守恒配对，波前真实传播并衰减。视觉计算，不是工程认证 CFD，也未接入运行时物理。
- **可独立使用的透明水层：** 实际41张有效水膜序列（43个输出源帧含预期透明首尾），另导出每帧动态法线与 signed RG 位移图、B高程扰动、A水体覆盖。原始数据不包括任何地板像素。相对质量守恒误差1.26e-16；第5→21帧实际加权波前半径17.13→46.39网格像素。
- **独立绘画纹理和形变：** 新原创水冠、透明浪尖、玻璃质水滴和地面泡沫4张透明图，从源直采样1/4×。水冠289点512三角面，左/中/右三处分区错相驱动，同一时刻关闭三分区的对比测得局部真实网格最大位移28.52px、接触底部控制区差0。不是整图上下拉伸。
- **40条独立粒子轨道：** 5个浪尖跟真实传播波锋、7个地面泡沫、28水滴有不同抛落生命周期、阻尼和消散。六个选定水滴底部挂点与求解场二次扰动的确切帧和投影接触位置一致，六处误差0。其余喷溅为艺术视觉粒子。

## 实际 MZ 与背景预览验收

MZ Animate 固定 SDK b1b7de1 真实项目 `projects/water-fluid-v2/`：`atom`（水膜）、`splash`（水冠/浪尖/喷滴）、`combination` 3可编辑clip，共132个真实25FPS采样，124个组内互异，透明首尾、无可见裁切，预期余势空帧明确标注。真实技能工厂候选3clip独立播放/逐帧通过，V1保留历史不登记。

`preview/refraction-receipt.json` 将独立的模拟位移图作用于真实已存游戏地板截图裁片；峰值位移11.78px、实际5232背景像素变化，遮罩外逐像素一致且首尾还原；源资产本身不烘背景。本次折射只是审片用位移材质取样演示，正式游戏shader需主线接入和目标设备性能验证。

实际离线1100/390双宽检查同时间旧新、视图透明、背景折射开关（旧图不受影响）、不同水系层、原图/时间轴/真实播放无网络或页面错误。可操作 `review.html`，`preview/before-after.jpg` 与源像素回执，`video.py` 导出真实同相位旧新6秒静音视频。不改游戏技能、共享角色/动画工厂或物理规则。

## 重建

```
uv run --no-project --python 3.12 --with pillow==13.0.0 --with numpy==2.6.0 --with scipy==1.18.1 python art-source/chapter-one/A-water-wave-fluid-polish-v2/simulate.py
uv run --no-project --python 3.12 --with pillow==13.0.0 --with numpy==2.6.0 --with scipy==1.18.1 python art-source/chapter-one/A-water-wave-fluid-polish-v2/pack.py
MZ_SDK=/path/to/pinned/mz-animate/sdk/index.mjs node art-source/chapter-one/A-water-wave-fluid-polish-v2/build.mjs
uv run --no-project --python 3.12 --with pillow==13.0.0 --with numpy==2.6.0 --with scipy==1.18.1 python art-source/chapter-one/A-water-wave-fluid-polish-v2/review.py /tmp/Pixel-Isekai-Water-V2-Fluid-Compare.html
node art-source/chapter-one/A-water-wave-fluid-polish-v2/verify.mjs /tmp/Pixel-Isekai-Water-V2-Fluid-Compare.html
```

旧工程重建前另存备份，不覆盖用户认可的项目。源数据、透明贴图、数值字段、MZ 工程及素材/渲染验收证据分开保留。
