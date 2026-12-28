# 任务计划（task-plan）

> 当前排期见 [当前 TODO 与分工](next-stage-goals.md#todo)。优先自由职业与极品装备，暂缓据点和夜潮扩展。下方保留历史计划与验收记录。

## 状态总览（v1.0 已交付）

- 轮次 0–7（v0.2/v0.3）：素材管线、世界/UI/玩法、视觉修复、审查清单优化、回归与玩家复验、更名《像素尽头》——均已完成（历史记录见 `docs/project/progress-log.md`）。
- 轮次 8–12（v1.0）：五幕主线、现代序章、觉醒/技能/像素改写、墨与 4 据点/夜潮、地牢内部与哥布林王、终章/通关画面/后日谈、3 槽位存档与导入导出、触屏补全、全流程无头试玩与文档——已完成并通过验证。
- 未提交/未推送（按要求）；仓库保持工作区修改状态。

### Round 0–7 — v0.2 / v0.3 基线（完成，摘要）
- 程序化素材（9 精灵表 / 16 头像 / 16 图标 / 24 地块 / 9-slice 面板）、96×96 晨星镇地图、14 NPC、战斗/任务/行囊/暂停/交易/音效/BGM、任务指引、触屏摇杆 6 键、更名《像素尽头》。
- 详见 `docs/project/progress-log.md` Round 0–7 与 "2026-12-21 更名"。

### Round 8 — v1.0 架构与剧情主线（完成）
- 新增模块：`src/strongholds.ts`（4 据点/墨锚/夜潮常量）、`src/save.ts`（SaveData/规范化/3 槽位/摘要）、`src/prologue.ts`（现代序章场景 + 终章闪回插图）、`src/dungeon.ts`（地牢内部数据与程序化预渲染）、`src/ui-extra.ts`（存档槽位、墨锚面板、通关画面、地牢 HUD/死亡遮罩）。
- `src/types.ts`：魔物种类扩展（eraser/goblin_king）、角色/据点/定身/Boss 状态字段、墨拾取、敌方弹道。
- `src/assets.ts`：`drawMonsterSprite`（擦除团与哥布林王运行时程序化绘制 + 定身星星）。
- `src/game.ts`：状态机扩展（prologue/slots/anchor/ending）、序章与存档流、9 阶段主线、觉醒度/技能点/5 技能、像素改写（L）、墨、据点/夜潮/产出、地牢内部/Boss、终章/通关/后日谈、NPC 分阶段与后日谈台词、HUD 地盘面板、渲染扩展、调试入口。
- `src/ui.ts`：标题菜单、HUD 地盘面板/觉醒牌、行囊技能页（5 技能/加点/技能点）、操作说明 10 行、暂停确认自动保存文案；`src/world.ts`：墨锚周边 `ensureOpen`；`src/main.ts`：pagehide/visibilitychange/beforeunload 自动存档；`src/touch.ts` + `src/style.css`：第 7 键「改写」；`src/config.ts`：v1.0.0。

### Round 9 — 平衡与体验调整（完成）
- 落墨定稿 8 墨；委托 +20 金币 +10 墨；艾拉 +6 墨 +1 技能点 +旧卷轴 +像素改写；首次落墨 +1 技能点；产出每 2 游戏小时（1 级 +2 墨 +4 金币 / 2 级 +4 墨 +6 金币）；守夜奖励 +2 墨 +5 金币（加固 +4/+8）。
- 夜潮 60 秒、1 级 3 只擦除团（加固后 2 只）、每波最多 -1 稳定度；擦除团初始攻击延迟 3.4s，避免远距离玩家被瞬间判负；稳定度归零在夜潮结算时判失守。
- Boss 260HP 三阶段（重砸 15/18、弹幕 8/12 发、亲卫 20HP、冲锋 14）；地牢 7 只小怪、34% 掉药水；击败 +60 金币 +20 墨 +2 药水 +王冠。
- 通关画面排版调整（制作名单不再与按钮重叠）。

### Round 10 — 验证（完成）
- `pnpm typecheck`：0 error。
- `pnpm build`：通过（vite 6.4.6；`dist/assets/index-*.js` ≈ 232.7 kB / gzip ≈ 81.6 kB；CSS 2.82 kB）。
- `node scripts/playtest.mjs http://localhost:5184`（复用已有 5184 预览服务）：exit 0，`failed=null`，**98 项检查全部通过**，`consoleErrors=[]`，`pageErrors=[]`；覆盖序章→晨星镇→米拉→首次拼合刷新→委托→地牢入口→艾拉→技能加点→像素改写/屏障→2 据点落墨→存档 reload 继续→夜潮守住 + 失败路径→修补/加固/补给→地牢小怪→Boss 三阶段与击败→第一页定稿→旧功能抽查→导出/非法导入/合法导入/删除二次确认/读取→终章闪回→通关画面→后日谈→reload 保留→触屏 7 键与跳过序章。报告 `.shots/playtest-v1-report.json`，截图 `.shots/v1-01..51-*.png`。
- 独立触屏检查（`.verify/touch-check.mjs`，844×390 DSF2 hasTouch）：加载 ~0.8s，7 键（含 rewrite→['l']）、摇杆、`touchMode=true`；点击 新游戏 → 槽位开始 → 序章 → 点击右上角跳过 → 进入晨星镇（`prologueMode='skipped'`）。截图 `.shots/v1-touch-title.png`、`.shots/v1-touch-play.png`。
- 补充检查（`.verify/extra-check.mjs`）：首次死亡 2s 后喷泉旁满血拼合复活（`firstDeathSeen=true` + 心声 + 复活动画）；夜潮进行中保存 → 关页 3.5s → 重开继续：夜潮未离线结算（59.1s→58.4s）、擦除团重建、稳定度不变、在线后继续计时。`deathOk=true, offlineOk=true, errors=[]`；截图 `.shots/v1-52..54-*.png`。
- `pnpm run lint`：未配置（N/A）。

### Round 11 — 文档与资产清单（完成）
- 更新 `README.md`、`docs/design/game-spec.md`、`docs/design/world-bible.md`、`docs/project/assumptions.md`、`docs/project/task-plan.md`、`docs/project/progress-log.md`、`docs/art/asset-manifest.md`、`index.html` description、`package.json` version → `1.0.0`。
- 未新增图片/音频/依赖；`pnpm assets` 可确定性重生成既有素材。

## 验收门（v1.0）

| 门 | 命令 | 通过标准 |
|---|---|---|
| 素材 | `pnpm assets` | 退出 0；既有 9 精灵表/16 头像/16 图标/24 地块/面板齐全 |
| 类型 | `pnpm typecheck` | 0 error |
| 构建 | `pnpm build` | dist 生成成功 |
| 全流程试玩 | `pnpm playtest`（或 `node scripts/playtest.mjs http://localhost:5184`） | `failed=null`；全部检查 true；`consoleErrors=[]`；`pageErrors=[]`；`.shots/playtest-v1-report.json` 生成 |
| 截图 | `.shots/v1-*.png` | 序章/转场/晨星镇/对话/技能/屏障/墨锚/夜潮/地牢/Boss/定稿/终章/通关/后日谈/槽位/触屏可读、无遮挡、无越界 |
| 存档 | 试玩内 | reload 后可继续；导入非法 JSON 有提示不崩；删除二次确认；导出下载成功 |
| 题材 | 人工检查 + 检索 | 像素世界无现代都市元素；现代词仅限现代序章与终章闪回（world-bible §1.1） |

## 后续待办（非 v1.0 范围）

1. 「下一页」第二张地图与后续章节（当前仅 NEXT CANVAS 预告钩子）。
2. 更多 Boss 招式/精英怪与装备词条、可切换装备；行囊物品直接点击使用。
3. 多据点同时受袭、据点间快速传送、全屏地图（M 键）。
4. 手柄支持；音频主观打磨（区域 BGM/更多音效变体）；真机触屏手感与竖屏细节复测。
5. 云存档/多设备同步；更多语言。
6. 真人 30–60 分钟节奏复验与数值微调；后日谈更多支线与彩蛋。

## v1.6 战斗动作重做 + 移动端 UI + 豆包动作美术 + 武器/时装骨架（2026-12-23，已完成）

- **战斗核心**：3 段普攻连击（连段窗口/输入缓冲/第 3 段重击踉跄/可取消接技能）、hitstop/震动/弧光/火花/暴击数字/闪白/击退/WebAudio 合成音效；自动锁定（滞回+锁定时长+准星+高亮血条）；技能前摇/判定/后摇与冷却/MP。
- **技能槽**：默认 槽1 K 火球 / 槽2 L 像素改写 / 槽3 U 跳斩；6 个主动技能（火球/像素改写/跳斩/星辉护体/疾风步/月牙斩）+ 3 个基础/被动；行囊技能页 9 行 + 右侧详情/槽位/加点；HUD 3 技能槽（图标/键位/MP/冷却）。
- **移动端 UI**：触屏 8 键重排（右下大普攻 + 3 技能 + 交互/药水 + 左上/右上小按钮）、安全区、844×390 适配、竖屏提示；紧凑 HUD（血/魔条 + 小地图 + 任务一行 + 3 技能槽）；弹窗模式隐藏控件。
- **武器/时装**：`src/weapons.ts`（学徒短剑/铁剑/疾风双刃）、`src/outfits.ts`（现代冲锋衣/旧冒险装/预留星辉旅装）；装备页购买/切换；地图小人/头像/立绘同步；存档 v5 + v1–v4 迁移。
- **豆包美术**：新增 `actions` 生成与切片管线，豆包实际生成 `hero-actions.png` / `hero-civil-actions.png`（4×4，288×384）并接入运行时；基础瓦片沿用既有豆包 env tileset。
- **验证**：`pnpm typecheck` 0 error；`pnpm build` 通过；`node scripts/playtest.mjs` 全部通过（含 v1.6 连段/自动锁定/技能槽/武器/时装/存档迁移/触屏检查）；`node .verify/touch-check.mjs` 全部通过；截图 `.shots/v16-*.png`；报告 `.verify/v16-playtest-report.json`。
- **文档**：`README.md`、`docs/design/game-spec.md`、`docs/project/progress-log.md`、`docs/project/task-plan.md`、`docs/art/asset-manifest.md`、`docs/art/ai-pipeline.md`、`index.html`、`package.json` / `src/config.ts` → v1.6.0。

## v1.7.0 守住这一页

- [x] 冻结 405e24d 同机 Chrome 基线、v5 导出及桌面/触控跨页路线。
- [x] 熔炉制作、强化、材料修补、两条月影池塘支线结局、存档 v6。
- [x] 共享地形过渡、遮挡、光照、风与水，检查跨页与低画质。
- [x] typecheck、build、真实预览回归与更新/离线自检。不得出现负库存、重复奖励、混版缓存或空白地图。
- [ ] 工作流后续独立 review、verify、e2e_verify、ui_accept 与 local-only 交付。保留退回修复，不发布。

### 1.9 晨星镇与角色
新游戏走至喷泉，观察昼夜、前后遮挡，再测试四向、攻击和读档。图集失败须可继续，禁止修改战斗判定和存档格式。用 build、playtest、portrait 和 motion 检查。

### 1.10.0 晨星街巷
验收新旧存档、四向通路、NPC 可达性和日夜活动，保持主线、价格和判定不变。

### 1.11.0 比例与地表
对照公会、住宅和水渠同机位截图，验证门高、过桥、交互、竖屏、降级以及原有玩法。

### 1.11.1 贴地与背面行走
对照公会、商铺、摊位与市集截图检查楼脚贴地；让 NPC 朝上行走确认使用背面步态，验证背面缺图回退、四向行走、战斗动作与完整试玩。

### 1.12.0 对话半身像与美术几何
- [x] 生成 16 格 HD 头肩像图集并切片覆盖/补齐 `portraits-hd/*`；补全 `PORTRAIT_ID_BY_INDEX`、加载与 `drawDialogue` 优先级；补齐 6 位缺失 NPC 头像。
- [x] 背面图集按正面同格身高与脚底行重打包（差 0px）；行走条按双腿可分离性重写；扩展 playtest-motion 断言（对话 HD、裙装接缝、单层影子、蓝斗篷色域）。
- [x] 街巷立面比例、`cottage()` 整张绘制、塔楼比例、火把 drop、门/台阶一致性；碰撞不改。
- [x] 单层影子、蓝斗篷色域换色、旧 `ai/sprites` 清理（保留 `ai/env` 回退）。
- [x] 版本 v1.12.0、文档与同机位截图、全量验证。
