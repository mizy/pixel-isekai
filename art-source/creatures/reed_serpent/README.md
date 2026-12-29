# 243 芦苇水蛇 · 正式原生异形骨架 v2
已按公开工厂完成正式登记与原地图真实验证，当前最新验收见文末。以下为保留的原始源稿及旧游戏候选记录（旧运行时基线4b8f050）。
- 原青铜海绿鳞、黄金苇冠、浅腹线与茶金眼；三向原创透明atlas，独立头、蛇颈、躯干、卷曲、根尾、冠、舌、腹片和小鳞。右向初稿背景残留半透明灰雾，保留right-atlas-initial.png，第二稿独立透明干净原画才用于切片。背面无眼无口，不绘正脸或舌。4× atlas 312×275 28纹理（27源件+原静态影）、三向各10节点，统一左镜像。
- [初稿静态组装](verification/bind-guide-initial.png) 有尾端/躯干连接薄，已返工根尾与盘体重叠、颈/身搭接、舌缩回；[最终四向参考](verification/bind-guide.png) 为放大静态组合**不是原生动态渲染**。[4×静态透明纹理叠接证据](verification/static-overlap.json) 中尾/盘、盘/身、身/颈、颈/头三向每组至少56 solid像素重叠；这是bind时的source视觉检查，真正动态连贯性仍由原工厂审片。
- [844旧真实咬击](verification/baseline/844-reed_serpent-stand-windup.webp)、[568旧真实touch躲避](verification/baseline/568-reed_serpent-dodge-rest.webp)、[旧原游戏数据](verification/baseline/receipt.json)。原出生(198,94)，合法受控初点；844昼、568夜原生站吃8、真侧避0、提前无伤，原地脚位保持，844真实输入击败。
- idle小幅吐信/苇冠动、walk蛇身各节相位传递；windup 0.50秒收颈成弓；attack 17帧40fps帧12真原结算，局部头颈伸咬，尾锚明确无任何动作关键，游戏原锁向长36半宽6不改，未伪造新IK或重复位移；hurt缩颈、death松盘、miss_recover落空后收颈仅动作数据待事件。
- prepare_parts.py仅本物种素材裁切打包和作者数据。正式工厂同步后用dot-243原配方原生审片/回放（尤其斜向锁定时牙尖与实际发力、尾锚、各极端纹理搭接）、原地实战与失败回退、性能；不能以本静态证据声称所有关键帧/真判定已验。

## 正式 v2 实际接入（2026-12-29）
原生官方 factory 登记，7 作者片段、1221 检查，原生回放真实 tick 49 / 160 / 271 各 8 伤。基础5态已接入，death/特色片段仅审片待事件，未改原生伤害/状态/行为/锁点。
- [官方工厂回执](verification/native-v2/factory/receipt.json) · [真实动作关键帧](verification/native-v2/poses/844-attack-12.webp)
- 844白昼、568白昼和568夜间，真实原地图合法接近、站吃 8、触摸走位避0，原位与提前无伤判定一致；844真实输入击败。[旧图回执](verification/native-v2/game/before/receipt.json) / [新骨架回执](verification/native-v2/game/after/receipt.json)。
- 三种逐一故意损坏正式贴图，仍回退原版，其他登记种有效，每组有完整真实回执。本批总体原生旧18、新18、故障回退各18场。
- 同真实地图各天然怪组日夜各180 rAF 间隔；自然场景中 2–3 怪，p95 维持 16.7–16.8ms。主回调实际CPU包含模拟/提交，而非GPU纯耗时或群怪承诺；[旧档数据](verification/native-v2/game/dense/before/receipt.json) / [新档数据](verification/native-v2/game/dense/after/receipt.json)。
- 真实夜景 v1 轮廓偏暗，保留 source/parts-v1.png，独立源纹理 packed gamma 0.67 提升中间调，逐像素 alpha 完全一致，不增辉光或改变原光照；[实际夜景v1](verification/native-v2/game/night-texture-v1.webp) / [实际夜景v2](verification/native-v2/game/night-texture-v2.webp)。
