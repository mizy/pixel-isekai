# 角色工厂 · 人工审美预览

AF-01、AF-02 已接入。按人工审美预览的范围取消 AF-03、AF-04 和相关随机生成、自动评分与导出计划。沿用 [ADR-021](../decisions/021.md)、[试装协议](../../.agents/skills/pixel-character-factory/references/wardrobe.md)、[角色评测](dot-character-benchmark.md)、[脸身量测](dot-face-body-benchmark.md)和[横屏交互](../design/game-ui.md)。任务入口为[唯一执行清单](pixel-isekai-todo.md#codex-current)。

## 当前可用范围

```mermaid
flowchart LR
  W[世界 NPC 和正式角色] --> L[左树]
  M[标签和源库] --> I[只读部件索引]
  I --> R[右树筛选]
  L --> V[当前角色]
  R -->|七槽试装或撤销一次| V
  R -->|复合层和专用绑定| B[只读浏览]
  V --> A[游戏拼装和八向预览]
  A --> E[正面挂点与正脸特写]
  L --> S[五套素体标定图]
  S --> P[腿型 手臂 躯干 头型]
  P --> D[按目标骨点重拼并与原型对照]
```

本地 `/actor` 默认米拉。左侧含主角和 23 个 NPC，保留原有候选、版本与动作场。右侧用空格组合搜索，按男、女、通用、儿童或已穿戴筛选。试装仅影响当前角色预览。撤销恢复上一次试装前的搭配，切换人物或预设时清除上一步。窄屏常驻显示角色目录与人物部件两棵树：竖屏预览在上、双树在下各占半宽；横屏（高 ≤510px）预览在上、双树在下并列并合并头行与搜索行，逐帧按钮与朝向/搭配控件紧凑排列，当前角色自动滚入目录可见区。矮横屏为紧凑隐藏版本资料区与刷新按钮，素体底模面板压缩行高保留，搜索或筛选时让出部件条目；桌面与竖屏保留完整入口。候选预览和没有试装协议的资产显示只读目录。

七槽 199 款已登记男用 68、女用 93、通用 38，女用含小洛两批共 7 款儿童件。标签是本次按设定、原搭配与用途归类的推荐，不代表跨体型均已验收。另列 239 条扩展记录，含 5 个正式体型、22 个底模图层、5 个标准素体、93 个素体层、36 个标杆分件、24 个装备外观、11 个武器与副手、4 条表情曲线、32 个表情挂点及 7 个对白挂点。部分记录是同一资产的配方和绑定，不累加为独立款式。

- [标签清单](../../art-source/characters/metadata/part-tags.json) 按槽与 ID 显式登记，未登记不自动推断。体型与候选层继承宿主，表情挂点跟脸，装备跟引用件。儿童底模独立于推荐性别。
- [盘点脚本](../../tools/workbench/actor-inventory.mjs) 用 `pnpm parts:inventory` 执行。检查七槽源和正式目录一致、标签、重复键、引用、五向 UV、尺寸、骨点和透明图块。结果为 `.verify/actor-plan/inventory.json` 与 `parts.csv`。变动批次在 changed 字段显示。人工核对原稿、标签与用途后仅更新 [已核批次](../../art-source/characters/metadata/reviewed-sources.json) 中对应哈希，日常检查不会写回。
- 验收用 `STUDIO_PORT=5219 node .agents/skills/pixel-character-factory/scripts/check-actor-tree.mjs` 和同目录 `check-closet-ui.mjs`。角色工厂直接读工作区，页面不会写游戏资源。

## 素体与体型选择

左树“素体与换装”登记 [五套标定稿](../../art-source/characters/references/profiles/standards/candidate/index.json)。地址格式为 `/actor#actor-female-base`，保留旧链接。

| 标定 | 地址中的体型 | 裸头头身比 | 动态预览 |
|---|---|---|---|
| F0 女性 | female | 3.5 | 女性 |
| M0 男性 | male | 3.5 | 男性 |
| T0 高挑女性 | tall | 4 | 高挑女性（罗莎） |
| S0 壮硕男性 | sturdy | 3.5 | 壮硕男性 |
| C0 儿童 | child | 2.75 | 儿童 |

从页顶「素体与底模」直接选择一套素体；窄屏双树常驻，无需打开抽屉切换。中央显示五个原始方向。点选放大，再点还原。右侧“素体底模”固定在部件列表顶部，不受部件搜索或筛选影响，分别选择腿型、手臂、躯干和头型。左右成对替换。“查看原型”暂时隐藏替换，“查看替换”返回混搭，“全部还原”清空四项选择。标定图的体型选择会打开另一套素体。

五向预览只读取 rig.json 与独立图集。以目标层序为准，逐方向判断左右侧，按肩到握点、髋到足底、颈到骨盆、颈到头顶对齐。米拉使用整腿和前臂连手，其他四套保留分段结构。短裤随骨盆。端点对齐不能保证每个肘膝和接缝都自然，需人工查看。

切换到动作、表情或试装时使用完整的动态体型，局部混搭留在当前素体的“素体标定图”中。动态模式切体型保留七槽，未指定部件随宿主默认值。与正式搭配对照时保留原角色。切换角色丢弃临时选择。

## 人脸表情

选择自然、眨眼、说话、思考或惊讶。单向预览可看正脸小窗，视图可选正脸特写。正面动作和特写共用当前头层的绑定，眼口在头层之后、前发和帽子之前绘制。侧面、斜面和背面保留原图。新脸标定见[试装协议](../../.agents/skills/pixel-character-factory/references/wardrobe.md)。

## 验收

在本地服务运行时执行 `STUDIO_PORT=5219 node .agents/skills/pixel-character-factory/scripts/check-body-preview.mjs`。覆盖五套标定图、局部替换和还原、同衣换体、正背面表情差异、换脸和切人重置。截图位于 `.verify/actor-plan/`。

## 共用脸复核

正式配方为 23 名居民分别指定脸和发型。小洛和米拉使用同一个脸型，发型和体型不同。露娜采用五向原画拆件补全，每向 17 层，七槽独立换装。修改配方后运行 `node --test tests/integration/resident-looks.test.mjs` 检查八向动作、脸发组合和卸帽。

```mermaid
flowchart LR
  A[正式角色五向采样] --> B{头层图源与 UV 均命中底模}
  B -->|是| C[按底模分组，查同名脸发]
  B -->|否| D[检查专用与借用配方]
  C --> E[对照原画确认辨识度]
  D --> E
  E --> F[检查角色、装备、标定与候选引用]
```

依次运行 `pnpm parts:inventory`、`pnpm benchmark characters cast-review quick` 和 `node .agents/skills/pixel-benchmark/scripts/face-review.mjs cast-review`。使用同一批资源，查看 `.verify/atoms/cast-review/review/`。图中显示正面、斜前和侧面。replace.csv 列出命中底模的居民。原先使用女性底模脸的 8 人已改用独立脸。艾拉、莉莉、薇拉、妮可、芮娜、缇雅使用对应的 DOT 脸，露娜使用[专用五向分件](../../art-source/characters/luna/README.md)，伊芙琳使用酒馆歌手脸。五向按罗莎的脸框重新定位，保留各自的表情挂点与发型。剩余男性 11 人，含使用男性底模的壮硕男性。格伦使用贝恩的脸发，小洛使用米拉脸。

parts.csv 保留七槽全量引用，inspect.csv 用候选分排查单项短板。五官可见性低于 80、辨识度或边缘或挂点低于 85、接口或接缝低于 65 时列入复看。该分流不改变验收阈值。inspect-unassigned.csv 仅筛除上述四类已知引用，未覆盖所有试装和工具依赖。底模头层承担缺省回退，同一源图还可能容纳多件。先换配方、验收再考虑清理。
