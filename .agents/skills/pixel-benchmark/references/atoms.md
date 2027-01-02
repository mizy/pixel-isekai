# 原子部件画面基准

角色跨体型与参考包使用 `pnpm benchmark characters <新批次名> quick`。仅验参考和候选时用 refs，输出在 `.verify/atoms/<批次名>/characters/`，见[脚本方案](../../../../docs/project/dot-character-benchmark.md#8-自动执行与复测)。

## 五向与跨体型诊断

独立部件的[生成与返修](../../pixel-character-factory/references/reference-parts.md)归角色工厂。整人图只用于人工对照和量尺。禁止用原画像素制作候选或用本轮结果反推目标。先固定参考版本、方向、体型、骨架、显示尺度和允许变化的部位。

```sh
pnpm benchmark characters fitting-01 refs
D=.verify/atoms/fitting-01/characters
node -e 'const r=require("./"+process.argv[1]+"/cross.json"); console.log(r.stats); console.table(r.failures.map(({host,dir,look,issues})=>({host,dir,look,issues:issues.join(", ")})))' "$D"
node --test .agents/skills/pixel-benchmark/scripts/character-{standards,cross}.test.mjs
```

- 核对 `tasks.json` 的确认范围和 `briefs.json` 的同槽输入。人脸与素体分别按[输入口径](../../../../art-source/characters/references/anatomy/README.md)传 `--face=目录` 或 `--body=目录`，使用候选自己的标注。米拉同版型替件用 `--layer=body=候选.png`，这里 body 是衣身。查看 replacement.png、difference.png、layer.json。通用 refs 不会自动选中未登记的候选。
- `calibration.json` 看裸头、身高和骨点。看 `hero-fit.json` 的 fitting，按 dir 和 look 定位颈部连续性、袖山顶点、肩宽及左右高度。M0 两套共用头、发和骨点，脸宽与发量分开查。以同尺度原画评估造型，逐像素重拼只证明装配可复现。
- `cross.json` 按 host、dir、look、mode 查 rows。direct 是原尺寸对照，adapted 是按宿主重绑，bindings 保存各件系数。headwear 保留宿主原脸单测换发和戴帽。检查 failures 和 cross-modern、cross-guild、cross-nativeHeads 三张图。分母按注册体型数 × 五向 × 实测搭配数计算。适配通过不代表原尺寸通用。
- 量化目标、眼部颜色、衣装和骨架要与受测对象匹配。新增款式先独立标注并确认尺度，不能把主角瞳距、蓝眼识别、遮耳范围套给全库。REFERENCE_ONLY、PENDING 及缺少标注均保留待审范围。

| 报告或审片异常 | 定位与复测 |
|---|---|
| face.size、face.landmarks | 卸发帽看颅顶、下巴、颊宽与瞳距。核对局部脸宽和宿主投影，换装时身份层不变 |
| hair.scalp、hair.volume、hair.eye、hair.ear | 分别检查发顶覆盖、轮廓、眼睛和耳根。换宿主保留原脸，摘帽再看 |
| neck、肩点 seam 或 shoulder、shoulder.asymmetry | 对照未穿戴时的肩点。查领口遮挡、袖山高度、袖窿重叠和素材预带倾角。用抬高单侧袖山和移开袖子做反例 |
| 背面露掌、near.wrist、far.wrist | 从独立前臂、袖、手和手套查正背图，核对左右腕点。M0 专项用背面最大不透明行宽小于正面 85% 筛查误用，侧缘和拇指方向仍要目检。把手套移离袖口应失败 |
| waist、coat.lining | 核对腰点。右侧面逐行检查衣缘之间的透明区。移开内衬应失败，裤腿和外摆不能随内衬移动 |
| shoe、ground、clip | 看脚踝、鞋口、支撑线和画布边界。抬高一只靴子验证检出，正式包另测运动支撑相 |

单变量返修后另开批次，同条件复跑，记录失败样本与前后图。静态通过后，正式包再用 characters quick、batch 或 full 和下方画面专项。两种口径分开报告。

## 标准素体动态复测

运行 `node .agents/skills/pixel-benchmark/scripts/standard-motion.mjs`。按[候选流程](../../pixel-character-factory/references/gait.md#m0-与-f0-动态候选)从源件重新烘焙并调用工厂播放器。报告按 id、dir、action 查 heights 和 flights。每个关键帧和半帧按 alpha ≥ 128 量测，脚底下穿超过 1 px、触边、最大连通区外超过 10 px 或轮廓检查失败均报错。该门槛用于当前候选的 166 × 225 采样，不推广到其他尺寸。背跑在 0、半周期分别卸下左右手，hands 记录 RGBA 绝对差之和超过 45 的像素数。后摆手至少 12 px，前摆手至多 6 px。F0 素体手层含前臂，前摆可见量上限为后摆的 40%。米拉左右侧面在待机、走路和跑步时隔离头、颈和衣身，逐帧检查 contacts。下颌与颈部、颈部与衣领各需至少 2 个重叠像素，不计发帽。动作检查与正式游戏画面分别报告。

## 正式游戏画面

在仓库根目录运行 `pnpm benchmark atoms <批次名>`，省略名称写入 latest。先通过角色工厂打包正式资源。比较两版请用不同批次名。只读取本地资源，不启动试玩，不更新竞技场矩阵。

```mermaid
flowchart LR
  A[正式部件和角色搭配] --> B[游戏拼装与绘制]
  B --> C[口型与眼睑]
  B --> D[同帧隐藏目标图层]
  B --> E[八向跑步逐帧轮廓]
  B --> G[逐层像素与挂点]
  G --> H[体型与八向参考]
  G --> I[肩肘连接与遮挡]
  C & D & E & H & I --> F[报告和审片图]
```

| 项目 | 样本和失败条件 |
| --- | --- |
| ATM-001 | 同时钟的发音与静止画面至少 4 像素改变，标点与收声一致，思考与惊讶有超过 100 个不同像素。 |
| ATM-002 | 按正式眨眼参数取闭合帧。眼区深色像素数应大于眼半宽的 60%，重心偏移小于眼半高的 45%，下缘墨迹少于 16%。用于发现空眼和眼线下坠。 |
| ATM-003 | 检查五向裁切和挂点。每件在男女标准素体、八向跑步 25% 时分别隐藏目标层，192 像素画布每向至少改变 12 像素。与空搭配的差异另存，背视图允许同色。 |
| ATM-004 | 正式搭配八向跑步，采样素体跑步序列各相位及四分之一、四分之三处。透明度至少 128 的像素按八邻域计算，空图、触边或最大连通块外面积超过 4% 报错。 |
| CAST-001 | 成年角色按正式配方正面静止帧评分。固定 14 倍采样，仅绘制 head 层，按透明度 ≥ 128 的颅顶至下巴像素高度量头高，颅顶至足底锚点量身高。身高除以头高必须在闭区间 [3, 4] 内，露娜为 [3.5, 4]。用未舍入值判定，合规计 100 分，越界或缺头计 0 分并直接判 FAIL。儿童和四足不参加成人评分。空素体、头发和帽子不参与该项计分。 |
| ATM-005 | 素体头顶到足底除以头部高度，正面相对体型目标允许 ±0.08。八向身高和头高极差 3%，足底偏移 2 px。另查肩腰高度、颈偏心、左右肢体与镜像差异。发帽另报视觉读数。 |
| ATM-006 | 逐侧检查肩肘投影与前臂质心、屈臂朝向、袖口吞没和背向手臂前后关系，疑点需审片。 |
| ATM-007 | 挂点掉出有效像素区、肘部脱节、缺肢、远臂盖住躯干或近臂被大面积反遮挡均报错。 |
| ATM-008 | 经确认的八向站姿与当前轮廓交并比至少 97%，关节偏差不超过 2 px，关键部件宽高变化容差分别为 8% 和 5%，至少允许 1 px。 |
| ATM-009 | 在原纹理逐个裁切区统计实心像素、孤点、针孔、半透明边缘、黑白杂边、贴边与局部对比。无效或空裁片失败，装饰性孤点等只作诊断。 |

## 判读与复验

- 体型目标读取角色工厂 `proportions.mjs`。男性 2.8、女性 2.5、壮硕 3、儿童 2.2。素体头层不含外加发帽，遇到缺失方向需复核原件。脚本不可根据本批结果自动修改标准。
- `report.md` 分开列出通过、需审片、失败、待定标。按角色聚合，同一角色的多个异常帧只计一次。ATM-006 的 offenders 同时存放 ATM-007 的证据，按 severity 区分。逐个方向保留站姿和每种异常组合的首帧。
- `diagnostics/` 每图从左到右显示成品、部件组、挂点、重叠层数、同相位素体轮廓差异。红点标出被判异常的骨点。重叠黄为两层、红为三层以上，重叠本身合法。差异红为增加、蓝为减少。按 192×192 画布、3 倍渲染，每层 alpha ≥128 才参与覆盖。对应 `.ids.png` 的 R + 256 × G 是该帧最上层编号，0 为背景，B 为覆盖层数。按同名 JSON 查图层名、裁片、挂点与可见面积。
- 背向跑步以左右前臂纵向缩放比低于 0.94 推断远离镜头一侧。只有实际重叠至少 3 像素、且该手占躯干相交区超过 40% 才判反遮挡。压住袖口超过相交区一半或双手深度难分时进入审片。该推断依赖当前跑步模板，不能代替真实三维深度。
- 巴洛回归可查看 `balo-down-0.png`、`balo-se-0.png`、`balo-up-0.png`。分别检查上臂投影、后摆屈肘、远侧前臂与袖口。修好后不应要求这些错误继续出现。正反例由 `pnpm skill:check benchmark` 验证，包含轮廓不变只交换前后层的用例。
- `candidates.json` 中候选须对照确认过的原画及八向诊断图。认可后将对应角色的记录放入 `scripts/atom-references.json` 的 approved 对象并标记 status 为 approved。未确认的样本保持 PENDING，不计为通过。不得用待测结果自动回填参考。

`.verify/atoms/<批次名>/report.json` 记录版本、输入状态、角色 ID、图页行号和测量值。失败退出码为 1。expressions.png 从左到右为静止、说话、思考、眨眼、惊讶。parts-*.png 展示单件八向，cast.png 展示完整搭配。轮廓异常另存 failure-格号-方向索引-相位.png。以当次报告为准。

这些是项目的故障筛查阈值。审片仍须确认发际线、眼角残影、情绪辨识度、材质、衣摆穿插和身体比例。连在一起的穿模、合法的悬空装饰和极小配件需要人工复核。新体型和脸型先检查骨点与表情标注，不用调整门槛来消除失败。

## V2 单件质量成绩单（分阶段建设）

同一个 `pnpm benchmark atoms <批次名>` 额外输出 `quality.json` 与 `quality.md`。六维权重、局部量化、覆盖、控制归因和未验证项详见[实施计划](../../../../docs/project/dot-atom-benchmark-v2.md)。暂无全项与批准参考的部件只提供暂测分、覆盖率和 PENDING；旧硬错误仍使运行失败。新分数不得用于绕开现有门禁。

V2 两份额外证据 `semantic-visibility.json`（实际 face/发帽层逐像素、仅前向已标定五官）与 `structural-registration.json`（同相位标准控制的挂点、上衣接缝、镜像实际目标层）。每个待测标准必须独立批准且列出全部必测 sample；当前通用发帽遮挡与关节距离只为诊断，刻意设计和公共错误需归因。罗莎正面已知问题另用真实缩小下移反例。

`pnpm benchmark atoms <name> [quick|batch|full]`：quick 使用原生待机/跑步/攻击代表相位及相邻类别的互相覆盖；batch 额外走路、施法、跳跃和全部相邻对的八方向；full 按支持动作的原生帧展开。动态采集真实游戏层坐标，使用最新已提交 MZ Animate `inspectMotion` 检查控制相对轨迹；API 未安装只标 PENDING，不造平行动画。详细指标以 `quality-details/*.json.gz` 保存全部可复算样本，`quality.json` 小型汇总；`motion-quality.json`、`compatibility-quality.json` 记录诊断而非全审批。

V2 候选合同从固定标准宿主、源骨映射和 profile 构造必测 sample（不从测试结果反向推导），记录每项缺失、候选整体分/候选等级、已测覆盖与 PENDING；只有标准经过批准才显示正式成绩，候选分不是入库资格。material-quality.json 包含候选语义界面覆盖、实际1×可见贡献。

快速单件/批次用 `pnpm benchmark atoms <name> quick --asset=hair/dot-rosa-hair,face/dot-rosa-face`，也可多次指定 --asset；针对性模式仅测目标原子与其关联组合，不声称全库或正式cast通过。--gate 要求所有目标正式PASS，否则非零退出。

标准参考文件 `quality-reference.json/png` 由真实标准体型原生采样记录；`atom-reference-approvals.json` 仅在独立确认后登记精确指纹、体型/槽位/profile范围和审核证据。候选分不能替代正式审批。 --cache 仅用于指定目标的同输入复用，保留原测时间/版本，另记缓存耗时；严格gate不会因缓存而变为PASS。正式通过同时要求每完整维度≥80。

## 穿戴动作与遮挡

用 `pnpm benchmark character-motion` 复测 T0、S0、C0。失败退出码非零。查看 `.verify/trio/v2/motion.json` 中的 failures、registration 及 rows[].visibility。i 从 0 开始，偶数对应关键帧，奇数对应半帧，播放相位为 i / heights.length。visibility 保存各区域最差一次 bad / total 像素计数。先查出错的方向和帧，再按下表定位。

| 检查 | 触发条件 | 返修位置 |
|---|---|---|
| head-ratio、landmark-drift | 裸头比例偏离目标超过 0.1，或正面颅顶、下巴、腰带、下摆、靴口、脚底任一偏差超过 2 个标定像素 | 先核对光头稿和 V2 标线，再查素体和穿戴偏移。头高排除发饰 |
| iris-obscured | 发层 alpha ≥ 128 进入任一标定虹膜内区 | 卸发确认眼位，再调该方向 hairFit。斜面检查双眼，正侧面只检查可见眼 |
| scalp-exposed | 应遮盖的头顶或后脑像素上发层 alpha < 128 | 按方向调整宽高和偏移。改完重查眼位，避免扩大头发后遮眼 |
| preview-top | 同镜头半分辨率检测到角色进入顶部 8 个原始预览像素 | 调整镜头留白并复看视频。此项只针对三人预览 |
| hands、contacts | 背跑峰值手部可见量异常或侧面头颈接触缺失 | 分别卸手、卸发帽，查前后层序、关节和衣领 |

眼睛和头皮从烘焙图集取样，在头部坐标内比较头发相对变换。只检查头层 alpha ≥ 192 的区域。头皮抽查顶部 4%、侧面及后斜面后侧 20% 的上部、背面上方 58%。这些区域适用于当前三套有发角色。换脸、露额发型或新增体型时，应重新标注 standard-visibility.mjs 中的眼位和预期遮盖区，缺少标定不能计为通过。原画改版同步核准 v2/landmarks.json。运行 `node --test .agents/skills/pixel-benchmark/scripts/standard-motion.test.mjs` 验证历史反例。仍需人工检查嘴角、鼻尖、手型、衣料穿插和动作自然度。
### 可选场景微动（V2 独立证据）

- 原始静态与动态候选分别保存；根、基座、接触影必须有明确固定区域。预乘透明源纹理局部形变，不把整件刚体移动算作植被柔性；独立动画帧/派生层不加原创新原子计数。
- 对同一原生时间轴实际渲染 1× 和 4×，记录冠部/下叶质心运动、根部像素、边界、质量面积、真实末首和相邻时间差，拒冻结、刚体移位和错误序列；加独立双密度 area-alpha 观测，检测肉眼可见的薄叶遗漏，不要求原画参考库。
- 重放实际已有 Scene Kit 的同一地表、图层和影开关；静态必须恢复原生逐像素，动态不得污染其他不透明对象、声明区域之外或固定根。固定投影和物理动态影是不同能力，不得混报。明确旧素材的已知原始差异、测量具体相位及适用场景。
- 当前案例 `art-source/chapter-one/A-wild-ecology-motion-v2`（双植物、双密度、四真实布局）。工作台只显示独立测量，不改变静态结构与角色正式审批分；证据绑定项目、源纹理、原生图集及静态布局，不接受重复帧、缺少样本或错源。
