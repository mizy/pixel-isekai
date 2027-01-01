# 木与毒 · 森灵绽生 / 蚀沼毒雾

两个可复用元素视觉候选，不改游戏规则、共享引擎或角色资源。

- **森灵绽生：** 一张原创有根藤蔓纹理（334×546）与三种错相、独立根位、不同高度和弯曲方向的真实视觉形变。根部控制点的弯曲位移恒为 0；中心藤的可见最高点 240→480ms 从166→43网格像素。连续的高度前沿遮罩与弯曲空间逆映射保留原木纹/叶脉，后期从顶部退散。3处独立花开、27个花叶粒子。是离线艺术生长，不是植物力学模拟。
- **蚀沼毒雾：** 透明绘画毒雾原图（588×343）、一张玻璃质毒泡与三张各自独立黏液滴。低位二维 256² 透明密度场以两源错相注入、变时速度场反向轨迹输运、Gaussian 扩散及消散，投影 RMS 240→1200ms 从54.24→71.72，面积真实扩展。动幅控制在地表层，24个毒泡缓慢上浮、膨胀/破灭，12个独立黏滴；源图边缘的低透明尾形使用20px柔化，原始裁图和图集不变。不是现实毒物或游戏运行时物理。
- **交付：** 8张真实独立来源子纹理、原稿/透明裁片/直接1×4×、挂点清单与原图SHA、72张有效场序列、66条独立粒子轨道，MZ 两工程各 atom/combination，168个真实25FPS采样，153个组内唯一帧。真实技能工厂播放、时间轴、切clip、1100/390 离线预览、透明头尾、无可见裁切已验；只为原子候选，尚未接入正式战斗。

查看 review.html 操作高清原图、独立层、同屏、时间轴和实际历史地牢地面裁片上的原子；技术报告 simulation-report.json/animation-report.json/verify-report.json 与源文件独立保留。

## 重建

从仓库根运行：

```sh
uv run --no-project --python 3.12 --with pillow==13.0.0 --with numpy==2.6.0 --with scipy==1.18.1 python art-source/chapter-one/A-nature-poison-vfx-lab/simulate.py
MZ_SDK=/path/to/pinned/mz-animate/sdk/index.mjs node art-source/chapter-one/A-nature-poison-vfx-lab/build.mjs
uv run --no-project --python 3.12 --with pillow==13.0.0 python art-source/chapter-one/A-nature-poison-vfx-lab/review.py /tmp/Pixel-Isekai-Nature-Poison.html
node art-source/chapter-one/A-nature-poison-vfx-lab/verify.mjs /tmp/Pixel-Isekai-Nature-Poison.html
```

重建前先另存已有工程及证据，图集原稿不覆盖。
