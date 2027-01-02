# 新增素体底模部件

从需求开始区分已有件试配、同骨架新款、新体型。流程图见 [角色工厂技能](../SKILL.md#新增素体底模部件)。在仓库根目录操作。

## 先确认替换范围

打开 [女性素体](http://127.0.0.1:5219/actor#actor-female-base)，从页顶「素体与底模」或左树「素体与换装」选取原型。在「素体底模」单独换腿型或手臂，用「查看原型」「查看替换」对照。准备一份目标记录，例如「T0，双腿轮廓加宽 4 px，保留原骨点、肤色、短裤与足底高度，用 M0 作第二宿主」。只改一项，逐向保留对照证据。

| 替换组 | 完整分层 | 对齐和复核 |
|---|---|---|
| 腿型 | 两侧 Thigh、Shin、Foot | Hip 到 Sole，检查膝踝、落地、裤口。Shorts 随骨盆 |
| 手臂 | 两侧 Arm、Forearm、Hand | Shoulder 到 Grip，检查肘腕、袖口。正背分画，背面手侧向，检查掌心与躯干遮挡 |
| 躯干 | pelvis、neck、body 和两侧 Shorts | neck 到 root，复核肩宽、髋宽、颈部与腰线 |
| 头型 | head | neck 到 crown，裸头量高，复核眼口挂点与颈缝 |

F0 为米拉冻结基准，near、far 各自含整腿和脚，Hand 含前臂，body 含颈。沿用组合层，不能单独换膝、腕。其他四套使用分段层。跨体型时按目标层序和肩髋投影匹配两侧，不能假定 near 恒在画面右边。见 [标定数据](../../../../art-source/characters/references/profiles/standards/README.md) 和 [工厂分组](../../../../tools/workbench/live/wardrobe-anatomy.js)。

## 如何制作

- **只改造型**。在同方向、同槽样件上对齐轮廓密度与遮挡余量。使用独立透明分件或程序绘制，保持目标骨点、父子关系和未选层。整人图只供量尺审美。按[逐件生成](reference-parts.md)补遮挡区。独立 PNG 需先接入分层绘制输入，当前构建器不扫描散图。
- **改变骨架或比例**。腿长、肩髋跨度、关节位置变化走[新增体型](../../../../art-source/characters/references/profiles/standards/README.md#新增体型)，选未占用的 id 和编号，保留原型。T0 已占用。先在临时配置目录 build、verify。不要把改动后的骨架当成同骨架造型通过。
- **交付格式**。down、se、right、ne、up 各一份独立图集，600 × 1024 为拼装画布，中轴 x=303，足底 y=980。rig.json 每向保留 bones、layers 顺序、name、pivot、tip、uv、origin、localPivot、overlay。用 build.mjs 产生派生数据，禁止手改图集或裁整人。

## AI 生图与五向交付

**每个新增的独立图层都需要五向可用图块。** 五向指正面 down、右前 se、正右 right、右后 ne、背面 up。已有合格图块可按层按方向原样复用。全身转向图供设计参考，整条肢体拼装图供审片，两者都不能代替源件。只调已有部件挂点时复用原图，不需要生图。

### 一次需要画多少

下表统计独立交付格数。一次请求可以只画一格，也可同层五格同出。拆分方式由目标 rig 决定。

| 目标 | 图层 | 五向交付 | 可复用项 |
|---|---|---:|---|
| T0 只改双侧小腿 | nearShin、farShin | 2 × 5 = 10 | 大腿、脚、短裤原样保留 |
| M0 全套手臂 | 两侧各 Arm、Forearm、Hand | 6 × 5 = 30 | 袖子、护腕、手套单独处理 |
| M0、T0、S0、C0 全套腿型 | 两侧各 Thigh、Shin、Foot | 6 × 5 = 30 | Shorts 随骨盆 |
| F0 全套手臂 | 两侧各 Arm、Hand，后者包含前臂 | 4 × 5 = 20 | 不新增独立腕部转轴 |
| F0 全套腿型 | near、far 均含脚 | 2 × 5 = 10 | 改小腿也要交完整腿层 |
| 头型 | head | 1 × 5 = 5 | 发帽独立，另核眼口挂点 |

例如 M0 仅调整一只手的背面，其余四向和另一只手全部复用，只重画一格。正面与背面要分别绘制，禁止把正面翻转当背面。侧向的远侧件即使完全遮挡也要有完整素材。

### 第一步，准备给 AI 的参考包

从仓库根目录运行[导出脚本](../scripts/prepare-body-refs.mjs)，每次用新的批次名。只读取现有独立图集的 UV，输出到 `.verify/body-refs/<批次名>/`。参数依次为标定编号、替换组、批次名、变化描述。组名支持 legs、arms、torso、head。

```sh
S=.agents/skills/pixel-character-factory/scripts
node "$S/prepare-body-refs.mjs" T0 legs leg-demo-01 '小腿外侧偏圆，踝宽和足长不变'
node "$S/prepare-body-refs.mjs" M0 arms arm-demo-01 '肌肉轮廓柔和，保留肘腕宽度'
```

每个层目录有五个方向的参考 PNG 和同名 TXT，tasks.json 记录母版的层名、方向、图集框、原点、挂点和终点。脚本导出整组供对照，只向模型提交需要修改的层。输出是母版参考和任务说明，不能直接作为新款验收。

| 交给模型的输入 | 具体例子 | 用途 |
|---|---|---|
| 图一，必给 | nearShin/down.png | 同层同向母版，控制角度、肤色、尺寸和像素密度 |
| 图二，按需 | nearThigh/down.png、nearFoot/down.png | 分开附图，只看膝踝衔接，不允许画入目标图 |
| 图三，按需 | 已确认的设计稿或新款正面独立件 | 只约束风格与新轮廓，其他方向仍以各自母版为准 |
| 文字 | nearShin/down.txt 加一条具体造型要求 | 写清楚保留项、变化项、禁止项，避免让模型自行猜测 near、far |

### 第二步，先做一格，再扩到五向

1. 默认先试正面单件，背手问题先试 up。按[宿主协议](native.md)选择生图方式。让模型只输出目标层，给透明边留余量。先在原骨点试拼，与母版及相邻层同尺度对照，确认轮廓确实改善。
2. 锁定通过的造型。逐向换用同侧同层的对应 PNG、TXT，正面只作为补充风格参考。每次从母版出发，避免上一轮误差逐向累积。先完成一侧，再用另一侧自身母版生成。
3. 可选一次画一张同层五向板。按[单件模板](art/prompts.md#单件模板)替换单向指令，指定五个等尺寸透明格、每格各自的可见框和挂点，格间留白，禁止叠放。分格前检查顺序、边界和数量。任何一格缺失、串色或前后方向错误，单独重画该格。禁止从角色拼装图上抠件。
4. 交付时分别保存原始结果和对位后 PNG。例如 `raw/nearShin/se.png`、`aligned/nearShin/se.png`。五向板只按格边界拆分。输出为透明 RGBA，检查伪透明棋盘、白边、地影、额外骨点线和多余手指。图层不要带相邻部件的颜色或描边残留。

**腿型例子**。附 T0 的 nearShin/right.png 和同名 TXT，可补同向大腿与脚。

```text
只画第一张图中 T0 的 nearShin，角色朝正右，独立小腿一件。
保留原膝心、踝心、骨段长度、肤色与受光方向。小腿肚后缘略圆，向脚踝自然收窄。
膝上与踝下各补齐原参考的关节覆盖区。相邻图仅供接缝对位。
透明底，高清日系像素风。不画大腿、脚、鞋袜、裤腿、整人或辅助线。
```

**背手例子**。附 M0 的 nearHand/up.png 和同名 TXT。F0 需换用含前臂的母版，并把上端定位改为肘点。

```text
只画第一张图中 M0 的 nearHand，背面视角，手腕自然放松。
保持腕点和握点。掌心朝向大腿，手背与小指侧缘可见，拇指自然收在内侧。
腕口延伸进前臂接缝，保留指节的像素明暗。手指微屈，不外翻。
只交一只透明底裸手，不带前臂、手套、袖口、武器、身体或投影。
```

### 第三步，对位、重拼、验收

- 模型给出的像素坐标仅作提示。按候选图实测关节位置，先对 pivot，再核 tip 和接缝。局部坐标相对单件左上角，画布坐标等于 origin 加局部坐标。若只在左上增加透明边 (dx, dy)，localPivot 加同一偏移，origin 减同一偏移。保持世界骨点，重新打包时重算 uv 与 bounds。
- 逐向检查独立层、裸底模和穿戴重拼三张图。手臂重点看背面掌向、远臂遮挡、屈肘接缝，腿型重点看髋膝踝、裤口、双脚着地。保留同组未改层和其他槽位的母版。交付清单逐格写明新画、复用或待修。
- 当前没有散图自动导入。将 aligned 中的独立 PNG 接到候选构建器的对应同名层，按原位绘入 600 × 1024 透明画布，保持原层序和 pivot、tip，再交 build 和 verify。下面的程序绘制示例只演示轮廓变化与验证。不可直接拿未接入绘图结果的旧构建报告为 AI 新图验收。
- 同结构、双侧五向均改的候选可用下文脚本检查。单格修复需单独比较实际授权变化集合，例如仅允许 nearHand/up，其他方向、层与骨点保持一致。最后交五向单件总览、拼装前后对照、挂点清单和未通过项。动态结果单列。

## 可运行例子 · T0 腿型加宽

以下是一次性实验。只在新建的 .verify 子目录放配置和构建副本，临时增加 legContourPx 绘制参数。它只改绘制半径，原版配置没有此字段。直接改 widths.leg 会影响膝、足底深度及斜向短裤，widths.arm 也参与肘腕位置计算。示例在同一个终端依次运行。

```sh
B=art-source/characters/references/profiles/standards
mkdir -p .verify
W=$(mktemp -d .verify/leg-fit.XXXXXX)
mkdir "$W/types"
cp "$B/types/tall.json" "$W/types/tall.json"
node - "$W/types" <<'JS'
const fs = require('node:fs')
const dir = process.argv[2]
const p = JSON.parse(fs.readFileSync(dir + '/tall.json', 'utf8'))
Object.assign(p, { id: 'legTrial', reference: 'L1', runtime: false, variants: [] })
p.legContourPx = p.widths.leg + 4
fs.writeFileSync(dir + '/trial.json', JSON.stringify(p, null, 2) + '\n', { flag: 'wx' })
JS
for file in hero registry.mjs mira.mjs adapt.mjs; do
  ln -s "$PWD/$B/$file" "$W/$file"
done
cp "$B/build.mjs" "$W/build.mjs"
sed 's@r = w.leg / 2@r = (p.legContourPx ?? w.leg) / 2@' "$B/draw.mjs" > "$W/draw.mjs"
node "$W/build.mjs" "$W/out" "$W/types" &&
node "$B/verify.mjs" "$W/out" "$W/types" > "$W/verify.json" &&
echo "$W/out/L1/sheet.png"
```

再运行[单组变化检查](../scripts/check-anatomy-swap.mjs)。检查器按各自 uv 和 origin 把每层放回画布，允许图集重新排版。它用于同层结构、双侧均改的五向腿型或手臂试验，手臂用 arms。单向补画、跨骨架或拆层需按实际差异另外审查。

```sh
node .agents/skills/pixel-character-factory/scripts/check-anatomy-swap.mjs "$W/out" T0 L1 legs
```

1. verify.json 应有两套各五向重拼结果，检查 replay、minOverlapPx。检查器逐向输出变动层，示例只有两侧 Thigh、Shin、Foot。若骨点变化，检查 registry.mjs 的投影输入。若衣物变化，检查分组和共享绘制参数。若没有变化，检查临时 draw.mjs 中替换是否仍匹配。
2. 并排看两份 sheet.png、各向 -base.png 和 -assembled.png。查看原尺寸接缝及游戏尺寸轮廓。接触采样只能说明局部连接。换宿主后复核手脚方向、肩髋接缝、衣物遮挡和脚底。
3. 记录来源、组别、尺寸差、挂点、适用宿主、正反例、未验证方向和证据目录。造型通过后保留可再生成的源文件和参数，临时目录仅作试验。

## 新款如何出现在工厂

当前选择器从五套已登记素体取整组，未提供独立款式导入按钮。实验 L1 不会出现在下拉框。不要为一双腿虚增正式体型。

- **现有五套互换**。直接在右树操作，切到动作或换装使用完整体型。切回素体标定图可再看当前混搭。
- **新独立款式**。需要开发接入。为款式记录唯一 ID、来源标定、适用组别、显示名、适用性别与年龄、五向图集和 rig 路径。扩展静态资源白名单、部件盘点与 [底模选择器](../../../../tools/workbench/live/wardrobe-anatomy.js)，只在对应组列出，复用现有拼装。新增第二宿主试配、原型还原和切人隔离测试。不要把原型名称直接替换成新款。
- **新增整套素体**。核对 types、candidate/index.json、[体型列表](../../../../tools/workbench/live/wardrobe-bodies.js) 和动态宿主是否齐全，未知体型不可默认为女性。重建后运行 pnpm parts:inventory。启动本地工厂后运行 `STUDIO_PORT=5219 node .agents/skills/pixel-character-factory/scripts/check-body-preview.mjs`，另补新款专属断言，旧测试只覆盖原有样本。
- **正式动态**。工厂混搭同步动态预览，不自动写入游戏。正式配方在七槽 slots 外增加 anatomy，可选 head、torso、arms、legs。值使用体型 ID 或本体型适用的 F1、M1、S1、T1。M1 和 S1 保留原头。运行图集按目标骨架重定位，五向原稿和八向动作分别验收。用 cast.mjs 校验完整配方，先单件试穿，再在暂停的动作帧替换和还原。获授权接入正式资源后走[角色验证](../SKILL.md#自动化-benchmark)，检查八向走跑、背面摆臂、侧面颈缝和装备遮挡。分开报告同骨架、跨宿主及动作结果。
