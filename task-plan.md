# 任务计划（task-plan）

## 轮次规划与状态

### Round 0 — 现状核对（完成）
- 阅读 `src/main.ts`（715 行原型）、`src/style.css`、`index.html`、`package.json`、`tsconfig.json`。
- 结论：原型为程序生成「城市街区」俯视角地图，含**路面中线虚线 / 街区人行道**等现代都市残留；仅 DOM 标题文字，无 UI 面板、无角色精灵表、无 NPC 对话、无任务/战斗、无文档。
- 读取技能文档：`ai-game-development/SKILL.md`、`TREE.md`、`assets-2d`、`presentation-audio`、`qa-release`、`cah-image-generation`。

### Round 1 — 素材管线与像素资产（完成）
目标：产出透明背景、帧对齐、风格统一的精灵表 / 头像 / 图标 / 9-slice 面板 / tileset。
- 编写 `scripts/generate-assets.mjs`（纯 Node PNG 编码 + 参数化角色绘制）。
- 产出 9 张 24×32×16 帧精灵表、8 头像（Round 4 扩充为 16 头像）、16 图标、24 格 tileset、24×24 9-slice 面板、`src/asset-meta.json`。
- 逐帧放大检查预览图（预览见 `.shots/preview-*.png`）。
- 验证：脚本退出码 0；无外部素材。

### Round 2 — 世界重构、UI、玩法（完成）
目标：移除现代元素 → 剑与魔法异世界小镇+野外；完整像素 UI；可交互 NPC/物件；战斗/任务/行囊/暂停/标题；昼夜与「困在像素世界」表现。
- 新增 `src/config.ts`、`src/types.ts`、`src/input.ts`、`src/assets.ts`、`src/world.ts`、`src/ui.ts`、`src/game.ts`，重写 `src/main.ts`、`src/style.css`、`index.html`。
- 世界：96×96 格（1536×1536 px）→ 晨星镇（广场/公会/铁匠铺/酒馆/魔法塔/民居/药草园/集市/喷泉/告示板）、传送门、东部森林、腐朽地牢入口、西北遗迹、月影池塘、月影河与木桥、世界边缘未加载格。
- UI：HUD（等级/HP/MP/EXP、小地图、任务追踪、提示、Toast、交互提示）、头像对话框、标题界面、行囊三页签、暂停、操作说明、死亡遮罩、故障特效。
- 玩法：4 向行走+待机+攻击+施法动画、J 挥剑、K 火球、E 交互、H 药水、B 面板、Esc 暂停、主线 4 段、14 NPC、17 魔物、3 月光草、商店/酒馆/喷泉恢复、升级、掉落。
- 验证：`pnpm typecheck`、`pnpm build` 通过；首轮无头试玩（`scripts/playtest.mjs`）全流程通过，仅发现 favicon 404 与若干视觉问题。

### Round 3 — 视觉修复与回归（完成）
修复项：
1. 任务追踪面板高度 76→96，进度行不再溢出。
2. 标题界面：月亮移到右上空隙不压标题；主角/史莱姆移出操作条遮挡区；版本号避开未加载边缘。
3. 遗迹：扩大遗迹石板范围；艾拉站位移入遗迹中心。
4. 地牢：清空入口前树木、提高石拱/符文亮度、增加紫色幽光与更大火把光晕；整体夜色遮罩 0.56→0.50。
5. 挥剑弧光加粗增亮；近战命中扇形略微放宽。
6. 行囊装备页行距压缩，属性栏与底部提示不再拥挤。
7. `index.html` 增加内联 SVG favicon，消除 404。
8. 试玩脚本增强：面朝目标再攻击、火球命中数值校验、采药、药水、升级验证。
- 验证：见 `progress-log.md` 最终结果。

### Round 4 — 审查清单优化（optimize，完成）
输入：`player_trial` #1 报告 + `review` 优先级清单（H1、M1–M8、L1–L10）。
- **H1/M6**：阶段 0-4 全目标 + 屏幕内/边缘金色方向箭头与距离 + 小地图常亮脉冲点 + 关键地点名称浮层 + 区域名切换；开局提示与任务文案明确方向。
- **M1**：新增 `src/audio.ts`（WebAudio 程序化 8-bit 音效 + 循环 BGM，开关持久化）；暂停菜单加音效开关。
- **M2/L5**：底部按键条仅探索态绘制（深色底条 + 淡出/按键重现）。
- **M3**：火球/挥剑冷却飘字 + 输入缓冲。
- **M4**：巴洛/莉莉交易面板（买药水/卖素材）+ 旧卷轴按 R 阅读 + 空承诺台词修正 + Lv.2 被动「星辉护体」。
- **M5**：返回标题二次确认（默认取消）。
- **M7**：裂隙按阶段门控 + 主线完成横幅 + 首次终章一次性。
- **M8/L10**：装备 4 槽真实生效并与 HUD/属性栏一致；背包只显示已拥有物品；完成态「累计击杀」。
- **L1**：头像表 8→16（米拉/巴洛/莉莉独立配色；地牢/石碑/裂隙/公会/池塘专属头像）。
- **L2/L3/L4/L6/L7/L9**：区域名、标题未加载说明 + H 药水、夜间魔物轮廓光、14s/小时、对话后 2s 免战、Esc 仅补全本句。
- 验证：`pnpm assets`、`pnpm typecheck`、`pnpm build`、`node scripts/playtest.mjs http://localhost:5184` 全通过；详见 `progress-log.md` Round 4。

### Round 5 — 回归验证（verify，完成）
- `pnpm typecheck` 通过（0 error）；lint 未配置（无脚本/配置，N/A）；`pnpm build` 通过（`dist/assets/index-Pw23EILu.js` 104.70 kB / gzip 38.70 kB）。
- `node scripts/playtest.mjs http://localhost:5184` 退出 0：`failed=null`、`consoleErrors=[]`、`pageErrors=[]`，28 步全部到达；目视复核 20:56–20:57 重生成的截图。
- 结论 APPROVED（无阻断/高严重度遗留）；记录 4 项非阻塞观察（见 `progress-log.md` Round 5）。

### Round 6 — 普通玩家复验（player_replay，完成）
- 独立 headless Chrome（1280×720，DSF=1）新上下文，只依据 README 与游戏内提示；typecheck/build（输出到 `.shots/player2-dist`，与 `dist` 哈希一致）/仓库 playtest 全部通过；`consoleErrors=[]`、`pageErrors=[]`、`requestFailures=[]`。
- 逐项核对 H1、M1–M8、L1–L10：无阻断、无高严重度遗留，结论 APPROVED；新增 4 项低优先级观察（操作说明 E 行留白、读卷轴后自动关闭行囊、无存档/无内部场景/无触屏手柄、阶段 3 约 71 格跑图）。
- 证据：`.shots/player2-*.png`（81 张）、`.shots/player2-report.json`、`.shots/player2-followup-report.json`。

### Round 7 — 交付收尾与文档更新（完成）
- 修复 `game-spec.md` §5 残留合并标记与旧版重复段落；同步 §4 挥剑伤害 6、§5.4 可调查物件 13；`world-bible.md` 魔力恢复（基础 1.6 + 护符 0.4 = 2.0/s）；`README.md` 头像 16 格与音频说明；`asset-manifest.md` 补充玩家截图/报告路径；`task-plan.md` 与 `progress-log.md` 增补 Round 5–7。
- 本节点重跑验证：`pnpm typecheck`（exit 0）、`pnpm build`（exit 0）、`node scripts/playtest.mjs http://localhost:5184`（exit 0，`failed=null`，`consoleErrors=[]`，`pageErrors=[]`，28 步）；lint N/A。
- 写入范围仅限 `/Users/mizy/projects/pixel-isekai`；未提交/push；未重启/停止 CAH daemon 或任何常驻进程；题材硬约束通过。

## 验收门（每轮）

| 门 | 命令 | 通过标准 |
|---|---|---|
| 素材 | `node scripts/generate-assets.mjs` | 退出 0；文件齐全；预览无错位 |
| 类型 | `pnpm typecheck` | 0 error |
| 构建 | `pnpm build` | dist 生成成功 |
| 冷启动试玩 | `node scripts/playtest.mjs http://localhost:5184` | `failed=null`，consoleErrors=[]，pageErrors=[]；主线 0→4；战斗/火球/采药/药水/升级/面板/暂停/裂隙有状态证据 |
| 截图 | `.shots/*.png` | 关键界面可读、不遮挡、无现代元素 |

## 后续待办（非本轮，来自 Round 5/6 剩余观察）

1. 地牢内部场景与 Boss（哥布林王 / 巨龙传说线）；传送门目的地/下一章内容。
2. 存档/读档（localStorage）与「返回标题」保留进度选项（当前仅二次确认）。
3. 触屏虚拟摇杆与手柄支持。
4. 迷你地图全屏展开（M 键）与更多支线委托；阶段 3 长距离跑图（约 71 格）的传送/地图方案。
5. 行囊物品使用/装备切换交互；阅读旧卷轴后返回行囊（当前读完直接回到探索）。
6. 操作说明 E 行右侧留白（加 8–12px 内边距或缩短文案）。
7. 扩大 8px 小字号 / 更多音效变体与区域 BGM；真实听感与音频主观评价（headless 无法验证）。
8. 补测未覆盖项：巴洛交易、凝胶/哥布林耳实际售卖（复验仅验证空库存提示）、其余 NPC 逐一对白、触屏/窗口缩放。
