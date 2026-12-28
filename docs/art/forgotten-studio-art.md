# 第二章 · 遗忘的画室环境美术包

定位：被遗忘的画中世界，而非序章现代出租画室。由灰粉纸浆、冷蓝窗、旧木赭色和少量残留颜料构成；第一章深紫石牢没有的纸面质感，用空画框、未完成的人物草稿、分色颜料和遗落画稿讲述“曾经被画出来，却被忘记了”。**本批为独立场景美术素材，不是游戏地图或已开放的区域。**

## 独立组件及建议

资源路径：public/assets/environments/forgotten-studio/，只读素材契约 studio-art.json。19张原创 PNG，逻辑格16px，HD倍率3（最近邻，原生像素对齐）。

| 用途 | 模块 | 逻辑尺寸(px) |
| --- | --- | --- |
| 可平铺纸面背景 | paper_floor / paper_crease / paper_pigment | 16×16 各1 |
| 可拼接墙面 | wall | 16×32 |
| 独立墙面装饰 | window / empty_frame / door_trim / pinned_studies | 34×35 / 30×34 / 48×42 / 50×31 |
| 外围工作空间 | paper_cabinet / easel / easel_study / drawing_table / canvases / stool / large_canvas | 42×48 / 34×46 / 34×46 / 54×34 / 40×40 / 24×24 / 66×58 |
| 平贴地面装饰 | paper_scraps / ink_stain / pigment_tray / torn_folio | 30×22 / 24×16 / 24×18 / 48×32 |

- 每张源图独立，文件名、逻辑宽高与锚点见 manifest。anchor 是逻辑像素下的落地/绘制锚点，ox/oy 是相对该锚点的绘图偏置，置于目标 (worldX+ox, worldY+oy)，将 HD PNG 绘到逻辑尺寸；现有 renderer 可用同样的最近邻思路。不是物体实体大小，也不是碰撞定义。
- tile 平铺，三套纸砖边界逐像素一致，可随机轮换；wall-tile 左右边界一致；wall-overlay 可贴现有墙面；门框中心真实透明，只是装饰性饰件，不能据此认为可进入或不可进入。floor-decal 不代表可拾取、不承担遮挡；prop 可作为墙边家具纯美术复用，最终碰撞/遮挡由游戏系统 owner 决定。本包不修改现有通用加载器、运行时 manifest、入口、场景状态、战斗、AI、剧情、存档或奖励。
- 建议先安排旧稿收藏工作区（柜、桌、两种画架、画板、墙上研究稿），再安排空旷的未完成画布区（较大的画与少量靠墙道具），中部预留连续空场供 Codex 设计后续实际玩法。不画新亮环、任务标、掉落提示、假障碍、现代电子设备或具体 Boss 机制。
- 组合样板是纯美术示意，不规定地图尺寸、入口/出口或端点坐标。Codex 后续根据剧情、区域切换、碰撞和玩法需要选择摆放，不需要改这套资源即可调整。用户明确不打断正在工作的 Codex，以独立分支资源和本文供异步合流。

## 复现与验收

    node scripts/forgotten-studio-art.mjs
    node scripts/forgotten-studio-preview.mjs public/assets/environments/forgotten-studio /tmp/forgotten-studio-preview.html
    node --test tests/unit/forgotten-studio-art.test.mjs
    node tests/e2e/forgotten-studio-art.mjs /tmp/forgotten-studio-review

预览 HTML 自包含全部已交付 PNG，不依赖网络、游戏运行时或存档。真实 Chrome 在568×320、844×390、960×540三种横屏渲染相同逻辑场景和全部19资源，无水平溢出及三类错误；真实浏览器 1×/2×/3× 每张图RGBA精确复刻（1198704通道检查）及组合图（6739200通道检查）全部一致。单元测试另验透明边界、锚点、门洞透明、纸面拼接、资源字节确定性。现有生产游戏独立完整验收，不以样板替代实装。生成样板与截图位于本轮用户交付目录，不把未接入页面嵌入游戏。
