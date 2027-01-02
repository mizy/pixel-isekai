# 露娜五向分件

[全身设定](standing/concept.png) · [表情原稿](../../chapter-one/D.A4-expressions/luna/source/expression-original.png)

```mermaid
flowchart LR
  A[五向设定] --> B[可见区分件与遮挡补全]
  B --> C[每向 17 层]
  C --> D[七槽 PNG 图集和 JSON 挂点]
  D --> E[pack-parts]
  E --> F[正式游戏与角色工厂]
  F --> G[review.mjs 五向回拼与走跑]
```

当前制作源为 art-source/actor-parts 下 faces、hair、hats、coats、skirts、socks、shoes 的 luna.png 与 luna.json。按 uv 读取独立层。上衣包含颈、躯干、左右袖、袖口、手和披肩。袖口随前臂，披肩在手臂上方，斜向袜子按膝关节分段。原画只用于验收。

五向在 320 × 850 画布以 (160,834) 为足底基点，用 27 倍镜头拟合 F0 静止骨架。局部 box 为图层左上角减静止骨点后除以绘制倍率，宽高等比折算。restAngle 为已画入素材的静止角，运行时扣除。配方整体 1.10、颈点以上 0.56、髋距 0.60。正面裸头约 125 像素，排除星坠帽和卷发。

在仓库根目录运行 node .agents/skills/pixel-character-factory/scripts/rebuild.mjs 和 pnpm parts:inventory。用 node art-source/characters/luna/review.mjs --motion 检查 .verify/luna-review/comparison.png、metrics.json 与 60 帧动作。IoU 只度量同源重拼轮廓，另查远臂遮挡、膝部接缝和换装。
