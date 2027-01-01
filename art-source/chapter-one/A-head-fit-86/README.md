# 成人头部 86% 与罗莎盘发适配

2027-01-01 用户确认 86% 成人头部整体比例，并指出罗莎新发型正面偏小、遮脸。对 female/male/sturdy 三类共享 runtime 体型改 head=0.86；child 保持 1。只调整罗莎新盘发五向挂载盒、保留原始纹理、现有身份和正式搭配。未改骨骼、动作或 runtime 代码。原有英雄专属原生绑定不受共享头部尺寸影响。

## 原生验收
- 基线：42aee732；baseline 与 after 分别在独立 Node/Vite 加载进程读取真正的不同数据，非缩放截图或修改同一实例。
- `check.mjs` 对 24 个实际正式角色的待机/移动、八向分别保存前后渲染哈希，共 768 样本。
- 22 个成年角色渲染变化；儿童及专属 hero-four 渲染逐像素一致。所有非头部图层的变换/裁片未变化。
- 罗莎候选头发以原始脸部像素标定双眼及眉毛小窗。真实 hair layer alpha 覆盖：左眼 6.4%→0%，右眼 23.6%→4.8%。正常正面双眼区域试验门槛 10%，故意缩小/下移的反例达到 33.2%/47.2% 并报错。此门槛只适用于该正常可见双眼原子，不用于刻意遮眼设计。
- 全量原子 benchmark（独立分支）：478 项，3072 个跑步帧，原有 5 项硬失败未增加；需审片由 41 变为 43，部分旧制作头身目标与新 runtime profile 不一致，未修改既有验收阈值；6 角色待定标不变。
- 正面原生局部及反例见 preview/review.png；数据见 preview/report.json。正面眼区是定标试点，非所有发型/视角的全量遮挡合格声明。

## 复验
在独立工作树备份当前 profile 源/生成表及 catalog。临时使这三文件与 42aee732 一致，执行 `node art-source/chapter-one/A-head-fit-86/check.mjs --baseline`；恢复当前分支三个文件，再执行 `node art-source/chapter-one/A-head-fit-86/check.mjs`。脚本输出 .verify/atoms/dot-head-fit-targeted。不要在正在运行的主工作树覆盖数据。
