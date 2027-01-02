# 维珀 · 矿石鉴定师：五向原画、分区、遮挡补全候选 V2

**状态：未正式验收。** 用户 2027-01-02 19:55 反馈旧同槽设计侧头轮廓异常，19:56 明确要求最新原画+分区模板标记+补全逻辑；旧版原子及候选分保留在 rejected-v1，废弃旧方案。按当前 F0 参考及同角色原画重做，正式角色 cast 未变。F0 标准 3.5 头身；原画通过补全头层实测为 3.30–3.42 头身，不冒称已精确达到3.5。其余四向参考待人工复核。

## 实际工作流

1. 五向完整新原画（正、右前、右、右后、背），统一足底和画幅。短脸、弧形额颅，侧面鼻尖浅；保留赤铜短发与矿石鉴定师身份。
2. 生成与原画同像素画幅的语义模板 `standing/semantic-ai.png`。检查发现两个小月形发夹误标为脸，重分配为 hair 后运行现有 `pnpm character:split dot-mineral-appraiser --auto`，得到60个可见件、覆盖99.999717%、0重叠0RGB错。头发边界另重分配283个真实暗色原画像素给发层，原图未改。
3. 三张独立原画配准的补全源：脱发去裙（全身仍穿着袜裤）、去臂衣裙、去臂袜裤。只在实际遮挡区写入补全；正侧完全隐藏的四个远肢件来自同向近肢对称复用，不算原创可见。
4. 按独立图块和隐藏掩码从磁盘重新叠放。707545 个原画可见核心RGB全部保留，0额外像素，五向静态IoU 100%。所有65个分层件保留坐标、独立PNG及补全掩码（其中4件侧向隐藏远肢衍生），不计为65个独立可换装款。
5. 真实 shared F0 骨架采样静止挂点，统一源比例、每向固定足底和颈点位置，将六个共享槽位（脸/发/衣身袖手/裙/袜裤/靴）按 native 原生协议打包。I/O 与来源哈希独立。袖口从原手腕纹理补短搭接，腿部上下段接缝重叠；裙腰与衣摆从同材质原像素增加窄隐搭接以改善跨搭配。

## 真实原生验收

- 站姿共同相机输出的原生轮廓 IoU 99.78%–99.87%，每向头部轮廓 IoU 100%；无画布边界裁切，保留初始未加腰搭接报告。该 IoU 不是原画每像素RGB还原。
- 120个真实八向动态相位（待机/走/跑/攻击/施法），120对照，完整同套0空/溢出/非有限/新槽来源缺失；320×640预览≥20px脱离连通域0。原生步行GIF为8×32真实采样，非预制整人动画。头像7帧实际语音相位变化222px、停顿0、双眼眨眼通过。
- Vera 第二宿主仅换上身三槽：腰部原本4个断开大组件帧，窄搭接后2个较小脱离帧（206px），仍待修。仅换下身三槽：2个脱离帧在 se/sw cast .85；同宿主原搭配对照也分别脱离7906像素，不能归因于本次新袜裤，不应修改其他身份的历史动画来掩盖。
- Standard Benchmark Full（male/female），六件均100%覆盖、0硬失败，候选分：脸96.94、发92.07、鞋92.49、裙97.31通过候选分门槛；上衣88.48、袜裤89.73低于A维度门槛，仍需返修。完整F0同套效果不等于跨所有体型及独立替换均合格。**不要正式登记角色或批准这两个槽供通用混搭**；保留为分支试装候选。

[原画 + 分区 + 静态重拼](preview/original-zone-reassembled.png) · [原生五向对照](preview/native-standing.png) · [可见原子](preview/visible-atlas.png) · [补全后六槽分件](preview/completed-parts.png) · [原生八向动作](preview/native-eight.png) · [实采原生步行](preview/native-walk.gif) · [自动质量报告](quality.json)。

复现：`python semantic-refine.py`，仓库根 `pnpm character:split dot-mineral-appraiser --auto`，接着 `python complete.py`、`python preview-board.py`，`node calibrate.mjs`、`node pack.mjs`（各脚本从仓库根指定完整路径），`node .agents/skills/pixel-character-factory/scripts/pack-parts.mjs`，`node .agents/skills/pixel-character-factory/scripts/appearance.mjs`，`node native-standing.mjs`、`node native-check.mjs`、`node portrait-check.mjs`。不动正式 cast。

## 通用换装派生 V3：把角色专属拟合和装备复用分开

完整角色原画校准本来包含自己的脖颈、露肤前臂和特定裙靴挂点；把这些当成通用服装会覆盖宿主肤色或在不同体型处形成空隙。因此不牺牲原画还原，也不降低 Benchmark 分数门槛：用同一套完整补全原子制作两款**挂点派生**，不增加原创美术数量。

- `coat/dot-mineral-appraiser-coat-wardrobe`：只引用原衣身和五向袖子，裸胸颈与手臂使用宿主骨架自身肤色；以原衣身中轴的真实下缘而非较低包袋的外框作为衣腰登记，通用衣身增加腰接缝余量；正背肩处用同原袖纹理扩展挂点覆盖。
- `socks/dot-mineral-appraiser-socks-wardrobe`：同一补全袜裤纹理使用库中既有 navy 的标准腿、膝、踝接口，独立上下腿接缝。
- 首次仅换通用挂框时，旧 Full Benchmark 虽达95.92/93，实际4体型测试仍抓到标准男/女3个正式宿主42个>1个百分点新增分离帧，极端46.83%。不能因此批准。原生特定动作对照发现包袋误使衣身腰端偏高、正面男性施法肩端脱开；采用真实中轴衣摆和袖连接返工。保留首轮、腰部返工中间失败、最终近景与原生全证据。
- 最终 Full male/female：新上衣 **98.45（A=93.81）**、袜裤 **93.00（A=85.24）**，均100%覆盖、无硬错、候选可用。实际 Vera、Aila、Bain 三宿主每套120相位，基线/单换上衣/单换袜裤/同时换两件共1440帧（1080个替换帧、360基线），无空、非有限或头层变更；新增分离 >1百分点从42帧降至0，最差0.86个百分点。男女是几何适配范围，不宣称女性造型适合每个男性角色。
- 壮硕 Geln 另480帧诊断：当前 fitted/native 切换会改变原头层路径且单袜裤有新增严重分离，保持 PENDING，不把这组算作合格。主会话正在维护共用体型与头部标定，不能借本次改角色公共引擎掩盖。
- 真实角色工厂两档窗口，Vera、Bain 实际搜索部件并点击试装，四动作×八向共128组合，无页面错误；六槽原始角色配方在 Ruins Scholar 宿主上完整选中并明确卸旧帽，实际侧面可见。原正式角色 cast 与 V2 原画源、六槽原始绑定完全未变，原生五向站姿 IoU 重跑仍为99.78–99.87%，头部100%。

[通用换装严格门禁](preview/wardrobe-fit/gate.json) · [完整原生记录](preview/wardrobe-fit/native-mix.json) · [首轮真实失败](preview/wardrobe-fit/initial-native-mix.json) · [最终画面](preview/wardrobe-fit/native-mix.png) · [工厂证据](preview/wardrobe-fit/studio-report.json)。原画精确配方的旧上衣和袜裤仍为用于原角色整套的专属试装件，未给通用资格；真正通用混搭选择 `-wardrobe` 变体。

复现：仓库根运行 `node art-source/characters/dot-mineral-appraiser/pack-wardrobe-fit.mjs` → character factory 的 `pack-parts.mjs` → `pnpm benchmark atoms dot-mineral-appraiser-wardrobe-fit-v3 full --bodies=male,female --asset=coat/dot-mineral-appraiser-coat-wardrobe,socks/dot-mineral-appraiser-socks-wardrobe` → `wardrobe-motion.mjs`、`wardrobe-studio.mjs`、`wardrobe-fit-gate.mjs`。新批名另存，保留旧结果。
