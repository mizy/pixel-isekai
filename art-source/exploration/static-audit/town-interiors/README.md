# 2.1 晨星镇与室内 · 299–304、313 静态资产只读查漏

基线 cadf14f02e3f3cf670212f3f85a7b455b3de685b。20:19 最新 TODO 只审现有资源、索引、实景；不故意缺必要纹理，不改底层、遮挡、NPC、灯光或共享文件。

## 结论

- 正式四室合计 **110/110 个布局引用 ID 已有运行图片、room-art manifest、匹配 SHA256**：0 缺文件、0 manifest 散落未登记 WebP、0 哈希差异。13 组跨房间完全同字节基础件（墙板、窗、端墙、柱、部分椅桌、木地板等），是明确共同建筑语言，不是需要重做的缺口。逐件位置、逻辑尺寸、锚点、文件与负责人见 interior-asset-inventory.csv；独立重复组和房间入口/服务锚点见 inventory-summary.json。
- 外部与历史单独素材共审 **94 张**：40 张旧 environments/town-interiors / town-specialties 独立预览素材，51 张在当前 ai/env/env.json 正式登记，3 张旧 props（boulder、bush、handcart）不在此目录登记；bush 仍为场景工厂直接预览，另两件保留待核，不能直接删除或当缺图重画。3 根 pillar_0/1/2 完全同字节，原资源槽位复用，不擅自删。另含6个正式住宅与9个镇生活道具，逐项从 registry 与原有坐标核实。见 town-exterior-and-legacy-inventory.csv。
- 远端基线 tools/workbench/catalog.mjs 场景入口仅 guild/smithy/house_0，tools/workbench/live/visual.js 只读取 /assets/ai/env/ 图层。主会话另已报告本地盘点14建筑+25物件，尚在收敛；不能据此假称单项新 UI 均已可审。**真正优先缺口是已有素材的工厂索引与实景预览，而非缺110张室内原稿。** Codex 可从现有 room-art / env manifest 建立只读分类索引，保留来源、用途、锚点与预览，勿重画。
- 未找到确证静态缺图，不做新增原稿。不推进住宿/楼梯/新增交互：历史280–281验收明确无真实多层入口，不能新增玩法凑美术。

## 四个真实室内旧证据复审

以下均为库中历史实际浏览器截图，本轮重新目视，不冒充新主线实测。需要时由 Codex 在现工厂接入后复验 844×390 和 568×320。链接均在当前仓库相对目录内。

| 房间 / 资产 | 入口、服务与地板 | 已见画面与判断 |
|---|---|---|
| 晨星公会，31 | entry (184,219)，service (198,180)，木地板/蓝纹地毯 | [844 实际注册](../../../interior-isekai-v1/studies/guild-rug-textures-v1/verification/native/registered-844-guild-entry.webp) · [568 实际](../../../interior-isekai-v1/studies/guild-rug-textures-v1/verification/native/registered-568-guild-entry.webp)。原门、接待、地图桌、档案、地毯可辨；小屏左上HUD接近板报、左下摇杆覆盖墙角，属于视区审查，不是缺素材。原研究基线3b4f0f1，登记后d7b69979。 |
| 月鹿酒馆，31 | entry (120,205)，service (211,180)，木地板/厨房砖 | [844 healthy](../../../interior-isekai-v1/studies/tavern-tower-rug-textures-v1/verification/live/moon-deer-844-healthy-entry.webp) · [568 healthy](../../../interior-isekai-v1/studies/tavern-tower-rug-textures-v1/verification/live/moon-deer-568-healthy-entry.webp)。吧台、罗莎、桌椅与厨房可辨；旧截图罗莎名牌贴近背后酒桶及器皿，小屏尤其密集但未证明遮挡本人，交 Codex 判断名牌层，不重画家具。 |
| 晨星铁匠，23 | entry (160,218)，service (168,172)，forge (71,166)，冷灰磨旧石砖 | [844 低细节](../../../interior-effects-v1/verification/d4-282-3d573d23/low/844-smithy-entry.webp) · [568 低细节](../../../interior-effects-v1/verification/d4-282-3d573d23/low/568-smithy-entry.webp)。炉火、砧台、铁匠、工作台、工具墙及门可辨；中央可通行净地不是缺图。原3d573d23 / main ba083e50 验收。 |
| 星辉塔，25 | entry (160,218)，service (196,178)，浅紫石砖、星纹地毯 | [844 healthy](../../../interior-isekai-v1/studies/tavern-tower-rug-textures-v1/verification/live/star-tower-844-healthy-entry.webp) · [568 healthy](../../../interior-isekai-v1/studies/tavern-tower-rug-textures-v1/verification/live/star-tower-568-healthy-entry.webp)。玫瑰窗、书柜、讲台、环仪和入口清楚；窗为原外立面 atlas 裁片，不是新缺图。带指定地毯名的截图是刻意缺可选纹理的回退，不作为正常版。 |

塔/酒馆原动态实证见 [receipt](../../../interior-isekai-v1/studies/tavern-tower-rug-textures-v1/verification/live/receipt.json)。旧301–304 [城镇服务实景复审](../../town-service-review-20261231/README.md) 留有旧通用锻造标题不一致与东门薇拉移动等待失败，属于旧回执，本轮不恢复任何已删除机制。

## 镇内外街景和住宅

[844 公会西](../../../town-life-v1/verification/844-after-guild-west.webp) / [568 东市集](../../../town-life-v1/verification/568-after-east-market.webp) 为旧实际画面：建筑、花木、市场、饰物层次真实存在；小屏任务/指引/小地图/按钮压住背景细节，不能归咎缺原画。主会话调整移动/验收界面后应复测新版本，不改UI。[844 赤瓦蓄雨筒](../../../town-residences-v1/verification/844-after-terracotta-rainbarrel.webp) 独立屋檐、烟囱、窗和门，前方房体淡化与视线遮挡有关，不是丢纹理。不改遮挡或新增室内。

## Codex 交接与停止条件

1. 直接读取四室 INTERIOR_ART_SOURCES 的 room IDs、manifest 路径、必需/可选 ID、布局位置及锚点，提供分类＋缩略图＋实景预览，不重画现有110件。
2. 40历史独立预览素材标历史组而非运行地图；3未登记件保留来源与旧预览关系，仅当实证缺图才交单样。
3. 仍待：最新主会话实时工厂列表与当前 main 双宽实景重新核验。本批不写共享工厂、布局、公共素材、测试或运行资源；无确证缺图，结束 2.1 的静态生产部分，移交索引资料。
