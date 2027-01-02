# 正面人脸与素体独立量测

[评测协议](../../../../docs/project/dot-face-body-benchmark.md) · [人脸数值](face-measurements.json) · [素体数值](body-measurements.json)

![量测示意](guide.png)

在项目根目录执行。省略候选目录只输出参考值，传入时另报候选值和有符号偏差（候选减参考）。脚本不修改图片、不自动找点、不打审美分。

```sh
D=art-source/characters/references/anatomy
node "$D/check.mjs"
node "$D/measure.mjs" face
node "$D/measure.mjs" body
node "$D/measure.mjs" body "$D"
```

| 命令 | 候选目录内容 |
|---|---|
| face | 单独 head.png 和按 [face-points.json](face-points.json) 格式独立标注的点。参考图来自[米拉完整头层](../mira/v1/head.png)。 |
| body | [pivots.json](pivots.json) 同名的 8 张透明 PNG，及候选实际绘制枢轴 pivots.json。替换单件时其余七件用对应参考。 |

画布 600 × 1024，坐标从左上起算，左右指看图者左右。透明度 ≥ 128 计入边界。眼点取虹膜中心，眼角取眼裂两端，眉与耳取视觉中心，嘴取闭口中点。当前点位为首轮人工估计，不能复制给候选冒充测量。

素体来自已试看的成年女性比例试验，按同一比例映射到 819 px 身高。far、near 是腿，pelvis 是骨盆层，body 是躯干，Arm 是上臂，Hand 包括前臂与手。按 pivots.json 的顺序直接叠放，再放 guide-head.png 得到 figure.png。示意头与人脸评测共用米拉 v1 完整头层。运行 `node art-source/characters/references/anatomy/guide.mjs` 可重建示意图。check 会核对 [F0 正面](../profiles/standards/candidate/F0/down-base.png) 与这九层的逐像素一致性。headless.png 为无头预览。身体保留底模的遮挡层。此处没有使用米拉装备包里的同名衣身与袖子。

人体侧腰宽取躯干 y=515…549 各行宽度的最小值，髋宽采样取骨盆 y=610、620 较大值，颈宽取 y=400。只适用于当前正面站姿。关节跨度取两点欧氏距离。Hand 枢轴在肘部，腿的枢轴在髋部。骨盆层左上定位点不能当作髋关节。运行时骨架与绘制点对齐仍需单独验证。测量脚本使用固定颅顶 161 和头高 234，实际换脸后的整人比例应重测。
