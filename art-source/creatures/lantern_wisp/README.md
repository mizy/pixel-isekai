# 244 提灯幽灵 · 正式原生异形骨架 v2
- 保留原造型的深靛裂布与暖琥珀灯，三向独立原创 36 高分透明件、37 个4×纹理，14节点/方向。原图、原切片、路径和源SHA见 source；背面无脸，实物灯架与玻璃/wick 分层。源静态 [bind-guide](verification/bind-guide.png)不是运行时证明。
- 动作含 idle/walk/windup/attack/hurt，另 death、empty_lamp_sway 为候选审片。蓄力0.85s，实击原生 frame12/17 的0.30秒，不另画光弹或新增伤害；需核实灯口与脚上10px原发射位置，不声称可调材质自身亮度。原根不动，素材紫布中间色 mild gamma.88。
- 真实原版同场 844日/568日/568夜共6轮，原生单发发射速度68、脚上10原点，站吃8，侧移躲首次光弹0。以首次真光弹消失为测量窗口；原间隔1.4s比弹生命1.5s短，下一轮需要再次走位，不能把第二轮新命中误判成首轮。见 [完整实战回执](verification/baseline/receipt.json)。此为正式接入前的旧图基线，后续正式验收见下。

## 原生接入验收 2026-12-29
- 官方 7 作者片段，1221 检查、实际命中回放见 [factory 收据](verification/native-v2/factory/receipt.json)，原生实际 5 基础动作、额外 death/特色仅审片。
- 844日/568日夜真实场景，站吃8、触控躲避0，旧版与新版、故障回退均通过；[旧](verification/native-v2/game/before/receipt.json) / [新](verification/native-v2/game/after/receipt.json)。实际自然小组（3–4只），同日夜各180帧，rAF p95 16.7–16.8ms，CPU具体见[旧](verification/native-v2/game/dense/before/receipt.json)/[新](verification/native-v2/game/dense/after/receipt.json)，非GPU独立耗时、满屏或真实手机证明。
- 原厂 v1 显示灯口与真实射弹原点有偏差；保持原图和手臂，v2仅改帧12局部灯枢轴，原生 sampleCreature 四向与脚线上10px位置误差约.00257世界单位。真正单发原初速度68、站伤8、避0，非额外伪描弹体。
