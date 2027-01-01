# 人形站姿、分件与骨点

五向像素站姿和导出小人使用 [proportions.mjs](../scripts/proportions.mjs) 的 2.8 头身基准。按 body 自动偏移，male 2.8、female 2.5、sturdy 3.0、child 2.2，quadruped 独立。保持发顶与脚底高度，头部等比缩放，身体、关节、枢轴和网格同步换算。以发顶或帽顶到靴底的可见高度除以含发饰头高。每向误差不超过 0.08，五向极差不超过 0.12。生成提示、静态绑定和打包后待机首帧共用此口径，导出检查见 proportions.json。

### 格伦五向站姿分件

`pnpm art:resident geln` 使用已确认的站姿。加 `--verify-only` 可只出本地证据，保留 Studio 当前候选。原画或骨点调整后重新运行。

```mermaid
flowchart LR
  A[正面、右前、右侧] --> D[按原图坐标切分]
  B[补齐右后、背面] --> D
  C[遮挡补绘] --> D
  D --> E[绑定骨点和围裙网格]
  E --> F[MZ Animate 动作与图集]
  F --> G[待机首帧对照和全帧检查]
  G -->|合格| H[Studio 双宽八向候选]
  G -->|偏差| D
```

源目录为 art-source/characters/geln/standing。front.png 保留原图，back.png 和 under.png 为补绘。pieces.json 用原图像素标记轮廓、脚底、关节、遮挡层映射，换原图需人工复核。五向按统一身高等比缩放，侧面远腿复用近腿轮廓。运行时镜像另三向。先校验原图和原尺寸分件，再将目标比例的站姿与导出的 WebP 和动作数据重绘结果对比，见 comparison.png 和 comparison.json。每向前景交并比须大于 97%，前景预乘 RGB 平均绝对误差小于 10。仍需人工检查摆臂遮挡、后颈、肩肘与迈步。


## 每次新生产

[生产脚本](../scripts/standing-production.mjs) 把本轮全身原画 concept.png 用作正侧三向和对白参考，front.png 引导背面两向。先审三张图，再以五向合图引导 under.png。保留外轮廓、明暗、服装缝线和外露肢体像素，补绘只填被遮挡的缺口。

按本轮像素在指定路径写 pieces.json。参考[格伦标注结构](../../../../art-source/characters/geln/standing/pieces.json)，严禁挪用坐标。每个视角一项，down、se、right 使用 front，ne、up 使用 back。原点为每张原图左上角，向右和向下为正。矩形为左、上、右、下。

| 字段 | 如何标注 |
|---|---|
| sheet、bounds、center | 原图名、不切发梢和鞋底的矩形、身体中轴的 x |
| chin、neck、collar | 从左至右的头颈分界折线、颈部左右边界及可选采样点、比例调整后领口补偿量 |
| arms、joints | 近远臂轮廓多边形及对应的肩 x/y、肘 x/y。完全遮住的远臂填 null 并给 hiddenArm |
| legs、divide | 近远腿各自的髋 x/y、膝 x/y，双腿分界 x |
| belt、hem | 腰带和衣摆的 y，核对衣摆与腿的图层边界 |
| under、hiddenArm | 补绘图来源矩形接原图目标矩形，共八个数，分别用于躯干和远臂 |
| pants | 补绘图内与该角色匹配的裤腿或大腿区域矩形 |
| runHeadLift | 可选的侧跑领口校准量，先看静态再定 |

第一道对照直接拿原画裁片与未经调比例的分件重组比较。binding.png 上排是原画，下排是调比例后的绑定结果，需再核对肩颈、手腕、服装和落脚。第二道对照用调比例后的目标与正式导出待机首帧。两次对照都要通过。比较不合格回到拆件补绘和标注，保留合格的站姿图。

## AI 像素诊断

```mermaid
flowchart LR
  A[五向原画] --> B[与原尺寸绑定重组对比]
  B --> C[按体型换算]
  C --> D[与导出待机首帧对比]
  B --> E[逐向 JSON 和热力图]
  D --> E
  E --> F[检查局部偏差并复测]
```

```sh
pnpm art:resident:diff geln
pnpm art:resident:diff geln .verify/geln-hd-批次
pnpm art:resident:diff --images 原画.png 拼接图.png
```

标准输出为一行 JSON，dir 指向独立证据目录。退出码 1 时先读 error 和已生成的 reports。原画需有已标注的 standing 数据。导出目录由调用者指定，须与同一版本原画配对。任意两张同尺寸图可直接比较，工具不会自动对齐。工厂在绑定和导出审图前也会自动写 pixel-diff 目录。

- source 为原画与分件重组，idle 为体型换算后的目标与导出首帧。每个方向提供四栏图、原尺寸 .heat.png 和 .json。四栏依次为参考、重组、半透明叠加、差异。红为多出，蓝为缺失，黄为其他明显色差或透明度偏差。轮廓阈值为 alpha 128，黄色阈值为预乘 RGB 或 alpha 最大通道差至少 16。
- pass 沿用整图 IoU 大于 0.97 且前景预乘 RGB 平均误差小于 10。exact 才表示渲染后可见像素完全相同。changed 包含微小变化。先读 hotspots 前八个 48 像素方块，再查 joints 中各骨点附近 96 像素方窗。坐标以报告画布左上为零，向右、下为正，box 右下不含。工厂用 1152×1408 画布，勿直接当作原图标注坐标。
- shift.offset 表示局部图案从参考到重组的估计平移。每轴搜索 ±6 像素，改善不足 20% 或并列最优返回 null。atLimit 为真需扩大人工复核范围。centroidDelta 是轮廓重心差。两者不能直接当作骨点修正量。即使 pass 也要查局部异常并做关节旋转审片。

### 可复用衣装标注

新生产在 pieces.json 的每个方向添加 wear。坐标相对裁边后对应骨图左上角归一化，0 到 1。五向使用相同语义。旧工程缺标注时保留组合件。

- hair 为包含帽子的头发外轮廓点列。脸部轮廓更易标记时传脸部点列并设 invert 为 true。背面全发可使用反选空数组。hat 为帽子点列，无帽用空数组。scalp 和 crown 分别补齐发下头部、帽下发顶。
- shoes.near 与 shoes.far 标注两侧鞋口纵向比例。正背按整腿，斜侧按小腿。feet.near 和 feet.far 补足鞋内袜脚。
- 补绘数组前四项是 under.png 中的像素 x、y、宽、高，后四项是目标骨图中的归一化 x、y、宽、高。揭开遮挡后不得露出空洞或残留原装备。验收操作见[角色资产库](wardrobe.md)。
