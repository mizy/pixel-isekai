# 239 甲壳虫 · 正式野怪分层纹理 v2

**正式公开美术工厂已登记原生 kind；5 个运行时基础动作，另 2 个作者片段只审核未连接事件。** 原画、旧贴图和 v1 纹理均保留；不改变原生命值、判定、位移、锁定或掉落。共同工厂基线为 382ba0bd3f474619b6270505530204b98e686f95。

- 参考原 `public/assets/monsters/shell_beetle.png` 的圆甲、淡青独角、琥珀眼和黄褐腿，原创三向高清透明原画（`source/*-atlas.png`），墨绿青蓝双瓣独立硬壳、黄褐软腹，独立头、独角、触须，三对腿上下节，背向无正脸眼。27张高分层切片在source/pieces；4× `parts.png` 384×338、30部件含2短远侧腿和静态投影根。三视图各22节点，左仅原工厂镜像一次。源框、局部枢轴和SHA在source/part-provenance.json。
- [首版静态组合](verification/bind-guide-initial.png) vs [较短承重腿返工后静态组合](verification/bind-guide.png)，只是高分原画绑定参考，不是游戏或正式动画验收。保留原纹理的甲壳冷色窄亮边、柔腹与独立硬甲，避免常驻辉光/几何特效。
- [旧844真实出招](verification/baseline/844-shell_beetle-stand-windup.webp) · [旧568夜间真躲避](verification/baseline/568-shell_beetle-dodge-rest.webp) · [旧基线回执](verification/baseline/receipt.json)。原始Chrome截图以无损WebP保存、像素逐点一致。原出生(332,162)受控合法起点，844昼/568夜均站吃9、真实触控避开0，原地锁点/脚位不变，早期无提前伤，844实际输入击败。两档受控同一次原蓄力等量来伤的正面/绕后诊断5/9（是原伤害函数的受控探针，不冒称两次真实玩家攻击），前半圆原半径26。

## 动作
idle慢触须交替、walk三角步（左右三对独立上下腿）、windup 0.60秒：头缩与双甲合拢；attack 17帧/40fps，0帧与蓄力末接续，12帧实际0.30秒发力露出原黄褐腹，16帧合甲收势；hurt短甲片错位；death身体侧翻缩足及guard_tremble格挡震颤为**只制数据，待事件**。根没有动作关键帧，不驱动原位移或新盾效果。正式真实原判定和原角度不变。

用源打包重现：`uv run --offline --with pillow python art-source/creatures/shell_beetle/prepare_parts.py`。
正式工厂配方 `scripts/art-factory/recipes/dot-239.json` 用原工厂 build、verify、review/fight、通过后 stage；与240共用 `node tests/e2e/dot-creatures-239-240.mjs .verify/dot-239-240-registered --rig`，再损坏单kind贴图做回退（`--broken=shell_beetle`），两幅旧档同场景、实际触控、旧玩法伤害位置、真实同机位性能/纹理层数等。未满足关口的任务保持未勾，工厂公共问题交Codex。

## 正式 v2 实战验收

- [工厂回执](verification/native-v2/factory/receipt.json)：7片段、1221检查，原生同场回放命中 tick 55 / 208，各伤害 9。原工厂真实[出招姿势](verification/native-v2/poses/844-attack-12.webp)与[568宽审片](verification/native-v2/poses/568-attack-12.webp)。
- 相同原生地图的旧/新真实触控战斗：844日、568日、568夜，站吃9、走位躲避0，原脚位和锁向不变，844真实攻击击败；甲壳虫同一原生蓄力受控等量来伤正/背 5/9。对应[旧回执](verification/native-v2/game/before/receipt.json)与[新回执](verification/native-v2/game/after/receipt.json)，分别故意破坏[甲壳虫](verification/native-v2/game/fallback-beetle/receipt.json)及[沼泽蟹](verification/native-v2/game/fallback-crab/receipt.json)贴图仍保留本物种旧图集与其他登记物种。
- 实机夜间 v1 深材料导致轮廓丢失，改 packed stone/shell material 中间色 gamma=0.72，不动 alpha（逐像素一致）、枢轴、动作、阴影、现有光照程序，不额外发光。[v1](verification/native-v2/game/night-texture-v1.webp) / [v2](verification/native-v2/game/night-texture-v2.webp)为实际同场本机游戏截屏。
- 原图同屏自然怪组（非注入怪物）：昼/夜 844 每组180帧；rAF p95 保持 16.7–16.8ms，主回调CPU p95 昼 2.5→4.1、夜 2.5→4.5 ms；包含模拟和提交非纯GPU，也不代表满屏怪负载性能。详见[旧同屏](verification/native-v2/game/dense/before/receipt.json)、[新同屏](verification/native-v2/game/dense/after/receipt.json)及[每次真实战斗性能对照](verification/native-v2/game/performance-summary.json)。
- 尚未宣称死亡、额外动作独立触发：当前官方运行时只授予基础5态。这些额外素材可审片，不写游戏行为。
