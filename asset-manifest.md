# 素材清单（asset-manifest）

> 所有美术素材均为**本项目原创、仓库内脚本程序化绘制**（`scripts/generate-assets.mjs`），不含任何第三方图像、AI 生图或来源不明素材。因此许可证随项目：可自由用于本项目及后续修改（Original / Project-owned）。
> 重新生成：`pnpm assets`（确定性，无网络、无随机种子漂移）。生成脚本输出 PNG（RGBA，透明背景，1× 像素尺寸）与 `src/asset-meta.json`。

## 1. 角色精灵表 `public/assets/sprites/*.png`

- 统一规格：**24×32 px/帧，16 列 × 4 行 = 384×128 px**，透明背景。
- 行顺序（`src/asset-meta.json` 同步）：`0 down（下）/ 1 up（上）/ 2 left（左）/ 3 right（右）`。
- 列分段：`0–3` 行走循环（4 帧）；`4–5` 待机（2 帧，呼吸）；`6–9` 攻击（4 帧：蓄力→横扫→下劈→收势）；`10–13` 施法（4 帧，光球渐大）；`14–15` 受击（2 帧，红色叠加）。
- 锚点：脚底基线在帧内 y=28（`SPRITE_FEET_Y`），帧宽中心 x=12；引擎以 `(x-12, y-28)` 绘制，保证行走/攻击/待机不抖动。
- 左朝向由右朝向逐帧水平镜像生成，保证左右完全一致。

| 文件 | 尺寸/字节 | SHA-256(12) | 绘制内容 | 状态 |
|---|---|---|---|---|
| `sprites/hero.png` | 384×128 / 5205 | `8d4755cf826b` | 主角：深蓝发+青色头带、蓝斗篷青镶边、学徒短剑 | 4 向行走+待机+攻击+施法+受击 |
| `sprites/villager.png` | 384×128 / 4756 | `cd4972db1d7c` | 村民（棕发/绿衣/褐裤）；铁匠·格伦、草药师·薇拉、托姆、妮可复用 | 同上（无手持物） |
| `sprites/guard.png` | 384×128 / 5358 | `51fef560b3b6` | 卫兵：钢盔、红罩袍金边、长矛；罗兰、芬、贝恩复用 | 同上（长矛攻击） |
| `sprites/merchant.png` | 384×128 / 4994 | `6cfe89d62eb7` | 商人：红帽红羽、小胡子、紫衣；米拉、巴洛、莉莉复用 | 同上 |
| `sprites/mage.png` | 384×128 / 6037 | `ac2a5f68783c` | 法师：尖顶紫帽、长袍、发光法杖；露娜 | 同上（法杖攻击/施法） |
| `sprites/innkeeper.png` | 384×128 / 5098 | `e93d24d3ccb2` | 老板娘：发髻、红裙、米色围裙；罗莎、老皮复用 | 同上 |
| `sprites/awakened.png` | 384×128 / 5690 | `9210acf81c6f` | 觉醒者：白蓝发、兜帽、青色发光眼、衣角品红/青色故障像素、法杖 | 同上 |
| `sprites/goblin.png` | 384×128 / 5197 | `791871a96307` | 哥布林：绿皮、尖耳、红眼、獠牙、皮甲、木棒 | 同上 |
| `sprites/slime.png` | 384×128 / 2715 | `a2407ea65839` | 史莱姆：绿色果冻体、白底黑瞳、高光；行走=挤压弹跳 | 4 向行走+待机+攻击+施法+受击 |

人工修改说明：初版即由脚本按上述规格绘制，无二次手工修图；生成后通过 `.shots/preview-hero.png`、`.shots/preview-characters.png`、`.shots/preview-slime.png`（最近邻放大 2×/3×）逐帧检查：对齐、基线、配色、透明边缘均正常（无背景色残留、无紫边）。

## 2. 头像表 `public/assets/ui/portraits.png`

- 规格：**40×40 px/格，4 列 × 4 行 = 160×160 px**，透明背景，由脚本 `portraitDefs` + 场景头像绘制段程序化绘制（背景色 + 肩部 + 头部 + 发型/帽盔 + 眼睛 + 嘴；场景头像为拱门/石碑/棋盘格/盾徽/池塘）。
- 索引：
  - `0 hero（主角）`、`1 villager（村民/铁匠/草药师）`、`2 guard（卫兵）`、`3 merchant（通用商人）`、`4 mage（露娜）`、`5 innkeeper（罗莎）`、`6 awakened（艾拉）`、`7 goblin（备用）`。
  - `8 mira（米拉：蓝帽金羽、无胡子）`、`9 balo（巴洛：绿帽金羽、有胡子）`、`10 lily（莉莉：红帽米色羽、无胡子）`。
  - `11 dungeon（腐朽地牢：石拱 + 紫符文 + 幽光）`、`12 stele（古代石碑：石板 + 青符文 + 青苔）`、`13 rift（世界边缘裂隙：未加载棋盘格 + 故障像素）`、`14 guild（冒险者公会蓝金盾徽，用于公会门/告示板）`、`15 pond（月影池塘：双月 + 水面倒影）`。
- 重新生成后通过 `.shots/preview-portraits.png`（4×）目视核对：16 格均独立、无占位白块、与精灵/场景配色一致。

## 3. 图标表 `public/assets/ui/icons.png`

- 规格：**16×16 px/格，8 列 × 2 行 = 128×32 px**，透明背景；每格自带深色底与 1px 高光边。
- 索引：`0 心(HP)`、`1 魔力水滴(MP)`、`2 经验星(EXP)`、`3 金币`、`4 剑`、`5 盾`、`6 回复药水`、`7 月光草`、`8 史莱姆凝胶`、`9 哥布林耳`、`10 卷轴`、`11 旅人靴`、`12 勇者斗篷`、`13 法杖光球`、`14 钥匙`、`15 罗盘`。
- 字节 994，SHA-256(12) `f6eb86440815`；预览 `.shots/preview-icons.png`（4×）。

## 4. 9-slice 面板 `public/assets/ui/panel.png`

- 规格：**24×24 px**，边框 8px（角 8×8 不拉伸、边与中心拉伸），外黑边 + 双层金描边 + 深蓝底 + 角落铆钉/青色宝石 + 中心细抖动纹理；中心区域可平铺。
- 引擎内 `drawPanel()`（`src/ui.ts`）按 8px 九宫格绘制到任意尺寸。
- 字节 219，SHA-256(12) `4922100ed6bc`；预览 `.shots/preview-panel.png`（8×）。

## 5. 地块 tileset `public/assets/tiles/tileset.png`

- 规格：**16×16 px/格，8 列 × 4 行 = 128×64 px**，不透明；由脚本逐格像素绘制（噪点/砖缝/波纹/符文）。
- 索引（`T` 常量，`src/world.ts` 与 `src/asset-meta.json` 同步）：
  `0 草地 / 1 草丛 / 2 花草地 / 3 森林腐叶 / 4 土路 / 5 深土 / 6 石板 / 7 深石板 / 8 石砖 / 9 深石砖 / 10 浅水 / 11 深水 / 12 木桥 / 13 沙地 / 14 药圃土 / 15 月光草田 / 16 遗迹石板 / 17 木地板 / 18 未加载格 A / 19 未加载格 B / 20 麦田（备用）/ 21 花丛 / 22 符文格 / 23 未加载边缘格`。
- 字节 2344，SHA-256(12) `8982b647267b`；预览 `.shots/preview-tiles.png`（4×）。

## 6. 运行时程序化绘制（无独立文件）

以下美术不落盘，由 `src/world.ts` / `src/ui.ts` / `src/game.ts` 在低分辨率 Canvas 上实时绘制，同样属于本项目原创代码：

- 世界：6 类建筑（公会/铁匠铺/酒馆/魔法塔/民居/地牢岩丘石拱）、集市摊位、喷泉水晶剑、树木、断柱、栅栏、木桶、木箱、铁砧、告示板、路牌、水井、石碑、魔法灯杆、传送门石台。
- 特效：夜晚暗幕与加色光晕、传送门旋涡、萤火虫、水面闪光、挥剑弧光、火球拖尾、粒子与飘字、像素故障条纹、夜间魔物暖色轮廓光。
- UI 装饰：标题界面天空/月亮/远山/王都剪影/森林/山丘/未加载边缘；条形槽、页签高亮、常亮脉冲任务点、任务方向箭头、地点名称浮层、主线完成横幅、行商交易面板、返回标题确认。
- 音频（`src/audio.ts`，WebAudio 程序化合成，无文件、无外部素材）：挥剑/命中/受击/火球/爆炸/药水/拾取/金币/升级/对话/菜单/交易/任务/卷轴/死亡/重置音效 + A 小调五声循环 BGM。

## 7. 外部素材 / 开源素材 / 生图

- **没有使用任何外部开源素材**（Kenney / OpenGameArt / LPC 等均未下载），因此无第三方许可证需要登记。
- **没有使用豆包/千问/CodeBuddy 等生图工具**；所有像素资产由脚本确定性绘制，避免透明背景、帧对齐与风格一致性的风险。
- 字体：使用系统字体栈 `"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif`，在 480×270 画布内栅格化后整体放大，无字体文件分发。

## 8. 处理脚本与复现

| 脚本 | 作用 | 运行 |
|---|---|---|
| `scripts/generate-assets.mjs` | 纯 Node（无依赖）生成所有 PNG + 预览图 + `src/asset-meta.json`；内置 PNG 编码器（zlib + CRC32） | `node scripts/generate-assets.mjs` / `pnpm assets` |
| `scripts/playtest.mjs` | playwright-core 驱动本机 Chrome 无头试玩、截图、收集控制台错误 | `node scripts/playtest.mjs http://localhost:5184` / `pnpm playtest` |

## 9. 预览与验收截图（`.shots/`）

- 素材逐帧预览：`preview-hero.png`、`preview-characters.png`、`preview-slime.png`、`preview-portraits.png`、`preview-icons.png`、`preview-panel.png`、`preview-tiles.png`。
- 游戏内截图：`02-title.png`（标题）、`03-plaza-start.png`（广场开局 + 指引箭头 + 底栏）、`04b-early-rift.png`（阶段 0 裂隙暗示）、`05-prompt-mira.png`、`06-dialogue-mira.png`（头像对话，底栏已隐藏）、`06b-after-mira-guide.png`、`07-monster-approach.png`、`08-combat-slash.png`（挥剑弧光）、`10-fireball.png`、`10b-fireball-cooldown.png`（冷却提示）、`11-dungeon.png`、`11b-ruins.png`、`12-dialogue-aila.png`、`13-ruins-after-aila.png`（主线完成横幅）、`14-panel-bag.png`（已拥有物品 + 卷轴提示）、`14b-scroll-read.png`（旧卷轴阅读）、`15-panel-skills.png`、`16-panel-equip.png`、`16b/16c-shop-*.png`（行商交易）、`17-pause.png`、`17b-pause-confirm.png`、`18-help.png`、`19-portal-night.png`、`20-plaza-night.png`、`20b-night-monster.png`（夜间魔物对比度）、`21-plaza-day.png`、`22-rift-ending-dialogue.png`、`22/23-glitch-rift*.png`、`24-dialogue-rosa.png`、`25-herb-garden.png`、`26-levelup.png`。
- 机器可读报告：`.shots/playtest-report.json`。
- 玩家试玩 #1（优化前）证据：`.shots/player1-*.png`（197 张）与 `.shots/player1-*` 报告脚本（见 `progress-log.md` Round 4 输入）。
- 玩家复验（优化后）证据：`.shots/player2-*.png`（81 张，含 crop/zoom/hires）与 `.shots/player2-report.json`、`.shots/player2-followup-report.json`、`.shots/player2-*.mjs` 脚本（见 `progress-log.md` Round 6）。
- 历史原型截图 `v01.png` / `v01-moved.png` 保留作对照；`.shots/99-failure.png` 为 19:00 旧运行残留（后续运行未再生成失败截图）。

## 10. v1.0 新增运行时程序化美术（无新增文件）

> v1.0 没有新增或修改任何 `public/assets/` 图片、没有修改 `scripts/generate-assets.mjs`、没有引入外部素材或依赖；以下美术全部在 480×270 画布上实时程序化绘制（原创、项目所有）。

- **现代序章**（`src/prologue.ts`）：出租屋整体场景（墙纸/木地板/地毯/窗外城市夜景与楼群亮窗/月亮/床/床头柜/手机与通知气泡/书桌/显示器与屏幕里的像素画/键盘鼠标/书架/时钟 02:07/台灯与暖光/暗角）、现代主角（卫衣/乱发/拖鞋/行走）、章节卡、480×270 故障转场、终章闪回插图（暖灯、窗与城市、显示器里的画、数位板与手、故障扫线）。
- **腐朽地牢内部**（`src/dungeon.ts`）：32×20 格（512×320）静态预渲染——石板地面/砖缝/裂纹/青苔/墙体迎光边/岩壁噪点/王座台阶/符文圈/石拱/铁链/石柱/骸骨与瓦罐/壁挂火把/入口石阶；13 个动态火把/魔光光源与暗幕。
- **魔物**（`src/assets.ts` `drawMonsterSprite`）：擦除团（白灰橡皮块 + 品红/青故障拖尾 + 墨迹碎屑 + 定身星星）；哥布林王（哥布林精灵 2× 放大 + 猩红披风 + 金冠 + 红眼怒光 + 蓄力闪红 + 神位定身星星）。
- **墨锚与据点**（`src/game.ts`）：石座/立柱/墨滴（未落墨灰暗、已落墨墨蓝发光 + 纸页光点、2 级金环）、夜潮红圈与「!」警示、魔物 17s 重生逐块拼合动画、复活像素拼合、主角心声气泡、定稿后喷泉金色光点。
- **UI**（`src/ui.ts`、`src/ui-extra.ts`）：程序化墨滴道具图标、觉醒牌、HUD 地盘面板（3 行红色夜潮警）、标题二级菜单、行囊技能页（等级点/技能点/选择框/可加点提示）、存档槽位面板与确认框、墨锚面板、地牢 HUD（区域/房间、Boss 血条与 66%/33% 阶段刻度）、通关画面定稿小景/统计/制作名单/按钮。
- **触屏**（`src/touch.ts`、`src/style.css`）：仅新增 CSS 圆形按钮「改写」（第 7 键），无美术文件。
- **v1.0 验证产物**（`.shots/` 与 `.verify/` 均在 `.gitignore`）：`.shots/v1-01..51-*.png`、`.shots/playtest-v1-report.json`、`.shots/v1-touch-title.png`、`.shots/v1-touch-play.png`、`.verify/exported-save-slot1.json`、`.verify/playtest-run.log`。v0.3 的 `02-title.png` 等历史截图与 `playtest-report.json` 保留作对照（新脚本输出改为 `v1-*` 前缀与 `playtest-v1-report.json`）。
