# 242 荆棘藤兽 · 正式原生异形骨架 v2
已按公开工厂完成正式登记与原地图真实验证，当前最新验收见文末。以下为保留的原始源稿及旧游戏候选记录（旧运行时基线4b8f050）。
- 原栗色树皮、翠叶、绛红刺芽、根脚。三向原创分件共27高清PNG，4× atlas 364×275、33素材（含5较短远侧件与固定原影）、三向各16节点，左右藤各中段/上段/枝梢。后向原生成错误出现眼睛，完整保留该失败原稿**不使用其带眼头**，新增up-head-corrected原创独立无眼、无口的真后脑，用它生成背面。左统一镜像。
- [张臂首稿静态组合](verification/bind-guide-initial.png) 与 [放松下垂藤、改善根脚后](verification/bind-guide.png)。静态源素材组合放大参考，不是原生动画测试。
- [原844真受击](verification/baseline/844-thorn_vine-stand-windup.webp)、[568真离开锁点](verification/baseline/568-thorn_vine-dodge-rest.webp)、[原战斗数据](verification/baseline/receipt.json)。原出生(306,178)，受控合法初点；两档昼/夜原生站吃8、真触控侧避0、提前无伤、844击败、原地脚位不变。截图原Chrome无损WebP。
- idle叶与花芽摆动、walk两根交替抬；windup 0.70秒三节藤抬高；attack 17帧/40fps 源动作第12帧原命中远端锁点半径13、局部枝梢从上劈落。**实际远端破土只能由游戏原画师/战斗事件触发**，不新增贴图飞弹、假远程枝条、锁点或额外地面圈；hurt叶枝向内、death伏地、vine_recoil 回弹是仅制片待事件。
- prepare_parts.py真实原画切片/本角色关节和关键帧数据，source/part-provenance.json校验源/枢轴，工厂正式同步后配方dot-242原生审片/真实回放/实战，另核原锁点离开、隔墙及中断，失败不改AI或伤害。

## 正式 v2 实际接入（2026-12-29）
原生官方 factory 登记，7 作者片段、1221 检查，原生回放真实 tick 61 / 199 各 8 伤。基础5态已接入，death/特色片段仅审片待事件，未改原生伤害/状态/行为/锁点。
- [官方工厂回执](verification/native-v2/factory/receipt.json) · [真实动作关键帧](verification/native-v2/poses/844-attack-12.webp)
- 844白昼、568白昼和568夜间，真实原地图合法接近、站吃 8、触摸走位避0，原位与提前无伤判定一致；844真实输入击败。[旧图回执](verification/native-v2/game/before/receipt.json) / [新骨架回执](verification/native-v2/game/after/receipt.json)。
- 三种逐一故意损坏正式贴图，仍回退原版，其他登记种有效，每组有完整真实回执。本批总体原生旧18、新18、故障回退各18场。
- 同真实地图各天然怪组日夜各180 rAF 间隔；自然场景中 2–3 怪，p95 维持 16.7–16.8ms。主回调实际CPU包含模拟/提交，而非GPU纯耗时或群怪承诺；[旧档数据](verification/native-v2/game/dense/before/receipt.json) / [新档数据](verification/native-v2/game/dense/after/receipt.json)。
- 真实夜景 v1 轮廓偏暗，保留 source/parts-v1.png，独立源纹理 packed gamma 0.64 提升中间调，逐像素 alpha 完全一致，不增辉光或改变原光照；[实际夜景v1](verification/native-v2/game/night-texture-v1.webp) / [实际夜景v2](verification/native-v2/game/night-texture-v2.webp)。
