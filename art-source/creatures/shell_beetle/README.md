# 239 甲壳虫 · 高清分层候选

**只完成原画/分件/绑定、7片段动作数据及旧游戏真基线。** 当前共同工厂基线未公开，待原工厂同步后审片、回放、登记和实战；没有写入正式新图集或标记实装。Dot 源候选基线为 3c39afdb00790562c60a716d6f358825cf33c899。

- 参考原 `public/assets/monsters/shell_beetle.png` 的圆甲、淡青独角、琥珀眼和黄褐腿，原创三向高清透明原画（`source/*-atlas.png`），墨绿青蓝双瓣独立硬壳、黄褐软腹，独立头、独角、触须，三对腿上下节，背向无正脸眼。27张高分层切片在source/pieces；4× `parts.png` 384×338、30部件含2短远侧腿和静态投影根。三视图各22节点，左仅原工厂镜像一次。源框、局部枢轴和SHA在source/part-provenance.json。
- [首版静态组合](verification/bind-guide-initial.png) vs [较短承重腿返工后静态组合](verification/bind-guide.png)，只是高分原画绑定参考，不是游戏或正式动画验收。保留原纹理的甲壳冷色窄亮边、柔腹与独立硬甲，避免常驻辉光/几何特效。
- [旧844真实出招](verification/baseline/844-shell_beetle-stand-windup.webp) · [旧568夜间真躲避](verification/baseline/568-shell_beetle-dodge-rest.webp) · [旧基线回执](verification/baseline/receipt.json)。原始Chrome截图以无损WebP保存、像素逐点一致。原出生(332,162)受控合法起点，844昼/568夜均站吃9、真实触控避开0，原地锁点/脚位不变，早期无提前伤，844实际输入击败。两档受控同一次原蓄力等量来伤的正面/绕后诊断5/9（是原伤害函数的受控探针，不冒称两次真实玩家攻击），前半圆原半径26。

## 动作
idle慢触须交替、walk三角步（左右三对独立上下腿）、windup 0.60秒：头缩与双甲合拢；attack 17帧/40fps，0帧与蓄力末接续，12帧实际0.30秒发力露出原黄褐腹，16帧合甲收势；hurt短甲片错位；death身体侧翻缩足及guard_tremble格挡震颤为**只制数据，待事件**。根没有动作关键帧，不驱动原位移或新盾效果。正式真实原判定和原角度不变。

用源打包重现：`uv run --offline --with pillow python art-source/creatures/shell_beetle/prepare_parts.py`。
工厂同步后配方 `scripts/art-factory/recipes/dot-239.json` 用原工厂 build、verify、review/fight、通过后 stage；与240共用 `node tests/e2e/dot-creatures-239-240.mjs .verify/dot-239-240-registered --rig`，再损坏单kind贴图做回退（`--broken=shell_beetle`），两幅旧档同场景、实际触控、旧玩法伤害位置、真实同机位性能/纹理层数等。未满足关口的任务保持未勾，工厂公共问题交Codex。
