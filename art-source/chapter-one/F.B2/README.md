# F.B2 怪物非战斗行为 · 六正式体型候选

已完成独立候选自验，未正式实装。真实原六体型原生审计 original-audit.json / original-native.png 识别旧方向 down/right/up（left 原镜像），先沿用已有轨道，不重复生成。候选采用独立 SE、NE 相应真实纹理、几何投影、深度与 SW/NW 补偿，不把原四向改名。总 review.html 为完整独立索引，六份自包含离线互动审片均保留，实厂截图双宽且本地索引点击六项测试通过。

| 正式 ID | 仅补的动作 | 沿用原轨道与体型 | 原生方向帧 |
|---|---|---|---:|
| slime | 观察 observe，核心左右凝视 | 原 idle、jump、land_spread，真实透明材料重投影 | 784 |
| forest_wolf | sniff 嗅探、crouch_watch 伏低 | 原 idle、landing_slide，八个真实新斜向头肩臀躯干纹理，旧肢体和尾 | 1128 |
| bristle_boar | root_ground 拱地、hoof_scrape 刨蹄 | 原 idle、crash_stop，八个真实新斜向头、猪鼻、肩和臀纹理，旧鬃刺、肢体和獠牙 | 1032 |
| goblin | look_around 张望 | 原 idle、alert_peek，不重复警戒；新六斜向头部、皮甲、草裙纹理，保留原武器与手 | 648 |
| cave_bat | hover_turn 悬停偏转 | 原待机和飞行，F.B1 四斜向头与翼面原候选 atlas 字节级复用；不重复生成头，不复制退场 | 736 |
| paper_crane | hover_turn 悬停偏转 | 原 idle、glide_turn，六个真实斜向原创纸身、纸颈和纸尾分件，原折翼、层次 | 744 |

共 5,072 原生方向帧，336 次真实新版角色工厂双宽方向逐项可变帧检查，六份离线审片双宽、逐帧、方向和原/慢速全部通过，统一索引双宽6项可进入。每个新动作起终帧完全一致；未改原共享战斗、事件、AI 或灯光。每种原有动作哈希保留，原四向每动作首、中、末帧实际渲染比较差异0。新增斜面头/身体和透视层次用于独立候选；真实新斜向战斗、原地状态选择接入仍归主会话，不能将候选称为游戏实装。

- 史莱姆真实内核往返，根与裙边无漂移，原弹跳和落地直接使用。
- 灰狼、野猪每向直接按实际原足端纹理半径及二节真实关节解算，固定支撑误差约1.3e-14逻辑像素；灰狼探测点降低1.87–4.35逻辑像素，伏低压身2像素。野猪可见鼻端接近原足端投影地面，7方向误差最大0.684逻辑像素，北面原鼻部不显示不冒充触点；刨蹄抬起约1.55像素并横向扫1.29–1.65，其余三蹄固定。
- 哥布林头胸轻转与双耳反馈，已保留原锁定脚端（实际两脚采样误差约0）；原警戒动作不重做。
- 飞行两体型的地面影根和悬停机身水平锚点0漂移，新偏转翼根/翼尖层次有实际幅度、机身垂直升降、头颈偏转，原战斗选择器依旧 idle/attack/hurt。不是新 AI。
- 斜向源保留透明原图、实际连通素材裁切和真实 atlas 追加，原 atlas 所有像素逐字节不变。生成素材透明边缘过滤低 alpha 棋盘/光晕，不保留背景。每体型原生静帧和纹理实际审图。仅 Bat 为已完成 F.B1 源复用，不重复计数。

重建（游戏根目录）：node audit.mjs、node build-slime.mjs、python pack-diagonal.py、node build-beasts.mjs、node build-flight.mjs、DOT_CHROME 各 factory 脚本、python pack-slime.py / pack-beast.py、node make-slime-review.mjs / make-beast-review.mjs & make-index.mjs，实际 browser-check.cjs、beast-browser-check.cjs、index-check.cjs。中间帧不提交，全部原素材、配置、独立真实工厂和审片证据保留。
