# D20 伊芙琳 · 遗迹调查员八向角色候选

独立原稿候选，未接入正式游戏。以 main v1.16.0 044b3a3 为原世界和居民骨架。在现有西北遗迹边独立候选位置，不占艾拉位置，不修改废墟谜题、石碑或遗迹守卫。 新人物仅供主会话统一审阅后决定是否注册，不覆盖原角色。

- 原创新头部五个真实角度（前、东南、右、东北、后）及三身体角度、透明角色头像；以原居民分件为肢体基础，西侧经原骨架镜像，保持同一人物和材质。
- 八个独立 MZA 方向；七段动作：原地、步行、交谈、蹲下察看石片、双手阅读、羽笔抄录、取消；真实原生 25FPS 共 1760 帧。腿链连接最大 0.1549px，固定支撑漂移 0px。石片触点最大 0.00000000px；双手书本握点 0.1436px，羽笔握点 0.1960px，笔尖贴页 0.00000000px；各方向抄录接触采样至少 99；取消透明度 0。原地呼吸为原骨架真实闭环，非静帧。 原始纹理使用 `public/assets/ai/env/ruin-life/inscription-shard.webp`，仅作为工厂独立动作审片道具；不声称新地图摆放或真实触发。
- `route-report.json` 用原世界 API 验证 proposed anchor [80, 74]，碰撞半径 5，短路径每段四次插值。记录与原 NPC、POI 及原始怪物出生点的距离；静态初始位置不能证明游戏战斗安全。
- `review.html` 内嵌原生动画、八向选取及逐帧、原速、慢速，同一身份高清头像和实际 844×390 / 568×320 新版角色工厂画面。工厂候选不等于正式实装。

重建：游戏根目录 `python art-source/chapter-one/D20/pack.py`、`node art-source/chapter-one/D20/build.mjs`、`node art-source/chapter-one/D20/audit.mjs`、DOT_CHROME 实际运行 factory-check.mjs、`python art-source/chapter-one/D20/pack-review.py scholar`、make-review.mjs、browser-check.cjs。原稿与证据保留，不提交中间帧。
