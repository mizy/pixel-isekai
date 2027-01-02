# 格伦 · 铁匠原画与七槽重做（1/19）

**状态：S0 原角色完整候选验收通过；未正式写入 cast 或合入 main。** 遵照用户 20:58 要求先重做格伦，21:03 罗兰排第二。旧独立资料与正式格伦不改，保留原角色身份。原画源参考 `art-source/characters/geln/standing/front.png` 与最新 S0 五向参考，恢复原设计栗棕短发、钢蓝眼睛、完整棕胡须、黄铜独立护目镜、皮手套、灰绿卷袖、棕色铁匠皮围裙和厚靴。不是班恩头型换色。

## 真实原画与比例

- 早期原稿头身超标（过长或过短），保留全部失败稿与第一次完整分区/补绘。最终实际原画 1774×887，保持原脸不缩放，重新绘制较短躯干和腿。五向分区和现有 character:split 在该源上得到64个原可见件、99.7601%覆盖、0重叠/RGB差；恢复实际官方前景掩码的1828个漏标边缘像素（真实原色，最邻近实际所有权填回），后颈4–6px实际薄皮肤区域独立归属，非重新画像素。
- 三张当前同位AI补绘：无头饰发型、裸头与裤、无手臂衣身、另独立无手臂无围裙裤。初版误将裤补全源手套烘入腿，在动作显现重复手套；明确保存失败，并用最后一张无臂裤真实源修正，不以断裂数量掩盖。五向均逐步所有权分离，侧向完全遮挡四远肢对称派生留证。
- 761,990个原画像素全部重拼原RGB不变、0额外/IoU1.0。现有S0标准 3.5±0.08；裸颅实际源五向 **3.49495 / 3.50505 / 3.50254 / 3.50505 / 3.50000**。角色有胡须且下颌轮廓不同于无胡须标准，针对真实隐藏上颅验收覆盖均99.53%以上（实际数据见 assembly-completed.json），整体标准轮廓交叠作为独立诊断不强制改掉原有胡须脸型。使用独立真实裸头AI描绘的天然颅形，仅隐藏部位按已存在标准高度等比补全，目标宽与S0标准相差≤5.6%；所有可见脸、身体和原图像素未缩放或改色。保留首次失败、发际线及下颅贴合返工证据。
- 七共享槽脸、发、护目镜、衣身与袖手、围裙、袜裤、靴。各向独立PNG及隐藏遮罩，使用现有角色工厂协议原生打包；不是将整人图当运行时贴图。所有图片和源均可复现；goggles 佩戴、脱下及无发时分别实采，未改变其它层。

## 真实原生验证

- 第一次临时换装模式触发主线用旧班恩脸框归一化，裸头比例3.076–3.085且站像偏移，记录真实失败。重做身份应为新的原装而非临时换脸，所以只在内存模拟完整候选 originalCast 语义，并保留完全未动的真实正式cast做对照，未修改公共运行时。真实站姿五向头比例再次精确与源一致，头部轮廓IoU 100%、全身轮廓 99.88–99.99%，0裁切。
- 120真实八向待机/走/跑/攻击/施法相位，另120原格伦真实完整对照和120局部控制。原格伦16明显脱离帧；新候选第一次1帧（同时真实发现重复手套）,修裤后还剩1个背向施法肩部脱离。按原衣身肩根在静态保持像素位置的情况下修正旋转支撑枢轴，最终16→0，0空帧/裁切/非有限/槽缺，原正式cast哈希不变。实际走姿8×32帧GIF，无预制套图。
- 真实24八方向带护目镜/不带护目镜/卸发卸帽的三种原生组合，所有非头层不变，源帽发分别开关，完整原装和不戴护目镜均逐向人工查看；独立裸头像部分头皮仍为角色特定补全而非通用无差异面部。实际头像讲话465px、停顿0、双眼闭合通过。
- 全指标候选 Full（male/female/sturdy）7槽100%覆盖、0硬失败，候选分 coat87.85、face84.39、hair93.64、hat85.42、shoes95.39、skirt99.22、socks87.50。头饰是护目镜而非通用全头帽；geometry ROI不能把这种保护眼睛的小部件判定为通用帽通过。跨体型全局 G/A 低项明确保留：face、hat、coat、socks 不授予通用资格（例如女体型另一发型眼遮及标准膝靴配合）。本次完成定义是原格伦身份的 S0 整套独立可拆原装候选、真实动作和比例通过；不冒称七槽全体型通用或正式批准。

[原画+分区+重拼](preview/original-zone-reassembled.png) · [完整独立层](preview/completed-parts.png) · [五向原生站姿](preview/native-standing.png) · [原八向动作](preview/old-native-eight.png) · [新八向动作](preview/native-eight.png) · [真实步行](preview/native-walk.gif) · [头饰/发型卸载原生近景](preview/native-head-variants.png) · [V2 单件质量](preview/quality.md)。

复现：从仓库根目录 `D=art-source/characters/dot-geln-redesign`，执行 `python $D/semantic-refine.py`、`pnpm character:split dot-geln-redesign --auto`、`python tools/workbench/dot-character-batch/complete.py $D`、`python tools/workbench/dot-character-batch/preview-board.py $D`、`node tools/workbench/dot-character-batch/calibrate.mjs $D`、`node tools/workbench/dot-character-batch/pack.mjs $D`、现有 pack-parts.mjs 与 appearance.mjs、native-standing.mjs、native-motion.mjs、native-head-variants.mjs 及 $D/portrait-check.mjs。所有正式登记身份/属性/玩法保持不变。

## 21:29 用户决定：护目镜属于发型，不占帽槽

保留全部真实原画、独立护目镜图层及分件资料；将护目镜与棕发原坐标精确复合成 **单一 hair 原子**。最终角色候选为六槽（face/hair/coat/skirt/socks/shoes）；独立帽槽资源移出活跃目录并留在 [独立原始配件归档](preview/goggles-before-merge)，并无另一个活跃头饰候选。无需专门摘下护目镜，只有换下完整发型时随发型移除。真实合并前后站姿全帧像素97.33%完全一致、RGB平均绝对误差0.053（仅独立层采样复合差异）；120原生动作118帧轮廓边界完全一致，另2帧仅采样边界差；0断裂、0空、0裁切、0非有限、0槽缺。前後实际站姿比例不变，实际头像说话465px/停顿0/眨眼通过。新 Full 六槽100%覆盖、0硬失败，头发候选92.85；其它角色专属部件的跨体型诊断仍不冒称正式通用资格。[合并对照](preview/goggles-merge-regression.json) · [新六槽实测分](preview/goggles-integrated-quality/quality.md)。

### 主线架构同步 d77dee0d

已全量重编官方图集。真实五向静止比例通过、120 动作相位 0 明显断裂、24 头饰/发型变体稳定、头像通过。新增 `preview/native-expressions.png` 和 JSON 记录八向原生表情测试：正/斜前/侧面说话及眨眼，三个后向均无脸部变化；全部变化位于真实头层。GIF 同步最新共享体型动作。
