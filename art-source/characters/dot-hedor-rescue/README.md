# 赫铎 · 矿道救援队长（S0 壮硕成年男）

五体型扩充 1/5，本角色为独立候选，不登记正式 cast。使用现有 S0 裸头标准 3.5±0.08，而非随意缩放整个人。

- 五向真实同角色原画、分区模板与现有 character:split；61 原可见件，补全后 65 层（侧向 4 个完全遮挡远肢镜像派生，不重复计原创）。771368 原可见 RGB 像素相同，0额外像素、五向静态 IoU 100%。
- 首次 AI 裸颅补全比例 3.660–3.890，未通过。改为仅在被原画头发遮住的区域约束隐藏颅形：既有 S0 对应向实际标准 alpha、真实补全皮肤色、原画可见脸和身体不缩放；模板区域实际被原头部覆盖 97% 以上。五向最终裸颅比例 3.500、3.505、3.500、3.495、3.498。保留初次失败记录与同源透明原子。
- 正式共用骨架实采五向站姿轮廓 IoU 99.569–99.886%，头层100%，五向比例全通过。动态非原画拼接 GIF：8方向×5动作×3相位120帧及120对照、额外256步行实采。实际肩/颈/膝踝失败经过 14→5→1→0，原纹理局部隐搭接，未修改公共骨架或任何正式角色数值。最终0空帧/边界裁切/非有限/槽缺/大于等于20px脱离。
- 头像真实说话差363像素、停顿0、闭眼通过。跨体型 Full Benchmark 候选分：脸99.87、发99.50、靴93.99、裙97.55、上衣86.50、袜裤87.15，覆盖100%、0硬失败；上衣及袜裤数值仍低于通用候选阈值，**只允许当前S0角色专用完整套装验证，不宣称跨体型通用件或正式批准**。
- 第一轮基于主线 2616ebbe；新主线合入后须重跑实际装配与比例门禁。

[原画、分区、复原](preview/original-zone-reassembled.png) · [分件](preview/completed-parts.png) · [原生五向](preview/native-standing.png) · [原生八向动作](preview/native-eight.png) · [真实步行](preview/native-walk.gif) · [质量报告](preview/quality.md)。各轮真实失败留存。

复现自仓库根执行，D=art-source/characters/dot-hedor-rescue：semantic-refine.py、pnpm character:split dot-hedor-rescue --auto、tools/workbench/dot-character-batch/complete.py / preview-board.py / calibrate.mjs / pack.mjs、现有 pack-parts.mjs 与 appearance.mjs、native-standing.mjs / native-motion.mjs、portrait-check.mjs。禁止将此角色当成已经正式登记的 NPC。

## 20:50 同步主线复验

已 rebase 至 6c288dca，保留主会话最新远/近发分层与露娜修改，重新编译全部角色原生资产。真实原生裸头比例 3.509–3.514（五向通过）、站姿 IoU 98.923–99.527%、头部 96.906–99.435%；变化来自主线共享头部尺寸与层排序。120候选+120对照动态再次0断裂/裁切/非有限/槽缺，头像实际说话差367px、停顿0、眨眼通过。20:48 用户要求先重做现有角色，暂停余下新角色，赫铎保留候选而不登记。
