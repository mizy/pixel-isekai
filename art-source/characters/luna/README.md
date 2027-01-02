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

五向在 320 × 850 画布以 (160,834) 为足底基点，用 27 倍镜头拟合 F0 静止骨架。局部 box 为图层左上角减静止骨点后除以绘制倍率，宽高等比折算。restAngle 为已画入素材的静止角，运行时扣除。正式配方整体 0.98、颈点以上 0.94、髋距 0.60、身体横向系数 1.08。头、帽子及前后发保留原宽。CAST-001 在 14 倍正面静止帧量得身高 361 px，裸头高 97 px，约 3.72 头身。露娜允许 3.5 至 4 头身。五向原画仅作造型对照，轮廓 IoU 会受比例调整影响。

在仓库根目录运行 node .agents/skills/pixel-character-factory/scripts/rebuild.mjs 和 pnpm parts:inventory。用 node art-source/characters/luna/review.mjs --motion 检查 .verify/luna-review/comparison.png、metrics.json 与 60 帧动作。IoU 只度量同源重拼轮廓，另查远臂遮挡、膝部接缝和换装。

## 轮廓与跑姿

浅灰底拆件完成后，在独立部件图集上调用 `.agents/skills/pixel-character-factory/scripts/split/matte.mjs` 的 `trimMatte(imageData)` 一次，检查暗底下的星坠、帽檐内侧浅紫饰带、发尾和指尖。只适用于浅色中性背景上的深描边。重复侵蚀会损伤饰带。分割准确度仍在清理前测量。

上衣的 `gait` 二元组按方向记录走跑时相对静止角的倍率和偏转角度。袖口和手同用前臂参数，上臂转动后重算肘点。正面采样要求肘不外撑、左右轮流前摆且手不横过腰带。用 `node --test tests/integration/resident-looks.test.mjs tests/integration/actor-batching.test.mjs .agents/skills/pixel-character-factory/scripts/split/segment.test.mjs` 检查外轮廓、摆臂及批量绘制。
