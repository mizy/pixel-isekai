# 246 纸鹤 · 正式原生异形骨架 v2
保留原折纸鸟轮廓，三向独立原创米白和纸、靛蓝折痕、朱印翼尖，左向只由官方镜像。27 源PNG 加固定原影共28 4×贴图，10节点/方向，独立长颈、双翼、铰折和尖端。背颈无正脸。
0.45秒蓄力收翼，原帧12/17真正扫击；上下朝向同一画面右侧，水平朝向同一前景侧，原游戏身体偏移12不再作者根位移。5基础态及death/glide_turn仅作者数据；须经官方工厂、真实地图左右及前后与锁点、落空及失效回退验证，以上为作者候选阶段记录，正式接入结果见下。

## 原生接入验收 2026-12-29
- 官方 7 作者片段，1221 检查、实际命中回放见 [factory 收据](verification/native-v2/factory/receipt.json)，原生实际 5 基础动作、额外 death/特色仅审片。
- 844日/568日夜真实场景，站吃6、触控躲避0，旧版与新版、故障回退均通过；[旧](verification/native-v2/game/before/receipt.json) / [新](verification/native-v2/game/after/receipt.json)。实际自然小组（3–4只），同日夜各180帧，rAF p95 16.7–16.8ms，CPU具体见[旧](verification/native-v2/game/dense/before/receipt.json)/[新](verification/native-v2/game/dense/after/receipt.json)，非GPU独立耗时、满屏或真实手机证明。
- 原厂 v1 翼尖连接较松，v2 改翼尖末端平移减少缝隙而不改原根；真实原测试左向体偏(-20,-12)，站伤6、走位避0。本轮没有宣称所有斜向都实测。
