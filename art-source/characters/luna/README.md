# 露娜五向分件

[表情原稿](../../chapter-one/D.A4-expressions/luna/source/expression-original.png) · [斜向头部原稿](../../chapter-one/B03/source/luna-diagonal-head-source.png) · [新绘全身设定](standing/concept.png)

```mermaid
flowchart LR
  A[全身设定] -->|独立生成| B[头部件五向图]
  A -->|独立生成| C[衣装五向图]
  B --> D[build.mjs]
  C --> D
  D --> E[六槽独立图集和挂点]
  E --> F[正式配方]
  G[库存 navy 袜] --> F
```

从仓库根目录运行 `node art-source/characters/luna/build.mjs`。脚本只读取 [头部件](standing/heads.png) 和 [衣装件](standing/wardrobe.png)，按透明格定位。前发和侧发保留五官开口。短斗篷随躯干，袖子在肘部分段。原画只用于外观对照。

随后运行 `node .agents/skills/pixel-character-factory/scripts/rebuild.mjs` 和 `pnpm parts:inventory`。正式动作使用女性骨架，五向加镜像。裸头回归用 `node --test tests/integration/resident-looks.test.mjs`，在同一倍率渲染正面 head 层，透明度至少 128 的首末行均计入。按角色整体和头部倍率折算后，与米拉相差超过 5% 触发失败。高挑体型另按 T0 标定。

## 比例与对照

露娜复用标准女性骨骼和动作，配方在 [cast.json](../cast.json)。整体倍率 1.10，颈点以上额外乘 0.66，站距为初始髋距的 0.60。米拉和罗莎保持各自原有比例。

运行 `node art-source/characters/luna/review.mjs --motion`。在 `.verify/luna-review/` 查看以下证据。

- comparison.png 上排原画，下排正式图集。五向共用同一镜头倍率，按足底和站姿中心注册。
- diff.png 橙色表示原画独有，青色表示拼装独有，灰蓝表示重合。原画按色差与亮度排除灰底和投影，拼装按 alpha ≥ 128。metrics.json 的 IoU 只反映轮廓，不能判断内部纹样是否一致。
- lineup.png 采用同一游戏倍率，裸头从头层顶部量到下巴，排除帽子、发型。刻度为各自头高，底线为共同足底。
- frames 目录为两轮走路、三轮跑步的 60 帧。按 25 fps 播放。
