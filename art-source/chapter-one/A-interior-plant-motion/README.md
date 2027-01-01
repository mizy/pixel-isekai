# 植物微风可选动效

与场景原子第三批的两种植物严格共用真实高清纹理。MZ Animate custom rig 每个 99 顶点、160 三角面，盆体顶点全部绑定固定根骨，只有上方植物网格随叶片骨做平滑小幅摆动。提供 `static` 和 `dynamic` 素材候选，非已注册的游戏动效。真实原生 256px 静态逐通道等于原图，动态 y>=144 盆体区域逐像素完全恒定，未出现翻面。独立工厂候选；不重复计入8个场景原子。

`build.mjs` 使用固定 MZ SDK b1b7de117ebcd8b0c20d2f5ce86bec960e38edb9 实际采样，报告 `animation-report.json`。可审片与场景组合见对应场景目录的 `review.html`。

13:51 用户反馈动态质感不足。此为 V1 旧版对照，后续使用 `A-interior-plant-polish` V2 候选，不删除原素材。
