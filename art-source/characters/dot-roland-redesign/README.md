# 罗兰 · 城镇卫兵原画与独立七槽重做（2/19）

**原身份 M0 完整候选原生验收通过；独立分支交付，未更改正式 cast 或游戏系统。** 依照用户21:03安排罗兰在格伦之后；沿原 `art-source/characters/roland/turnaround.png` ，保留原卫兵银色金边开面头盔、钢蓝眼睛、深棕短发、红围巾、胸铠/腰裙甲/手甲和银护胫，恢复真实本人脸。罗兰的实际可穿戴头盔保持独立帽槽；格伦的护目镜则按用户修改合在发型。

## 原画 / 透明部件 / 比例

- 初次无盔原画太长，保留失败；第二版同位五向完整无盔源（真实可见拆件61层，100%原图覆盖、0RGB差），独立原画编辑同位带盔版本。实际短身原画重绘仅身体，头部保持相同身份和位置，身长修正到实际足底789；同位带盔/无臂衣身/裸颅去腕/去下甲裤等实际AI原始补绘分别保留。原长身隐藏颅形及比例未过，保留失败图。
- 真实遮挡分区覆盖较低的原因之一是现有浅背景保守 matte 漏识别亮银中性材质；头盔上方看似不符比例的红色诊断位置实际是帽子内部透亮像素丢失。以实际原图、标签及原颜色连续区域恢复**31220真实金属源像素**，防止钢盔、甲片、靴出现透明洞；一般原图前景缺件一并真实补回，合计恢复37043源像素。实际662226原可见像素重新拼装0RGB差、0额外像素、IoU1.0；灰色金属恢复和真实近白像素诊断另保存，不冒称纯白全是金属。
- 修正标签中的眼眉、甲片反光色、低位盔颊与腿上误标签，并按无盔源分件只恢复真实隐藏发与脸；头盔沿的窄皮肤投影转为随盔层，脱帽用真实无盔脸/发完成源，不在发图烘入眼/盔边。其余五向共70个完成层，其中侧向全隐藏4远肢为同源对称派生。保持独立七槽与现有骨架，未实现专属运行时。
- 目标 M0 3.5±0.08；源裸颅五向真实头身 **3.53886 / 3.50256 / 3.55789 / 3.57068 / 3.5**。实际独立藏颅形按同源真实裸头轮廓等比拟合到现有标准头高，遮挡区97.89–100%真实支持，保留脸形个体宽差（最差与现有标准宽约18.4%），**只约束隐藏颅形，不拉伸原有可见脸/盔/身体**。始终保留原画RGB，严格头身门槛不降低。

## 真实角色工厂验收

- 原生原装候选内存模拟新整体originalCast语义（正式角色hash不变），实际站姿五向 3.505–3.576 头身、全五向比例过关，头轮廓IoU100%、整体99.45–99.86%、0裁切。
- 第一轮候选120八向真实待机/走/跑/攻击/施法采样19个分离帧；原角色同相位120为0。实际小断片来自斜前错误靴缘和手甲标签、孤立的纯隐藏衣身补片，还发现背朝向施法两肩断裂。恢复正确真实源所有权、仅删除纯隐藏错误断片、调原生背肩旋转枢轴且保持原静态位置，真实19→9→0。最终120候选+120旧原装+120局部控制，0缺槽/非有限/裁切/≥20px分离，正式cast保持；另8×32实采步行GIF。
- 实际24套8向头盔穿戴、卸下、卸盔卸发组合，非头层完全一样；人工审阅盾牌状盔边无丢失、原蓝眼短棕发仍在，眉/脸隐层细节保持原装角色限定。头像真实讲话差161像素、停顿0、双眼闭合通过。
- 新专有局部编译工具只对已存在候选名调用官方 importer/编码，其他catalog对象全等，最终完整官方重编候选 JSON及7纹理SHA一致，不是自造运行时。
- 全指标 V2 Full 男/女/壮三体型七件100%覆盖、0硬失败：脸94.58、发97.49、帽96.03、衣80.33、裙92.17、袜裤87.50、鞋91.80。衣、裙、袜、鞋的G/A/M部分通用门槛未满足，现阶段原装 M0 身份候选验证通过，不承诺跨体型全部独立换装或用户已正式批准。使用现有候选身份配方，而非临时套旧外观。

[原画分区复原](preview/original-zone-reassembled.png) · [独立完成部件](preview/completed-parts.png) · [旧真实动作](preview/old-native-eight.png) · [新真实八向动作](preview/native-eight.png) · [原生五向站姿](preview/native-standing.png) · [真实八向连续步行](preview/native-walk.gif) · [卸盔/发近景](preview/native-head-variants.png) · [单件质量报告](preview/quality.md) · [原生全量重编证明](preview/official-pack-equivalence.json)。

复现自仓库根：先 `pnpm character:split dot-roland-nohelmet --source=art-source/characters/dot-roland-redesign/standing/completion-hair.png --mask=art-source/characters/dot-roland-redesign/standing/no-helmet-semantic.png --auto`，再对本角色 semantic-refine.py、`pnpm character:split dot-roland-redesign --auto`、tools/workbench/dot-character-batch 下 complete.py / preview-board.py / calibrate.mjs / pack.mjs（D=角色文件夹）；现有 pack-parts 与 appearance，native-standing / native-motion / native-head-variants 和 portrait-check。原始正式角色保持不变。
