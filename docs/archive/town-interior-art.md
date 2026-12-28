# 晨星镇室内环境美术 · 公会与通用套件

> 历史资料，仅反映记录当时的版本。当前设计与执行入口见[文档目录](../README.md)。

蓝顶的晨星冒险者公会已有蓝金剑盾纹章、星形旗和琥珀窗格。本套件延续原外观，使用暖橡木、灰米石、蓝金织毯、登记卷册与边境生活痕迹。与第二章遗忘画室的灰粉冷调明确区分。**本批仅独立像素美术及可视组合样板，未创建可进入室内或任何交互。**

资源路径：public/assets/environments/town-interiors/，独立读取 town-interior-art.json。24张原创PNG（18通用、6公会专属），逻辑格16px，HD倍率3。

| 分类 | 组件 | 逻辑尺寸 px |
| --- | --- | --- |
| 通用地材 | wood_floor / wood_floor_worn / wood_floor_knot | 每个16×16 |
| 通用石材 | stone_floor / stone_floor_crack | 每个16×16 |
| 结构 | timber_wall / timber_post / warm_window / arch_trim | 16×32 / 14×35 / 36×34 / 48×42 |
| 家具 | long_table / bench / stool / book_cabinet / wood_crate | 66×36 / 52×22 / 24×24 / 44×48 / 32×28 |
| 通用装饰和生活 | wall_sconce / notice_papers / mug_set / cloak_rack | 18×28 / 28×18 / 28×18 / 38×35 |
| 公会专属 | blue_rug / guild_crest / guild_banner | 48×112 / 30×34 / 36×49 |
| 公会专属 | quest_board / reception_counter / ledger | 50×52 / 86×42 / 28×18 |

## 布置建议

- 从入口先看到中央蓝金长毯、柜台、登记册、原蓝金剑盾符号。右侧留等候长桌、座位，公告纸板位于边缘且低对比。无需新引导箭头、亮点或假互动。原户外米拉和实际委托板位置及现有交互完全不改。
- 共享墙、地板、桌椅、藏册柜、暖窗/灯、杯子、披风可以直接供酒馆、民居、商铺使用。通用组合样板不使用任何公会专属部件，避免每间房重复生产基础纹理。
- 资源 anchor/ox/oy 是逻辑像素绘制锚点，不是碰撞或实际交互位置。所有碰撞声明为 not-defined。门框中心透明；壁灯不附加动态照明；册页是平面装饰，柜台上册子可以绘在原物件局部平面上。实际房间、进入或返回、物体碰撞/遮挡、任务、NPC交互由游戏 owner 决定。
- 桌椅家具、墙挂件、地面贴花与通用 tile 的 metadata 分类保持独立。地板同族变体对边逐像素一致、墙左右边一致；以原项目3× HD PNG尺寸绘制到逻辑原生网格，资源不接现有公开运行时loader。

## 可复现校验

    node scripts/town-interior-art.mjs
    node scripts/town-interior-preview.mjs public/assets/environments/town-interiors /tmp/town-interior-preview.html
    node --test tests/unit/town-interior-art.test.mjs
    node tests/e2e/town-interior-art.mjs /tmp/town-interior-review

HTML 为完全独立自包含组合预览；实际 Chrome 在568×320、844×390、960×540横屏中，首屏完整显示公会组合样板（无滚动截断），24个原PNG全部解码，无水平溢出及三类错误。另示意只用18张通用资源中选件的房间（不含公会专属标志）。原生1×/2×/3×实际浏览器复制验证，24资源共1577888个RGBA通道和两场景共13478400个RGBA通道，全部0差。另保留568首屏灰度截图，接待台和入口仍可辨。现有游戏生产回归另验，非实装宣称。
