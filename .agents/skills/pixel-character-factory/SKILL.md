---
name: pixel-character-factory
description: 《像素尽头》日系二次元角色美术与生图模板。从同槽样件独立生成五向脸发、素体、前后手臂、衣装与鞋袜，优化比例、接缝和挂点。用角色原子组件 Benchmark 检查人脸、素体和跨体型穿戴。从人设制作全身原画、五向像素站姿、高清八向绑定，调校已有动作、四足步态与动画对白，诊断穿模和姿态问题并在 Studio 验收。
---

# 角色工厂

**角色只描述搭配，装备只引用外观，动作只操作骨骼，渲染器只负责拼装和绘制。**

批量加款先读[部件原稿](../../../art-source/actor-parts/README.md)，增加动作先读[独立轨道](../../../art-source/animation/README.md)。修改武器先读[武器与副手](../../../art-source/weapons/README.md)。按[目录职责](../../../docs/decisions/021.md)改源文件。禁止把动作复制进角色、把数值写入图块、为 Studio 另建渲染分支或手改烘焙结果。

在仓库根目录运行。角色脚本、宿主适配和检查归本 Skill，通用骨骼能力归 MZ Animate。游戏只读登记表和运行时资产。沿用已有身份和槽位，禁止按共享头像槽覆盖角色。

## 唯一正式人形流程

新画或重画用于拆件的五向原画，先按[体型选图与比例复核](references/visible-split.md#原画前选择参考)附上同体型的标准五向图和已有角色。用裸颅顶、下巴、赤足底量头身，再核对肩宽、腰线和膝位。

用户要求原画拆件时，按[五向原画可见层验证](references/visible-split.md)执行。该离线实验允许从指定原画提取可见像素，输出留在 .verify。正式生产仍沿用下方规则。

先读[逐件生成与返修](references/reference-parts.md)，正式登记再读[批量入库](references/wardrobe.md)。**整人原画只供设计、量尺和对照。禁止从整人图取像素、蒙版分割或把原画当纹理底层。**主角、居民、剧情与试装使用相同七槽。已有件直接改搭配，缺件暂用体型默认值。新增部件交付五向图块和挂点数据，禁止引入角色专属运行时图集、按角色名分支或独立预览拼装器。仅创作新原稿和新体型时才进入完整站姿制作。源工程、原画和离线审查与正式资源分离。

## 美术基准

本项目涉及明确成年角色的非写实裸体素体、可见乳沟或类似较露肤造型时，先读取 `~/.codex/skills/local-image/SKILL.md`，允许制作的图片统一使用 local-image，含原画、转向、分件和补绘。按[宿主协议](references/native.md)选择本机执行。普通角色沿用原流程。不得生成写实人体裸露或性化未成年形象。

新人形先读[美术总纲](references/art/style.md)。全身原画和对白采用 A 的日漫造型与 B 的材质光影，场上站姿和补绘采用 C 的高清像素画法。风格确认图不决定人物身份和头身。只改既有动作时直接读动作专题。

## 按任务读取

先选最贴近当前问题的一行。只有问题跨环节时再读相邻专题。调已有动作不触发生图，资料来源和动作案例在对应页。外部示范用于分析动作，保留项目角色设计与玩法时序。

| 任务或症状 | 首先读取 |
|---|---|
| 五向原画、参考角色选择、可见层拆件 | [选参考、量尺与拆件](references/visible-split.md) |
| 新增素体底模、换腿型、手臂、躯干或头型 | [制作流程图](#新增素体底模部件) · [可运行样例与验收](references/base-parts.md) |
| 人脸、素体、穿戴量测及跨体型回归 | [自动化 Benchmark](#自动化-benchmark) · [多体型方案](../../../docs/project/dot-character-benchmark.md) |
| 选画风、设定角色、对照审美 | [美术总纲与确认图](references/art/style.md) |
| 各部件如何生成、正背手臂、换装变形、肩颈与开衩返修 | [逐件生成与返修](references/reference-parts.md) |
| 五向独立部件、维护正式搭配、Studio 只读验收 | [角色资产库与试装](references/wardrobe.md) |
| 体型、服装材质、胸廓与上衣、甲片 | [体型与衣料](references/art/costume.md) |
| 写人设、组装五向独立部件提示词、单向返修 | [生图模板](references/art/prompts.md) |
| 从人设开始、独立重拼、模板回归、候选与接入 | [生产入口与验收](references/pipeline.md) |
| 调用生图工具、响应审图请求 | [宿主协议](references/native.md) |
| 全身图、五向站姿、补绘、骨点、头身比、重组不一致 | [五向标定与绑定](references/standing.md) |
| 站着就别扭、剪影读不清、换向变脸 | [摆姿与转向](references/posing.md) |
| 正面摆臂、探头缩颈、侧身、滑步、跑姿气质 | [走跑与换重](references/gait.md) |
| 待机、招手、鞠躬、欢呼、职业道具 | [手势与表演](references/gesture.md) |
| 说话、眼神、眨眼和情绪 | [对白近景](references/face.md) |
| 腾空、落地、冲刺 | [跳跃与冲刺](references/jump.md) |
| 挥剑、施法、格挡、命中和受击 | [战斗表演](references/combat.md) |
| 头发、裙摆、围巾穿插或过飘 | [跟随与惯性](references/overlap.md) |
| 小满、猫等四足角色 | [四足步态](references/animal.md) |

## 新增素体底模部件

先选目标素体和一个替换组，记录哪些骨点、相邻层和衣物必须保持原样。每个新层需要独立五向图块，已合格的格子可以复用。先读 [AI 生图、逐层数量与提示词](references/base-parts.md#ai-生图与五向交付)，用 `scripts/prepare-body-refs.mjs` 导出母版和挂点。见[腿型加宽实操、五向层名和入库边界](references/base-parts.md)。

```mermaid
flowchart TD
  A[选宿主与替换组] --> B{已有合适部件吗}
  B -->|有| C[工厂右树换件并对照原型]
  B -->|缺| D{需要改变骨点或身高吗}
  D -->|需要| E[新体型配置与比例标定]
  D -->|保持| F[列出需要新画和可复用的层与方向]
  E --> F
  F --> P[导出同层同向母版和挂点]
  P --> Q[AI 试画一格独立透明件]
  Q --> R{原位试拼合适吗}
  R -->|否| Q
  R -->|是| S[逐层补齐五向和两侧]
  S --> T[校正透明边和局部枢轴]
  T --> U[接入候选分层绘制输入]
  U --> G[临时构建五向图集和挂点]
  G --> H{重拼与关节接触通过吗}
  H -->|否| I[修轮廓或挂点] --> G
  H -->|是| J{同骨架换件吗}
  J -->|是| K{仅目标层变化吗}
  K -->|否| F
  K -->|是| L[登记候选并接入对应选择器]
  J -->|新体型| L
  L --> C
  C --> M[五向审美与第二宿主试配]
  M -->|有问题| D
  M -->|通过| N[保留静态证据与适用范围]
  N -->|授权正式接入后| O[八向动作和换装回归]
```

工厂现有五套底模按组静态互换。新增独立款式需要接入选择器，临时构建不会自动上架。局部混搭和整套动态体型分开验收。

## 参考图快速生产

先从角色工厂按体型查七槽库存。已有款直接组合，缺款只生成差异。每批锁定同一五向参考，先验一款，再按槽位批量变体，逐件做独立重拼和第二角色试穿。见[步骤、提示词与验收](references/reference-parts.md)。正式预览与游戏共用 public/assets，art-source 只放原始设计和可编辑工程，草稿、候选、审片证据写入 .verify。

## 自动化 Benchmark

制作或返修人形组件时，先读[五向与跨体型诊断](../pixel-benchmark/references/atoms.md#五向与跨体型诊断)，按[执行方案](../../../docs/project/dot-character-benchmark.md#8-自动执行与复测)选择档位。每次换新批次名。报告在 `.verify/atoms/<批次名>/characters/`。

1. **生成前**运行 `pnpm benchmark characters design-01 refs`。先查 `tasks.json` 的体型、素体和视向，再按 `briefs.json` 取同槽透明图、邻接层、可见框和定位参数。米拉 3.5 头身只确认了成年女性正面拼装。未确认范围保留待审，不直接套用米拉尺寸或裁切整人原画。
2. **候选复测**用新批次运行 refs，按[人脸与素体输入规范](../../../art-source/characters/references/anatomy/README.md)追加 `--face=目录` 或 `--body=目录`。标注需来自候选本身。米拉同版型单层用 `--layer=body=候选.png`，其中 body 指衣身。查看 `replacement.png`、`difference.png` 和 `layer.json`，核对位置与尺寸偏差。
3. **打包后**运行 `pnpm benchmark characters cast-01 quick` 检查正式资源的五体型表现。扩大组合回归选 batch，六类动作逐帧检查选 full。静态候选不会自动装入游戏。
4. **交付**附 `report.md` 和 `summary.json`。全库检测按 `matrix.csv` 与 `work.json` 定位异常，单变量返修后换批次复测。FAIL 保留失败证据，REFERENCE_ONLY 和 PENDING 均不代表正式通过。继续完成 Studio 审片。

## 人形生产顺序

```mermaid
flowchart TD
  A[已有身份与设计参考] --> B[匹配体型和五向骨点]
  B --> C{库中已有合格件}
  C -->|有| D[按 ID 复用]
  C -->|缺| E[按同槽样件独立画五向和遮挡区]
  E --> D
  D --> F[按挂点重拼并逐件卸下]
  F --> G{局部与跨体型检查}
  G -->|造型问题| E
  G -->|绑定问题| B
  G -->|通过| H[正式候选再验八向动作与对白]
```

静态标准见[标定与绑定](references/standing.md)。原画比例、独立重拼和正式运行时分别报告。四足沿用独立流程。

## 审片

先读 [AI 像素诊断](references/standing.md#ai-像素诊断)，按 pixelDiff 查看五向热点和关节窗口。整图通过后仍要核对局部偏移。

在 Studio 的角色工厂按身份选择候选，点「查看原画」对照本批图源。先按游戏尺寸看原速，再放大逐帧核对接触、遮挡和循环点。交付改动范围、证据路径、未验证项。默认只登记候选，正式接入、推送和发布按用户授权分别执行。
