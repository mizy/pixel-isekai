# ARPG 刷宝肉鸽常用视觉原子试做

本批按用户 15:12 新指示，从原创透明源轨迹制作四个真正可编辑的 MZ Animate 动画视觉原子：
- 焰金命中：接触点 480ms 快爆发，三个独立碎芒从不同方向散开。
- 星涡蓄力：960ms 旋转收束，中心锚固定，三路游丝沿错相路径聚集。
- 霜晶范围：1120ms 地面视角环形扩展/保持/消散，中心透明，独立冰晶在边缘升起。
- 金辉掉落：1600ms 可无缝循环的稀有物品光柱，脚点固定，星芒独立错相升起/闪烁。

原始源稿两张，其中四核心纹理+四辅助独立透明纹理；实际像素密度至少6.9 px/逻辑像素，1x 与4x直接源重采样（未用低清放大冒充高清）。地面环按俯视地面视觉方向调整原稿角度；光柱是底部锚点，其余按接触或范围中心。四项目使用同一逻辑坐标、独立 core / a / b / c 纹理和真实位置、旋转、比例、透明度关键帧轨道。atom 独立核心，combination 加三条错相辅助轨迹；可任意复用核心或辅助纹理。三瞬态首尾透明、循环轨道首尾数值相同并且实际采样回绕像素一致。无世界或技能运行时改动、碰撞、伤害、掉落机制、共享动画引擎修改，无受保护现有游戏效果复现。用户只授权这一批特效试做，其他工作安排不变。

`pack.py`（Pillow, numpy, scipy）提取真透明源纹理；`build.mjs` 使用当前项目固定 MZ Animate SDK 生成编辑工程、验证与真实 25fps 采样；`review.py`（Pillow）将实际帧打包为无损 WebP（像素一致断言）与可离线播放的HTML、实际已存游戏截图地面裁片（context-receipt.json）作为比例参考。并非在游戏当前运行时注册。浏览器不临时绘制伪素材。源稿、纹理、可编辑MZ工程、采样/审片证据和4个实际工厂候选均独立存档。

报告：四项目 Atom/Combination 共216个采样（208个互异帧，各项目内计，含预期透明/环回帧），无可见边缘切裁、三个独立辅助路径，4个实际 Studio 人工可操作的播放入口通过自动化审片验证，1100/390 两宽离线可播放、时间轴和背景比例/锚点/原稿放大无网络或页面错误。预览 `review.html`。

生成脚本：
```
uv run --no-project --python 3.12 --with pillow==13.0.0 --with numpy==2.6.0 --with scipy==1.18.1 python art-source/chapter-one/A-arpg-loot-vfx-atoms/pack.py
MZ_SDK=/path/to/pinned/mz-animate/sdk/index.mjs node art-source/chapter-one/A-arpg-loot-vfx-atoms/build.mjs
uv run --no-project --python 3.12 --with pillow==13.0.0 python art-source/chapter-one/A-arpg-loot-vfx-atoms/review.py /tmp/Pixel-Isekai-ARPG-Atomic-VFX.html
node art-source/chapter-one/A-arpg-loot-vfx-atoms/verify.mjs /tmp/Pixel-Isekai-ARPG-Atomic-VFX.html
```
