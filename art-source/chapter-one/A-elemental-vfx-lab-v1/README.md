# 元素高级特效实验室 01 · 火、水、雷、岩

用户明确要求先学习业界 VFX 经验，然后持续制作各种元素效果、粒子、流体和波动。研究来源及十二系扩展表在 [VFX-PRODUCTION-GUIDE.md](./VFX-PRODUCTION-GUIDE.md)。

## 本批四不同类型原子

| 视觉原子 | 基础实际机制 | 细节组合 |
|---|---|---|
| 熔焰奔流 | 256²相对无散二维视觉流场，FFT速度投影、半拉格朗日输运、浮升、密度/温度衰减 | 33张可用场序列 + 3火舌 + 18余烬个体轨道 |
| 潮汐震波 | 256²显式阻尼差分波动方程，网格波峰向外传播，2.5D地面投影 | 35张有效波帧 + 6路浪尖 + 18水滴 |
| 雷霆闪链 | 12张独立原始透明电弧纹理的内部形变帧，不是整体转图 | 5处分支 + 15独立闪断粒子 |
| 岩崩碎裂 | 4种原始岩片图形，18个有初速度、阻尼、下落和落地余势的独立轨道 | 21张可用二维尘流场帧 + 接触闪芒 |

先计算独立场数据，再以 MZ Animate 真实 `sequences` API 选择透明帧，所有其他分件按个体位置、旋转、大小、alpha轨道可编辑。每个原子基础层/完整组合均独立。前次的火花纹理保留复用；本批新原画来自同一张透明稿中的火舌、浪尖、电弧和4种岩片，另取一枚真实水滴。本项目只供应原子视觉素材，不改共享 MZ Animate、游戏引擎、技能触发、伤害、掉落或碰撞。

实际二维离线显示场并非运行时流体/工程精度 CFD；电弧为艺术形变序列，岩片为可复现视觉弹道，不做真实物理伤害。MZ 项目使用场数据烘焙为轻量图片选帧，而不是让浏览器画几何线条冒充高质量特效。

## 工程和美术验收

- `simulation-report.json` 记录每帧实际源像素 SHA、记忆化种子、场指标。火焰密度质心在第5→19帧由181.77→109.67网格px向上漂移；投影后相对谱散度最大1.65e-5。水波加权波前半径第5→20帧 17.68→58.69，尘流加权扩张第3→13帧45.61→71.66；这些仅为视觉场测量。
- 4个真实 MZ 项目、101个有效内部序列源帧、84个不同粒子生命周期/轨道、8个实际clip共242个25fps采样、218个组内独特帧，预期起止透明、0可见裁切、review无issues。MZ Animate实际工厂4个候选都可重播、逐帧与切基础/组合。
- 无损WebP帧图集逐像素一致；1100/390双宽实际浏览器离线还原动画、背景、比例、时间轴、原稿放大与同屏峰值组合，0外网请求、0页面错误。实际游戏地板为历史已提交截图的裁片，不冒称正式接入。
- `review.html` 交互证据、`preview/`真实采样截图、`video.py` 可从相同MZ帧导出静音25fps视频。图层、帧、组合、缩放不重复计作新增4个原子。

本批仍在独立分支、仅技术验收，等待用户审美反馈。

## 重建

```
uv run --no-project --python 3.12 --with pillow==13.0.0 --with numpy==2.6.0 --with scipy==1.18.1 python art-source/chapter-one/A-elemental-vfx-lab-v1/simulate.py
uv run --no-project --python 3.12 --with pillow==13.0.0 --with numpy==2.6.0 --with scipy==1.18.1 python art-source/chapter-one/A-elemental-vfx-lab-v1/pack.py
MZ_SDK=/path/to/pinned/mz-animate/sdk/index.mjs node art-source/chapter-one/A-elemental-vfx-lab-v1/build.mjs
uv run --no-project --python 3.12 --with pillow==13.0.0 python art-source/chapter-one/A-elemental-vfx-lab-v1/review.py /tmp/Pixel-Isekai-Elemental-VFX-Lab-01.html
node art-source/chapter-one/A-elemental-vfx-lab-v1/verify.mjs /tmp/Pixel-Isekai-Elemental-VFX-Lab-01.html
```

build.mjs 从新项目目录重建，原有 projects 先移至独立备份；不得覆盖已被审片确认的工程。真实源 atlas 与数值场源帧分别在 source/ 与 sim/。执行经过验证的固定 MZ Animate 版本 b1b7de1。

> 15:38 用户退回旧潮汐震波的水体表现，V1保留为历史审片，不再列为当前工厂候选；同时间真实对照见 [水系 V2](../A-water-wave-fluid-polish-v2/README.md)。其他三系候选保留，不重复计数。
