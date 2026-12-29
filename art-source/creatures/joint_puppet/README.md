# 247 木偶 · 正式原生异形骨架 v1
三向原创独立木纹部件共36原图切片，44张4×纹理含七远侧小件和原固定影；每方向20节点。空洞眼、暗胡桃木、红编绳、圆球肘膝、独立胸盆和手脚，背面无脸。保留原生成图，材料中间调整 gamma.78。
原角色背对玩家蓄力 .80 秒，原生帧12/17结算后方120°、半径24。作者局部胸腰拧转和手臂后扫，不动根，不另绘攻击，不人为转玩家方向。普通动作5态、死亡及untwist为候选审片；此为原候选设计，正式真实验证见下。

## 原生接入验收 2026-12-29
- 官方 7 作者片段，1221 检查、实际命中回放见 [factory 收据](verification/native-v1/factory/receipt.json)，原生实际 5 基础动作、额外 death/特色仅审片。
- 844日/568日夜真实场景，站吃8、触控躲避0，旧版与新版、故障回退均通过；[旧](verification/native-v1/game/before/receipt.json) / [新](verification/native-v1/game/after/receipt.json)。实际自然小组（3–4只），同日夜各180帧，rAF p95 16.7–16.8ms，CPU具体见[旧](verification/native-v1/game/dense/before/receipt.json)/[新](verification/native-v1/game/dense/after/receipt.json)，非GPU独立耗时、满屏或真实手机证明。
- 实际原背向蓄力仍锁定背侧，站伤8，真实触控去正面0；未改变角色朝向或攻击AI。
