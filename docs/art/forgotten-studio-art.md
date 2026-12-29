# 第二章 · 遗忘的画室环境美术包

遗忘画室是被忘记的画中世界，与序章现代出租画室分开。灰粉纸浆、冷蓝窗、旧木赭色和少量颜料让它区别于第一章的深紫石牢。本文只维护 19 张源素材的契约。四厅通路见[玩家指南](../design/player-guide.md#第二章往返与行囊提示)。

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
- 旧稿工作区可用柜、桌、画架和墙上研究稿组成。终局画布保留中部战斗净空，避免装饰被看成可拾取道具或技能警示。
- 组合样板用于校对材质和尺度。入口、出口、碰撞与战斗落点由区域数据决定。

## 复现与验收

    node scripts/forgotten-studio-art.mjs
    node scripts/forgotten-studio-preview.mjs public/assets/environments/forgotten-studio /tmp/forgotten-studio-preview.html
    node --test tests/unit/forgotten-studio-art.test.mjs
    node tests/e2e/forgotten-studio-art.mjs /tmp/forgotten-studio-review

预览 HTML 自包含全部已交付 PNG，不依赖网络、游戏运行时或存档。真实 Chrome 在568×320、844×390、960×540三种横屏渲染相同逻辑场景和全部19资源，无水平溢出及三类错误；真实浏览器 1×/2×/3× 每张图RGBA精确复刻（1198704通道检查）及组合图（6739200通道检查）全部一致。单元测试另验透明边界、锚点、门洞透明、纸面拼接、资源字节确定性。现有生产游戏独立完整验收，不以样板替代实装。生成样板与截图位于本轮用户交付目录，不把未接入页面嵌入游戏。
