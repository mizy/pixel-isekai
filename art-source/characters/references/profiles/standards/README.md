# 五套素体 · 五向标定 v1

[F0 米拉唯一正面基准](candidate/F0/down-base.png) · [历史比例草图，女性造型已停用](concept.png) · [确认记录](proportions.json) · [同尺度量尺](candidate/lineup.png) · [导出索引](candidate/index.json)

![身高和头高](candidate/lineup.png)

[M0 主角现代装和公会装](hero/README.md) 采用正式身高标定。按主角略高于米拉的要求，原 910 / 260 调为 840 / 240，差 21 px，已用于正式角色。F0、C0 和 S0 沿用已确认数值。T0 暂定 4 头身，见[三套穿戴对照](trio/README.md)。以 M0 为 100%，显示百分比经过四舍五入。P0-E 已生成五向静态标定，上排是组装图，下排是素体与骨点。F0 直接显示米拉素体，其他四套上排含训练服。五官、骨点的美术验收和游戏动作各自独立。

| 五向图 | 身高 / 头高 px | 头身 | 相对身高 | 分层与坐标 |
|---|---:|---:|---:|---|
| [C0 儿童](candidate/C0/sheet.png) | 572 / 208 | 2.75 | 68.10% | [rig](candidate/C0/rig.json) |
| [F0 成年女性](candidate/F0/sheet.png) | 819 / 234 | 3.50 | 97.50% | [rig](candidate/F0/rig.json) |
| [M0 成年男性](candidate/M0/sheet.png) | 840 / 240 | 3.50 | 100% | [rig](candidate/M0/rig.json) |
| [T0 高挑女性（待确认）](candidate/T0/sheet.png) | 896 / 224 | 4.00 | 106.67% | [rig](candidate/T0/rig.json) |
| [S0 壮硕男性](candidate/S0/sheet.png) | 896 / 256 | 3.50 | 106.67% | [rig](candidate/S0/rig.json) |

```mermaid
flowchart LR
  M[米拉冻结头层与旧素体八层] --> A
  T[types 每体型一份 JSON] --> R[五向投影与分件绘制]
  F[现有独立五向脸层] --> R
  R --> A[透明图集和 rig]
  R --> P[素体与穿戴预览]
  A --> V[读回并按挂点重拼]
  P --> V
  C[人工确认尺寸] --> V
  V --> B[批次标定和运行时偏差]
  G[游戏空槽采样] --> B
```

## F0 只使用米拉基准

[米拉 v1](../../mira/v1/manifest.json) 的 head.png 与 [anatomy](../../anatomy/README.md) 的八层素体按原坐标叠放。正面头框为 [167,161,272,234]，肩点跨度 126.30 px，髋点跨度 83.76 px。verify 对图集还原出的每个正面图层逐像素比对原件。穿戴还原仍对照原有 15 层米拉包。旧四人草图只记录当时的身高选择。

五向均保留原来的 9 层组织。腿含脚，前臂含手，躯干含颈。仅肩、肘、髋有独立父子层可以执行接触测试。腕、膝、踝是定位参考，尚不能独立转动。其余四向用项目 female 同底模图集和 mira 五向脸层拼装，待人工复审。[方向定位表](mira-pose.json) 按绘制顺序记录 x、y、纹理枢轴 x 和 y、缩放、弧度。正面直接读取 anatomy/pivots.json。相邻层的绘制枢轴和解剖点区别记录。

其余四套身体由独立路径绘制，M0 使用新绘主角五向头层，C0、T0 和 S0 取项目脸库中各配置的 face，部分脸用 jaw 去除自带颈部。尺寸以可重建的标定稿为准。独立分件的重拼结果不能解释为与 AI 原画的相似度，也不代表已在游戏里替换角色。

## 新增体型

在项目根目录运行。复制相近体型，使用新的 id 和 reference。示例会写入一套新的待审参考，不写入游戏。

```sh
B=art-source/characters/references/profiles/standards
node - "$B" <<'JS'
const fs=require('node:fs')
const dir=process.argv[2]+'/types/'
const p=JSON.parse(fs.readFileSync(dir+'female.json'))
Object.assign(p,{id:'tallFemale',reference:'T0',runtime:false,variants:[],height:828})
p.widths.shoulders+=10
fs.writeFileSync(dir+'tallFemale.json',JSON.stringify(p,null,2)+'\n',{flag:'wx'})
JS
node "$B/build.mjs"
node "$B/verify.mjs"
pnpm benchmark characters tall-female-01 refs
```

- 只增加标准样本可留空 variants。体型、标准、边界样本 ID 全局唯一。height 和 head 用整数像素，widths 是正面尺寸与侧面厚度，levels 是从下巴向下的距离。改腿长时一并核对膝踝和脚底。换脸需复核 jaw，去掉旧脸专用裁颈参数。
- 新体型自动进入参考任务。runtime 为 false 时不要求已有 NPC。接入游戏前需另行配置正式底模、角色和适配声明。审核后单独在 proportions.json 登记数值。复制旧文件不能继承确认。
- 临时试验可分别传入 `node "$B/build.mjs" 输出目录 配置目录` 和 `node "$B/verify.mjs" 输出目录 配置目录`。脚本从项目根目录运行。正式批次使用内置目录且批次名不可重复。

## 使用标定数据

方向依次为 down、se、right、ne、up。每向 600 × 1024，左上原点，向右向下为正，轴线 x=303，双脚底边 y=980。头高取裸头层 alpha ≥ 128 的上下边界，发帽不计。neck 表示头颈连接处的下巴高度，crown 表示颅顶。near、far 在转向时保持肢体身份，侧面投影重合仍分别保存。depth 供投影诊断，实际绘制按 layers 数组顺序。

- 每向 21 个点，bones 保存 parent、局部偏移 local、画布坐标 xy 和深度。除 F0 外每向 21 层，包括 18 个基础层及上衣、左右袖。每层 uv 为同名方向 PNG 图集上的 x、y、宽、高，绘制左上角取 bones[pivot].xy 减 localPivot 后四舍五入。tip 为关联骨段终点。跳过 overlay 得到同方向 -base.png，绘制全部得到 -assembled.png。
- verify 检查规格漂移、骨架、挂点、可见框、双脚着地和两种拼装逐像素一致性。minOverlapPx 是关节 10 px 半径内父子层在 −15°、0°、+15° 三次局部采样的最少重叠像素数，零重叠阻断。该项仅检查连接，不证明大幅运动无穿插。
- 批次目录 .verify/atoms/批次名/characters 下的 calibration.json 保存各向实测和运行时减参考的头身差、肩点跨度占身高比差。tasks.json 中 candidate 路径相对本目录的 candidate。旧拼装批准、比例确认、关节审阅和动作验证分别记录。游戏骨架不依赖本目录。
