# 241 菌帽行者 · 正式原生异形骨架 v1
已按公开工厂完成正式登记与原地图真实验证，当前最新验收见文末。以下为保留的原始源稿及旧游戏候选记录（旧运行时基线4b8f050）。
- 赭红厚帽、米白菌褶、青眼矮菌柄、黄绿原画孢囊。独立原创正/右/背三向透明母版、27独立高清PNG，4× atlas 400×496 共31画块（含3远侧小件与静态原影根）、3向各14骨；背无脸，左由原工厂镜像。只用真实纹理，不造粒子或持续毒区。
- [初稿静态组合](verification/bind-guide-initial.png) 与 [压短菌柄、降低帽沿之后](verification/bind-guide.png)：放大原画绑定参考，不是正式审片或实战。保留大红帽但整体更紧凑，避免玩家被帽盖。
- [原出生点844真受击](verification/baseline/844-spore_mushroom-stand-windup.webp)、[568横屏实际真躲避](verification/baseline/568-spore_mushroom-dodge-rest.webp)、[实际旧版数据](verification/baseline/receipt.json)。原出生(258,216)，合法受控初点；844昼/568夜站吃7、真实touch离开范围0、早期无提前扣血、真实角色输入击败，原地锁点/脚位不变；截图Chrome原像素转无损WebP。
- idle帽与菌褶细动，walk短足相位、帽沿滞后；windup 17帧 16/.65fps，压柄且原纹理孢囊从帽后露出；attack 17/40，原帧12结算半径32，帽上弹、14–16原孢囊收回；hurt局部塌帽与错相；death短柄折下和spore_deflate仅源动作，未事件接入。目前公开schema只有平移/角接口，不虚构形状scale或实际孢粉，靠真实原纹理遮挡表达露出/回收；如实战仍需要软体膨胀由Codex协调工厂通道。
- prepare_parts.py仅该角色原图切包/关键帧作者数据，不是工厂。原SHA和crop/pivot见source/part-provenance.json。正式工具公开后用配方dot-241原生工厂审片/回放/登记、同机位真实战斗与低细节、失败素材回退、性能、新旧读招，实际检查帽/玩家遮挡，不新增攻击或毒持续效果。

## 正式 v1 实际接入（2026-12-29）
原生官方 factory 登记，7 作者片段、1221 检查，原生回放真实 tick 58 / 202 各 7 伤。基础5态已接入，death/特色片段仅审片待事件，未改原生伤害/状态/行为/锁点。
- [官方工厂回执](verification/native-v1/factory/receipt.json) · [真实动作关键帧](verification/native-v1/poses/844-attack-12.webp)
- 844白昼、568白昼和568夜间，真实原地图合法接近、站吃 7、触摸走位避0，原位与提前无伤判定一致；844真实输入击败。[旧图回执](verification/native-v1/game/before/receipt.json) / [新骨架回执](verification/native-v1/game/after/receipt.json)。
- 三种逐一故意损坏正式贴图，仍回退原版，其他登记种有效，每组有完整真实回执。本批总体原生旧18、新18、故障回退各18场。
- 同真实地图各天然怪组日夜各180 rAF 间隔；自然场景中 2–3 怪，p95 维持 16.7–16.8ms。主回调实际CPU包含模拟/提交，而非GPU纯耗时或群怪承诺；[旧档数据](verification/native-v1/game/dense/before/receipt.json) / [新档数据](verification/native-v1/game/dense/after/receipt.json)。
