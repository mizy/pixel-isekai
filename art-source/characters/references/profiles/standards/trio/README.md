# 高挑女性、壮硕男性、儿童正式穿戴

```mermaid
flowchart LR
  A[五向独立部件] --> B[素体骨点与服装适配]
  B --> C[工厂拼装]
  C --> D[八向动作检查]
  B --> P[正式图集与穿戴配方] --> R[罗莎、格伦、小洛]
  A -->|初版去发拼装作为构图引导| E[V2 光头原画]
  E --> F[V2 穿戴原画]
  E --> G[裸头颅顶]
  F --> H[轮廓和标线对照]
  G --> H
  C --> H
```

[V2 光头稿](v2/bald.png) 和 [穿戴稿](v2/styled.png) 用于正面校准。两稿与拼装共用构图参考，不能作为独立盲测。原画像素只进入评测。[旧原画](concept.png) 的头身比例偏离目标，停用旧版的含发全高归一化分数。

从项目根目录运行。

```sh
D=.agents/skills/pixel-benchmark/scripts
V=.verify/trio/v2
node .agents/skills/pixel-character-factory/scripts/standard/build.mjs --trio
node "$D/trio-review.mjs"
pnpm benchmark character-motion
ffmpeg -y -framerate 25 -i "$V/frames/%03d.png" -pix_fmt yuv420p -crf 15 "$V/motion.mp4"
```

在输出目录查看 comparison.png、scores.json、five.png 和 motion.mp4。正面按[原画标线](v2/landmarks.json)平移中轴和鞋底，以原始像素比较。颅顶取光头稿，发顶单独记录。腰带、下摆和靴口取对应组件边界。偏差为拼装减原画，正值向下。白底任一 RGB 通道低于 230 计入前景，IoU 为交并比，色差按交集计算。每套的 -diff.png 中橙色仅原画可见，青色仅拼装可见，深蓝为交集。动作视频采用相同镜头尺度，覆盖正面待机、斜向和侧向走路、八向跑步。自动检查另覆盖全部八向三动作。

| 搭配 | 正面 IoU | 主要差异 |
|---|---:|---|
| T0 酒馆侍者 | 93.00% | 发髻轮廓与手部 |
| S0 铁匠 | 95.86% | 裤腿宽度与卷发纹理 |
| C0 小洛 | 88.70% | 双马尾、脸侧发束与表情 |

[穿戴参数](outfits.json) 依次为批次、部件 ID 和尺寸。hairOpening 控制刘海中央段宽度，外轮廓保持不变。hair 使用宽、高、相对颅顶偏移，hairFit 按方向保存水平和垂直偏移、宽高倍率。coat 使用衣宽、袖宽、相对颈点偏移，skirt 和 boots 使用宽高，waistLift 上提服装接缝。单位均为标定像素。新增穿戴时同时更新正面标线、对照画布范围和动作测试覆盖。
