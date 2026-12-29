# 240 沼泽蟹 · 正式野怪分层纹理 v2

**正式公开美术工厂已登记原生 kind；5 个运行时基础动作，另 2 个作者片段只审核未连接事件。** 原画、旧贴图和 v1 纹理均保留；不改变原生命值、判定、位移、锁定或掉落。共同工厂基线为 382ba0bd3f474619b6270505530204b98e686f95。

- 参考原 `public/assets/monsters/marsh_crab.png` 红褐大螯、扁甲、琥珀眼和菱形背纹，原创三向青灰扁甲、铜红甲壳大螯、独立眼柄与眼球高分透明母版。36个可编辑源件在source/pieces，4× atlas 576×452 含45独立贴图区（含8较短远侧件和静态投影根）；各视角35节点、八走足两节、两螯分别肩—腕—钳掌—活动钳指、两个独立眼柄，背部原色菱形不是发光。保留旧影源与原玩法，左向镜像由正式工厂完成。
- [首稿静态组合](verification/bind-guide-initial.png) · [降低身体、缩小前后螯朝向角，改善接地和钳指连接后的组合](verification/bind-guide.png)。放大原画静态构成检查，不是工厂或实际新骨架战斗。
- [844旧出招](verification/baseline/844-marsh_crab-stand-windup.webp) · [568旧夜间真躲避](verification/baseline/568-marsh_crab-dodge-rest.webp) · [旧数据](verification/baseline/receipt.json)。原始Chrome截图以无损WebP保存、像素逐点一致。原出生(208,84)受控合法起点，两尺寸原生站吃8/真触控避开0、原地攻击、原锁点与提前无伤均验证，844实际输入击败，保留原120度前扇半径30与原时钟。后侧安全位还需新接入后真实专项核验。

## 动作
idle眼柄和两螯错拍、walk横移八节足交替；windup 0.50秒两钳一高一低开合，attack 17帧/40fps，第0帧承接蓄力末，帧12真实原结算双钳合拢，16收回；hurt缩眼/螯，death侧倒松钳和side_return横移折返仅候选片段未触发。根固定、无新增碰撞体、伤害区或重复运动。独立真实钳指纹理而非旋转整个成品图。

用源打包复算：`uv run --offline --with pillow python art-source/creatures/marsh_crab/prepare_parts.py`。
正式工厂配方 `scripts/art-factory/recipes/dot-240.json` 通过原工厂 build/verify/review/fight 后才 stage，并用 `tests/e2e/dot-creatures-239-240.mjs .verify/dot-239-240-registered --rig` 验证真正读入图层、两档实际游戏输入、三种朝向、贴图损坏、前后原伤害与性能；不能用旧图或其他物种通过。正式公共问题按原分工交Codex，不复制/另造工厂。

## 正式 v2 实战验收

- [工厂回执](verification/native-v2/factory/receipt.json)：7片段、1221检查，原生同场回放命中 tick 49 / 171，各伤害 8。原工厂真实[出招姿势](verification/native-v2/poses/844-attack-12.webp)与[568宽审片](verification/native-v2/poses/568-attack-12.webp)。
- 相同原生地图的旧/新真实触控战斗：844日、568日、568夜，站吃8、走位躲避0，原脚位和锁向不变，844真实攻击击败；甲壳虫同一原生蓄力受控等量来伤正/背 5/9。对应[旧回执](verification/native-v2/game/before/receipt.json)与[新回执](verification/native-v2/game/after/receipt.json)，分别故意破坏[甲壳虫](verification/native-v2/game/fallback-beetle/receipt.json)及[沼泽蟹](verification/native-v2/game/fallback-crab/receipt.json)贴图仍保留本物种旧图集与其他登记物种。
- 实机夜间 v1 深材料导致轮廓丢失，改 packed stone/shell material 中间色 gamma=0.7，不动 alpha（逐像素一致）、枢轴、动作、阴影、现有光照程序，不额外发光。[v1](verification/native-v2/game/night-texture-v1.webp) / [v2](verification/native-v2/game/night-texture-v2.webp)为实际同场本机游戏截屏。
- 原图同屏自然怪组（非注入怪物）：昼/夜 844 每组180帧；rAF p95 保持 16.7–16.8ms，主回调CPU p95 昼 2.3→3.9、夜 2.2→3.9 ms；包含模拟和提交非纯GPU，也不代表满屏怪负载性能。详见[旧同屏](verification/native-v2/game/dense/before/receipt.json)、[新同屏](verification/native-v2/game/dense/after/receipt.json)及[每次真实战斗性能对照](verification/native-v2/game/performance-summary.json)。
- 尚未宣称死亡、额外动作独立触发：当前官方运行时只授予基础5态。这些额外素材可审片，不写游戏行为。
