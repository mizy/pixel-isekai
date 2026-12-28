# 进度日志（progress-log）

> 历史资料，仅反映记录当时的版本。当前设计与执行入口见[文档目录](../README.md)。

## 2026-12-20 · Round 0 — 现状阅读

- 读取：`index.html`、`src/style.css`、`src/main.ts`（715 行）、`package.json`、`tsconfig.json`、`.shots/v01*.png`。
- 读取技能：`ai-game-development/{SKILL.md,TREE.md,assets-2d,qa-release,presentation-audio}`、`cah-image-generation`、`nano-agent-core`、`nano-background-processes`。
- 发现：
  - 原型为程序生成城市街区（PITCH 12 / ROAD 3），地面有「道路中线虚线」与现代街区感，且所有建筑只是随机屋顶矩形；无 UI、无角色精灵、无 NPC 对话、无任务/战斗、无文档。
  - 原型 DOM HUD 写的是「像素异世界 prototype v0.1」。
- 决策：整体替换为「晨星镇 + 野外」的剑与魔法异世界地图；全 Canvas UI；程序化像素资产管线；保留 480×270 + 像素化放大骨架。

## Round 1 — 程序化像素资产

- 新增 `scripts/generate-assets.mjs`（纯 Node，内置 PNG 编码器，无 npm 依赖）。
- 生成：
  - `public/assets/sprites/{hero,villager,guard,merchant,mage,innkeeper,awakened,goblin,slime}.png`（24×32 帧 × 16 帧 × 4 方向）。
  - `public/assets/ui/portraits.png`（8×40×40）、`icons.png`（16×16×16）、`panel.png`（24×24 9-slice）。
  - `public/assets/tiles/tileset.png`（24 格 × 16×16）。
  - `src/asset-meta.json`、`.shots/preview-*.png`（2×/3×/4×/8× 最近邻预览）。
- 踩坑：`line()` 接受浮点坐标导致 `icons[2]`（经验星）死循环 → 在 `line()` 入口 `Math.round` 修复；脚本退出码 0。
- 逐帧检查：预览图中 9 角色 4 向、主角整表、史莱姆、头像、图标、面板、地块均对齐、透明、风格统一。

## Round 2 — 世界、UI、玩法与首轮试玩

- 新增文件：`src/config.ts`、`src/types.ts`、`src/input.ts`、`src/assets.ts`、`src/world.ts`、`src/ui.ts`、`src/game.ts`。
- 重写：`src/main.ts`、`src/style.css`、`index.html`（移除 DOM HUD，标题改为《转生剑与魔法异世界》）。
- 世界（96×96 格 / 1536×1536 px）：晨星广场与喷泉、冒险者公会、铁匠铺、醉月鹿酒馆、星辉魔法塔、6 民居、药草园（栅栏+月光草田）、4 集市摊位、委托告示板、水井、月影池塘、月影河+木桥、西部/北部疏林、东部森林、腐朽地牢石拱、西北遗迹（断柱+石碑）、星界传送门石台、世界边缘未加载格。
- 系统：64→96 格地图；昼夜循环（开局 20:00，1 小时 = 8 秒）；夜晚暗幕+魔法灯/火把/魔法光晕+34 萤火+传送门旋涡+水面闪点；玩家/NPC/魔物动画；J 挥剑（扇形判定+弧光+粒子）；K 火球（弹道+拖尾）；怪物 AI（追击/近战/回巢漫步/17s 刷新）；掉落自动拾取；升级；4 段主线；14 NPC + 14 物件 + 3 月光草交互；行囊 3 页签；暂停/操作说明；死亡「像素崩坏」与复活；边缘裂隙/传送门故障特效。
- 第一轮验证：
  - `pnpm typecheck`：通过（先修掉 3 处 `noUnusedLocals`）。
  - `pnpm build`：通过（vite 6.4.6，JS 85.94 kB → 后为 86.30 kB）。
  - `node scripts/playtest.mjs`（Chrome headless，1440×810，HTTP 5184）：`failed=null`、`pageErrors=[]`；发现 `consoleErrors=["Failed to load resource: 404"]`（favicon）。
  - 首轮截图人工检查发现：任务追踪面板进度文字溢出；标题月亮压住标题末字、主角/史莱姆被操作条遮挡；遗迹石板与水边位置偏远；地牢夜景被树遮挡偏暗；行囊装备页底部属性与提示拥挤；`networkidle` 偶发等待超时。
  - 功能结果：主线 0→4 全通；击杀 3 只进入阶段 2；地牢→阶段 3；艾拉→阶段 4 并获得旧卷轴；罗莎回血 55→100；但首版挥剑脚本未面向魔物导致空挥（非逻辑错误），火球未确认命中。

## Round 3 — 视觉修复、脚本增强与最终回归

- 修复：
  1. 任务追踪面板高度 76→96，进度行固定在面板内。
  2. 标题界面：月亮移至 (426,46) 缩小；主角移到左侧山丘 (28,170)，史莱姆移到右侧 (372,180)，避开操作条；右下版本号让开未加载边缘。
  3. 遗迹：石板范围改为 `rx 7.5 / rz 6.5 / d<0.95 / hash<0.9`；艾拉站位移至 (15.5,17.2) 格（遗迹石板上）。
  4. 地牢：清除入口周围 (78..91, 30..47) 树木；石拱提亮；新增拱门紫色幽光与 52 半径火把；整体夜晚遮罩 0.56→0.50。
  5. 挥剑弧光 9→12 段、加大加亮；近战命中改为 34px / dot>-0.05（或 <18px）。
  6. 行囊装备页行距 38→34、属性栏上移，不再与底部提示重叠。
  7. `index.html` 内联 SVG favicon（404 消除）。
  8. `scripts/playtest.mjs`：`goto` 改 `load`；战斗前按 D 面向魔物；火球命中数值校验；新增药草采集、H 药水、Lv.2 升级验证。
- 最终验证（全部实际执行）：
  - `node scripts/generate-assets.mjs` → `assets generated: 9 sprite sheets, tileset 128x64 , portraits 160x80 , icons 128x32`，退出 0。
  - `pnpm typecheck` → `tsc --noEmit` 通过，0 error。
  - `pnpm build` → 通过：`dist/index.html 0.92 kB`、`dist/assets/index-CwXIppZK.css 0.63 kB`、`dist/assets/index-OOX1k-JE.js 86.30 kB (gzip 32.43 kB)`，built in 187ms。
  - `node scripts/playtest.mjs http://localhost:5184` → 退出 0；`failed: null`；`consoleErrors: []`；`pageErrors: []`。
    - 状态证据（`.shots/playtest-report.json`）：
      - 真实点击开始 `title → play`；Shift+D 移动 dx=75。
      - 靠近米拉提示 `[E] 与 接待员·米拉 交谈` → 对话 → 阶段 0→1。
      - 挥剑：史莱姆 hp 12→0 `dead=true`，`kills=1`，`exp=10`，掉落 `pickups=2`；玩家被攻击 100→88（受击/无敌帧生效）。
      - 火球：史莱姆 `hpAfter=5`（12−7=5），MP 30→27.2（消耗 4 + 自然恢复）。
      - 连续清剿 `kills=3` → 阶段 2；地牢交互 → 阶段 3；艾拉对话 → 阶段 4（旧卷轴 ×1）。
      - 行囊三页签 `panel` 截图；暂停/操作说明/返回；西侧裂隙 `edgeTouched=1` + 故障条纹。
      - 罗莎对话 HP 67→100、MP 回满；采月光草 `herb 0→1`；H 药水 HP 50→90、药水 2→1。
      - 再击杀 1 只史莱姆：`lv=2`，HP 上限 100→115、MP 上限 30→35，EXP 重置 0/66。
  - 终版截图人工复核：标题、广场开局/夜晚/白天、米拉提示与对话、挥剑弧光、火球、地牢石拱、遗迹+艾拉、艾拉对话、行囊三页签、暂停、操作说明、传送门夜景、故障条纹、药草园、升级（Lv.2）均正常；任务追踪不再溢出，装备页不再拥挤。

## 终版截图清单（`.shots/`）

| 文件 | 内容 |
|---|---|
| `02-title.png` | 标题界面《转生剑与魔法异世界》 |
| `03-plaza-start.png` | 点击开始后的晨星广场（夜） |
| `04-moved.png` | 真实按键移动后 |
| `05-prompt-mira.png` / `06-dialogue-mira.png` | 交互提示 / 米拉对话（头像+名牌+打字机） |
| `07-monster-approach.png` / `08-combat-slash.png` / `09-combat-after.png` | 魔物接近 / 挥剑弧光 / 击败后 |
| `10-fireball.png` | 火球术飞行 |
| `11-dungeon.png` / `11b-ruins.png` | 腐朽地牢入口 / 西北遗迹与艾拉 |
| `12-dialogue-aila.png` / `13-ruins-after-aila.png` | 艾拉对话 / 主线完成后 |
| `14-panel-bag.png` / `15-panel-skills.png` / `16-panel-equip.png` | 行囊三页签 |
| `17-pause.png` / `18-help.png` | 暂停菜单 / 操作说明 |
| `19-portal-night.png` / `20-plaza-night.png` / `21-plaza-day.png` | 传送门夜景 / 广场夜景 / 白天对照 |
| `22-glitch-rift.png` / `23-glitch-rift-2.png` | 世界边缘裂隙故障特效 |
| `24-dialogue-rosa.png` | 酒馆老板娘对话 |
| `25-herb-garden.png` / `25b-herb-collected.png` | 药草园与采集 |
| `26-levelup.png` | Lv.2 升级后 HUD |
| `preview-*.png` | 精灵表 / 头像 / 图标 / 面板 / 地块逐帧预览 |
| `playtest-report.json` / `playtest-summary.json` | 机器可读报告 |

## 2026-12-20 · Round 4 — 审查清单优化（optimize，对应 review/player_trial #1）

输入：`player_trial` 普通玩家试玩报告 #1（高 1 / 中 8 / 低 10，无阻断）+ `review` 优先级清单（含 3 处校正：任务点与「!」已有、满血喝药已有提示、托姆头像非红帽）。

### 改动文件与对应清单条目

| 文件 | 改动 | 清单条目 / 理由 |
|---|---|---|
| `src/audio.ts`（新增） | WebAudio 程序化合成：16 种 8-bit 音效 + A 小调五声 16 步循环 BGM；首次手势解锁；总开关持久化 `localStorage['pixel-isekai-audio']`；无外部音频文件 | **M1** 全程无声（不引入外部素材/网络请求，保持原创与稳定） |
| `src/main.ts` | `keydown` / `pointerdown` 首次手势调用 `game.unlockAudio()` | **M1** 浏览器自动播放策略下可靠解锁 |
| `src/game.ts` | 阶段 0-4 全有任务目标（1 动态指向最近存活魔物；4 指向最近边缘裂隙，触碰后清除）；主线完成横幅 4.5s；裂隙按阶段门控（<3 暗示 / =3 指路 / =4 首次终章 / 再次余韵）；靠近关键地点名称浮层；`regionName()`；小地图/暂停显示区域名 | **H1 / M6 / M7 / M8（关联）/ L2** 长距离跑图指引与节奏 |
| `src/game.ts` | 火球/挥剑冷却飘字 + 0.16s/0.18s 输入缓冲 | **M3** 冷却期连按 K 不再静默吞键 |
| `src/game.ts` | 新增 `shop` 状态：巴洛/莉莉交易（10 金币买药水；凝胶 +4 / 哥布林耳 +6 / 月光草 +5；金币不足/无素材有提示）；背包页 `R` 阅读旧卷轴（下一章预告）；铁匠熔炉/罗兰台词不再空承诺 | **M4** 金币/材料/旧卷轴闭环 + 台词一致性 |
| `src/game.ts` | 暂停菜单 4 项（含音效开关）+ 返回标题二次确认（默认取消）；`pauseConfirm` 状态 | **M5** 防止误触清空进度（仍不引入存档，见 spec §9） |
| `src/game.ts` | 装备真实生效：短剑 +2（挥剑 6 起）、斗篷 +10（HP 110）、护符 +0.4/s（2.0/s）、新增靴子槽 +10% 移动/疾行；属性栏/技能页/HUD 同步；背包只列已拥有物品；完成态「累计击杀」 | **M8 / L10** 消除装备页自相矛盾与占格 |
| `src/game.ts` | 怪物 HP 14/24（配合挥剑 6 保持 3/4 刀节奏）；Lv.2 被动「星辉护体」（受击无敌 +0.3s）；对话结束 2s 免战缓冲；对话中 Esc 仅补全本句；昼夜 8s→14s/小时；夜间魔物暖色轮廓光 + 提亮 | **L4 / L6 / L7 / L8 / L9** 夜间可读性、主线白天占比、地牢门口贴脸、Esc 误跳、战斗张力 |
| `src/game.ts` | 底部按键条 10s 后淡出、任意操作键重新显示 4s；`hintBarT` 记录 | **L5** 对比度与不长期占屏 |
| `src/ui.ts` | 小地图标题改用区域名；任务点 4→6px 脉冲（不熄灭）+ 黑描边 + 白高光；`drawQuestGuide`（屏幕内下指箭头 + 距离 / 边缘旋转箭头 + 「任务目标 N 格」）；`drawShopPanel`；`drawBanner`；底栏深色底条 + 金色顶线且仅 play 显示；对话框提示加 Esc 说明；标题副标题加「画面右缘 = 未加载区域 · 480×270」、键位条补 H 药水；行囊 4 技能 / 4 装备（已装备标记）/ 属性栏 / 卷轴提示；暂停 4 项 + 确认框 + 区域名 + 音效状态；操作说明更新 | **H1 / M2 / M4 / M5 / M7 / M8 / L2 / L3 / L5 / L10** |
| `src/world.ts` | 米拉/巴洛/莉莉改用独立头像索引 8/9/10 | **L1** 头像辨识度 |
| `scripts/generate-assets.mjs` | 头像表 8→16 格（4×4）：新增米拉（蓝帽金羽无胡）、巴洛（绿帽有胡）、莉莉（红帽米色羽）、地牢石拱、古代石碑、边缘裂隙棋盘格、公会盾徽、月影池塘双月；帽子羽饰颜色可配置、胡子改为可选 | **L1** 消除白方块占位共用；重新生成 `public/assets/ui/portraits.png`（160×160）与预览 |
| `scripts/playtest.mjs` | 新增验证与截图：开局箭头、阶段 0 裂隙门控、屏幕内目标标记、对话 Esc 守卫、火球冷却飘字、旧卷轴阅读、行商交易、音效开关、返回标题确认、区域名、夜间魔物、裂隙终章与重复交互不重复；`state()` 增加 region/guide/floaters/audio/pauseConfirm | 验证纪律：每轮 typecheck/build/playtest + 截图目视 |
| `docs/design/game-spec.md` / `docs/art/asset-manifest.md` / `docs/project/assumptions.md` / `docs/design/world-bible.md` / `README.md` | 同步数值、按键、UI 规格、音频与交易、头像索引、任务钩子、决策记录 | 文档与实现对齐 |

### 设计取舍说明
- **M5 存档**：本轮按清单最小方案只做二次确认，不引入 localStorage 存档（保持每轮稳定；spec §9 仍列为非目标）。
- **M8 装备**：采用方案 (a) 真实生效，而非改成无加成描述；同步调整史莱姆/哥布林 HP 为 14/24，维持 3/4 刀击杀节奏。
- **L6 昼夜**：采用放慢方案（14s/小时，约 5.6 分钟/天），开局 20:00 仍保留夜景展示。
- **L8 战斗张力**：保留友好复活与零进度惩罚；通过魔物 HP 上调、Lv.2 被动、受击击退/硬直与夜间轮廓可读性提升张力。
- **H1 不做全屏地图**：用小地图脉冲点 + 屏幕内/边缘金色箭头 + 距离 + 地点名称浮层 + 区域名，避免新增交互层与美术风险。

### 验证（全部实际执行）
- `pnpm assets` → `assets generated: 9 sprite sheets, tileset 128x64 , portraits 160x160 , icons 128x32`，退出 0；`.shots/preview-portraits.png` 目视 16 格均独立可辨。
- `pnpm typecheck` → 通过（0 error）。
- `pnpm build` → 通过：`dist/assets/index-Pw23EILu.js 104.70 kB (gzip 38.70 kB)`。
- `node scripts/playtest.mjs http://localhost:5184` → 退出 0；`failed: null`；`consoleErrors: []`；`pageErrors: []`。
  - 状态证据（`.shots/playtest-report.json`）：
    - 音频：`ctxState=running`，`musicOn=true`，BGM 步进正常；暂停菜单切换 `audioOff=false → audioOn=true`。
    - 阶段 0 裂隙：`stage=0, edgeTouched=0, region=世界边缘`（不触发终章）。
    - 对话 Esc：`mode=dialogue, stage=0`（只补全本句，不跳段）。
    - 火球冷却：第二次按 K 时 `castCd=0.25`，飘字含「火球冷却中」。
    - 主线：米拉 → 3 杀 → 地牢 → 艾拉（stage 4，旧卷轴 +1，横幅可见）→ 首次裂隙 `edgeTouched=1, region=世界边缘` → 再次交互 `edgeTouched` 仍为 1。
    - 旧卷轴：背包按 R → `mode=dialogue, speaker=旧卷轴`。
    - 行商：金币 12→2 买药水（药水 2→3）→ 卖凝胶 +4（金币 6，凝胶 1→0）→ Esc 回到 play。
    - 返回标题确认：`pauseConfirm=0`，Enter 取消后回到 `mode=pause, pauseConfirm=null`。
    - 战斗/药水/升级：挥剑 -6、火球 -7；药水 50→90（3→2）；Lv.2 后 HP 上限 125、MP 上限 35。
- 截图目视（`.shots/`）：`02-title.png`、`03-plaza-start.png`、`04b-early-rift.png`、`05-prompt-mira.png`、`06-dialogue-mira.png`、`06b-after-mira-guide.png`、`06c-guide-onscreen.png`、`07-monster-approach.png`、`08-combat-slash.png`、`10b-fireball-cooldown.png`、`11-dungeon.png`、`12-dialogue-aila.png`、`13-ruins-after-aila.png`、`14-panel-bag.png`、`14b-scroll-read.png`、`15-panel-skills.png`、`16-panel-equip.png`、`16b-shop.png`、`16c-shop-after.png`、`17-pause.png`、`17b-pause-confirm.png`、`18-help.png`、`20-plaza-night.png`、`20b-night-monster.png`、`22-rift-ending-dialogue.png`、`preview-portraits.png`。
  - 确认：对话/行囊/暂停/操作说明/交易下不再露出底部键条半行字；标题键位条含 H 药水且「画面右缘 = 未加载区域 · 480×270」清晰；行囊/装备/技能三页不拥挤；商店口头禅与金币不重叠；主线完成横幅不与被指引箭头相撞；夜间魔物轮廓明显；未发现任何现代都市/GTA 元素。

## 2026-12-20 · Round 5 — 回归验证（verify）

- 验证链（均实际执行）：
  - `pnpm typecheck` → 通过（`tsc --noEmit`，0 error）。
  - lint → 未配置（`package.json` 无 lint 脚本，仓库无 eslint/prettier/biome 配置），N/A，非阻塞。
  - `pnpm build` → 通过：`dist/assets/index-Pw23EILu.js` 104.70 kB（gzip 38.70 kB），与 optimize 报告一致。
  - `node scripts/playtest.mjs http://localhost:5184`（复用现有 5184 实例）→ 退出 0，`.shots/playtest-report.json` 无 `failed` 字段，`consoleErrors=[]`、`pageErrors=[]`（控制台零错误），28 个步骤全部到达。
  - 目视截图（20:56–20:57 重新生成）：标题、开局箭头、阶段 0 裂隙门控、米拉对话/指引、挥剑、火球冷却、地牢、遗迹+艾拉、行囊三页签、旧卷轴、商店、暂停/确认、操作说明、夜景与夜间魔物、裂隙终章、药草园、升级、头像预览。确认无遮挡溢出、无现代都市/GTA 元素。
- 结论：**APPROVED**，无阻断/高严重度遗留。
- 非阻塞观察（未要求本轮修复）：
  1. `18-help.png` 中 E 行「行商处打开交易」右侧紧贴面板金边（未越出面板）。
  2. `14b-scroll-read.png`、`25-herb-garden.png` 中居中 toast 会被底部对话框/交互框部分遮住（关键信息不受影响，低优先级）。
  3. `16b-shop.png` 显示「现有 ×0」为脚本在截图后才注入凝胶的测试顺序问题，非游戏缺陷。
  4. `.shots/99-failure.png` 为 19:00 旧运行残留，本次运行未生成新的失败截图。
- 本节点未修改代码，未提交/push，未重启/停止任何进程。

## 2026-12-20 · Round 6 — 普通玩家复验（player_replay）

- 验证链（按顺序）：
  1. `pnpm typecheck` → `tsc --noEmit` 退出码 0，0 error。
  2. lint → 无脚本/配置，`pnpm run lint` 返回 `ERR_PNPM_NO_SCRIPT Missing script: lint`，判定 N/A。
  3. `pnpm exec vite build --outDir .shots/player2-dist --emptyOutDir` → 退出 0，产物 `index-Pw23EILu.js` 104.70 kB（gzip 38.70 kB）、`index-CwXIppZK.css` 0.63 kB，与现有 `dist` 哈希一致；为遵守只写 `.shots` 的约束未改动 `dist/`。
  4. `node scripts/playtest.mjs http://localhost:5184` → 退出 0，`failed=null`，`consoleErrors=[]`，`pageErrors=[]`，28 步全部到达。
- 独立复验：headless Chrome（Playwright-core），1280×720，DSF=1，全新上下文 A/B/C；只依据 README 与游戏内提示（未读 `src`）；长距离/时钟用 `debugWarp/debugClock` 加速，开始/移动/交互/战斗/面板/商店/暂停/受击/死亡均为真实按键或点击；两路开始方式（Enter 与点击）均验证。
- 结果：`consoleErrors=[]`、`pageErrors=[]`、`requestFailures=[]`；报告 `.shots/player2-report.json`、`.shots/player2-followup-report.json`；共写入 `.shots/player2-*.png` 81 张（含 crop/zoom/hires）。
- 对照 #1 与 review/optimize 清单逐项核对（结论 **APPROVED**，无阻断、无高严重度遗留）：
  - H1/M6 已修复：金色箭头显示目标距离（阶段 0/1/2/3/4 实测 14/19/35/71/26 格），小地图金点脉冲与区域名，地点浮层与 NPC 名称可辨。
  - M1 已修复：WebAudio 解锁 `running`、BGM 步进正常、暂停菜单音效开关可关可开（headless 无法评价听感）。
  - M2/L5 已修复：底栏为深色底条，静置约 10s 后隐藏（`hintBarT` 9.53→0）、按键重现（3.85）；对话/行囊/交易/暂停/说明下不再露出半行字。
  - M3 已修复：火球冷却与缺蓝均有飘字；0.16–0.18s 输入缓冲未单独计时验证。
  - M4 已修复：行商买卖/金币不足反馈正常，旧卷轴 R 可读并有下一章预告；仅直接验证莉莉，巴洛未单独体验；凝胶/哥布林耳因库存为 0 只验证了空库存提示。
  - M5 已修复：返回标题二次确认（默认取消，Enter 取消后回暂停，Esc 继续游戏）。
  - M7 已修复：阶段 0 裂隙只给暗示且 `edgeTouched=0`；阶段 4 首次触发终章（`edgeTouched=1`），重复交互只给余韵；主线完成横幅正常。
  - M8/L10 已修复：4 槽已装备；挥剑 6、魔力恢复 2.0/s、HP 110、Lv.2 后 125/35，与属性栏一致；背包只列已拥有物品；完成态显示累计击杀。
  - L1/L2/L3/L4/L6/L9 已修复：头像独立可辨、区域名随位置切换、标题未加载说明与 H 药水、夜间魔物清晰、约 14s/小时（20:03→21:21 约 10 分钟）、对话 Esc 只补全本句。
  - L7（对话后 2s 免战）与 L8（击退等战斗张力）仅间接观察，未单独量化，未见异常。
- 复验主观结论：跑图焦虑明显下降（箭头 + 距离 + 区域名 + 地点浮层）；疾行实测快约 57%；史莱姆 14HP 约 3 刀；冷却/缺蓝/满血喝药/交易均有明确提示，不再静默吞键；整体体验评分明显提升。
- 复验发现的剩余问题（均低优先级、非阻塞）：
  1. 操作说明 E 行右侧「行商处打开交易」紧贴面板金边，留白不足；截图 `.shots/player2-23-help.png`、`.shots/player2-zoom-23-help.png`、`.shots/player2-hires-help-right.png`。
  2. 行囊背包页按 R 读完旧卷轴后直接退出行囊回到探索（与面板「B / Esc 关闭」提示略有出入）；截图 `.shots/player2-18-scroll-read.png`、`.shots/player2-17-panel-bag.png`。
  3. 无本地存档（返回标题确认后仍清空本轮）；地牢/传送门/遗迹只有入口、无内部场景；无触屏/手柄；截图 `.shots/player2-25-return-title-confirm.png`、`.shots/player2-12-dungeon-entrance.png`、`.shots/player2-26-rift-prompt.png`。
  4. 阶段 3 去西北遗迹仍需实跑约 71 格（有箭头/距离/区域名指路，无传送或全屏地图，已从高严重度降为可接受摩擦）。
- 题材与边界：全部截图为剑与魔法异世界，未见汽车、警车、通缉星、道路中线、电台、霓虹或现代街区等现代都市/GTA 元素，硬约束通过；未改源码、未 commit/push、未重启/停止 CAH daemon、未 kill 任何进程，复用现有 5184 预览服务。

## 2026-12-20 · Round 7 — 交付收尾与文档更新（本节点）

- 文档修复与同步：
  - `docs/design/game-spec.md`：修复 §5 残留的合并标记（`======>>> REPLACE` / `<<<<<<< SEARCH` / `=======`）与重复的旧版 §5.1/§5.2（HP 100、史莱姆 HP 12、哥布林 HP 22、魔力恢复 1.6/s），恢复为单一新版 §5.1/§5.2；§4 挥剑伤害 4→6（基础 4 + 学徒短剑 +2）；§5.4 可调查物件 14→13（西/北裂隙各计 1 个）。
  - `docs/design/world-bible.md`：魔力自然恢复由「1.6/s」更正为「基础 1.6/s，装备星辉护符后 2.0/s」。
  - `README.md`：头像 8→16（4×4 格），补充音效/BGM 由 WebAudio 实时合成、无外部音频文件。
  - `docs/art/asset-manifest.md`：补充 `.shots/player1-*.png`、`.shots/player2-*.png` 与两份玩家报告路径，标注 `99-failure.png` 为旧残留。
  - `docs/project/task-plan.md`：新增 Round 5–7 状态，记录 Round 5/6 的观察结果。
  - `docs/project/progress-log.md`：新增 Round 5（verify）、Round 6（player_replay）、Round 7（交付收尾）并更新已知问题。
- 本节点实际重跑验证（2026-12-20 21:20–21:21，工作目录 `/Users/mizy/projects/pixel-isekai`）：
  - `pnpm typecheck` → 退出 0，0 error。
  - `pnpm build` → 退出 0，`dist/index.html 0.92 kB`、`dist/assets/index-CwXIppZK.css 0.63 kB`、`dist/assets/index-Pw23EILu.js 104.70 kB（gzip 38.70 kB）`，built in 283ms。
  - `node scripts/playtest.mjs http://localhost:5184` → 退出 0；`.shots/playtest-report.json`：`failed=null`、`consoleErrors=[]`、`pageErrors=[]`、28 步（title → started-by-click → audio → move → early-rift-gating → near-mira → dialogue-mira → dialogue-esc-guard → after-mira → guide-onscreen → combat-slime → fireball-cooldown-feedback → fireball-hit-check → after-fireball → after-grind → after-dungeon → after-aila → scroll-read → panel → shop → pause-audio-confirm → after-pause → after-rift → rift-repeat → after-rosa → after-herb → potion → levelup）。
  - `pnpm run lint` → `ERR_PNPM_NO_SCRIPT Missing script: lint`（无 lint 脚本/配置，N/A）。
- 交付证据路径：
  - 优化前试玩 #1：`.shots/player1-*.png`（197 张）+ `.shots/player1-*` 脚本/报告。
  - 优化后复验：`.shots/player2-*.png`（81 张）+ `.shots/player2-report.json`、`.shots/player2-followup-report.json`。
  - 仓库试玩脚本：`.shots/playtest-report.json` + `.shots/*.png`（本节点 21:21 重新生成）。
- 边界核对：所有写入仅限 `/Users/mizy/projects/pixel-isekai`（文档、`dist/` 重新构建、`.shots/`）；该目录非 git 仓库，未 commit/push；未重启或停止 CAH daemon / 任何常驻进程；复用现有 5184 预览服务；题材仍为剑与魔法异世界（player2 全流程截图 + 本节点对 `src/`、`index.html`、`README.md` 检索禁用词，仅命中一条注释「无任何现代路面中线」）。
- 未验证/未覆盖项（如实标注）：音频主观听感（headless 无法评价）；0.16–0.18s 输入缓冲未单独计时；巴洛交易与凝胶/哥布林耳实际售卖（复验仅验证莉莉与空库存提示）；对话后 2s 免战、击退等战斗张力未单独量化；14 位 NPC 未逐一对话；触屏/手柄/窗口缩放未测试。

## 已知问题与下一步

- 无本地存档；「返回标题」有二次确认后仍会重置本轮。
- 地牢内部、传送门目的地未实现（仅入口与设定钩子）。
- 行囊内物品/装备不可点击切换或使用（药水用 H，旧卷轴用 R，交易用数字键）；读完旧卷轴直接退出行囊回到探索（与「B / Esc 关闭」提示略有出入）。
- 操作说明 E 行右侧文字紧贴面板金边（留白不足，未越界）。
- 阶段 3 去西北遗迹仍需实跑约 71 格（有箭头/距离/区域名，无全屏地图/传送）。
- 怪物之间无互相碰撞；战斗仍为轻量动作（未加精英/Boss）。
- 触屏/手柄未支持；8px 小字号在 2× 缩放下仍偏小（本轮未扩大整体字号以免破坏布局，关键引导已改用箭头/浮层/脉冲标记）。
- 预览服务器由 `pnpm preview --port 5184` 启动（后台进程 `20261220T105243810Z-6828cf`，pid 21312），仅用于验证；未执行任何 kill/停止操作。`dist/` 已于 21:20 重建，产物哈希未变。
- 下一步（按建议优先级）：localStorage 存档与「继续游戏」→ 地牢内部/Boss 与下一章 → 行囊交互与读卷轴返回行囊 → 操作说明留白与 toast 层级 → M 键全屏地图/阶段 3 传送 → 移动端触控与字号优化 → 更多音效变体与区域 BGM。

## 2026-12-21 更名《像素尽头》（Pixel's End）

- 正式游戏名由《转生剑与魔法异世界 / Pixel Isekai》改为《像素尽头 / Pixel's End》：短、好记，呼应「画面右缘 = 未加载区域」的设定钩子。
- 改动：`src/config.ts` TITLE、`src/ui.ts` 标题画面英文副标、`index.html` title/description、`src/main.ts` 注释、`README.md`、`docs/design/game-spec.md`、`docs/project/assumptions.md`、`docs/design/world-bible.md`。
- 仓库名、在线地址 `https://mizy.github.io/pixel-isekai/`、包名 `pixel-isekai` 保持不变，避免已有链接失效。

## 2026-12-21 · v1.0 Round 8 — 五幕主线、觉醒/据点/夜潮、地牢 Boss、终章与存档（完成）

### 改动文件

| 文件 | 改动 |
|---|---|
| `src/strongholds.ts`（新增） | 4 处墨锚据点定义（camp/pond/ruins/gate，位置/守卫/说明）、落墨 8 墨、加固 20 金币 + 4 墨、修补 10 金币、稳定度上限 3/5、产出间隔 2 游戏小时与数量、夜潮时段 `[21,23,1,3]`、60 秒窗口、压制半径 118px |
| `src/save.ts`（新增） | SaveData v1（含序章标记、阶段、觉醒度/经验/技能点/技能、装备、背包、金币/墨、据点/稳定度/锚点等级/产出计时、夜潮、天数时间、Boss/通关/后日谈、坐标、事件 flags）；`normalizeSave` 容错规范化、`parseSaveJson`、3 槽位读写/删除/最近槽位、摘要与时长格式化 |
| `src/prologue.ts`（新增） | 第一幕 · 现代《没画完的稿》：出租屋房间（窗/床/手机/书桌/屏幕里的像素画/台灯/时钟/城市夜景）、可走动现代主角、手机/窗/画布 3 处交互（可点击物件）、画布自绘一笔 + 蓝斗篷小人移动、触碰屏幕 → 480×270 故障转场、开场章节卡、跳过按钮；导出 `drawModernInset` 供终章闪回 |
| `src/dungeon.ts`（新增） | 地牢内部 32×20 格（512×320）：入口大厅/囚牢回廊/王座石室 + 两段石廊；程序化石板/墙体/火把/铁链/骸骨/石柱/符文圈/王座台阶/石阶；13 个动态火光；碰撞查询；7 只小怪出生点与 Boss 位 |
| `src/ui-extra.ts`（新增） | `drawSlotsPanel`（新游戏/存档管理、槽位卡、摘要、读取/删除、导出/导入/返回、二次确认）、`drawAnchorPanel`（落墨/加固/修补/补给、稳定度点、守卫状态）、`drawEndingScreen`（第 0 笔标题、定稿小景、通关统计、NEXT CANVAS、制作名单、双按钮）、`drawDungeonHud`（Boss 血条三阶段刻度/区域房间/提示/按键条）、`drawDungeonDeadOverlay` |
| `src/types.ts` | MonsterKind 增加 eraser/goblin_king；Monster 增加 role/strongholdId/stunT/inkDrop/Boss 状态；InteractKind 增加 anchor；PickupKind 增加 ink；Projectile 增加 owner/dmg/kind |
| `src/assets.ts` | 新增 `drawMonsterSprite`：史莱姆/哥布林走精灵表（夜光轮廓），擦除团（白灰橡皮 + 品红/青故障拖尾）与哥布林王（哥布林 2× + 猩红披风 + 金冠 + 蓄力闪红）运行时程序化绘制；定身星星 |
| `src/game.ts` | 状态机新增 prologue/slots/anchor/ending；标题菜单（继续/新游戏/存档管理）、槽位面板与二次确认、导出下载/导入文件校验、自动保存（关键事件 + 9s 定时）、返回标题保留进度；序章流程与存档标记；9 阶段主线 + 新指引目标；觉醒度=等级、升级 +1 技能点、5 技能加点（真实生效）、L 像素改写（屏障/定身/清弹道/Boss 打断）；墨资源；墨锚面板与落墨/加固/修补/补给；据点压制/产出/失守重占；夜潮调度/擦除团 AI/守夜结算/离线不结算；地牢进出/小怪/Boss 三阶段 AI/调亡复活/重复挑战；第一页定稿演出、终章闪回与通关画面、后日谈；首次击杀 17s 逐块拼合刷新 + 主角心声 + 镇民 toast；首次死亡心声；12 位 NPC 分阶段/后日谈台词；HUD 地盘面板/据点与夜潮小地图标记/墨锚渲染/拼合与复活特效/心声气泡/定稿后喷泉金光/传送门 NEXT CANVAS 字样；地牢渲染与 Boss 预警；`debug*` 测试入口 |
| `src/ui.ts` | 标题二级菜单（继续游戏/新游戏/存档管理 + 子说明）、副标题改为「掉进一幅没画完的画，成了画里的墨」、说明条更新；HUD 觉醒牌 + 地盘面板（据点/墨/守夜/夜潮倒计时/稳定度，红警）；小地图/任务追踪；底栏含 L 改写；行囊技能页 5 技能（选择框/等级点/技能点/加点提示/锁定原因）、背包 8 项（程序化墨滴图标）、提示行；操作说明 10 行（键盘/触屏两版）；暂停确认文案改为「当前进度已自动保存」；新增 `drawBar`/`drawInkIcon`/`drawItemIcon` 导出与 `TITLE_UI/SLOTS_UI/ANCHOR_UI/ENDING_UI` 热区常量 |
| `src/world.ts` | 对 4 处墨锚 `ensureOpen(2.4)`，清空周边树木/断柱/栅栏并解除碰撞，保证守卫与玩家可达 |
| `src/main.ts` | `pagehide` / `beforeunload` / `visibilitychange(hidden)` 自动存档 |
| `src/touch.ts`、`src/style.css` | 新增第 7 个触屏按钮「改写」（`rewrite`，控件容器 190→214px），原有 6 键与摇杆不变 |
| `src/config.ts` | `VERSION = 'v1.0.0'` |
| `package.json`、`index.html` | version `1.0.0`；description 更新为 v1.0 |
| `scripts/playtest.mjs` | 重写为 v1.0 全流程试玩（见 Round 10） |

### 关键设计 / 数值
- 主线：0 米拉 → 1 清剿 3 只（+20 金币 +10 墨）→ 2 地牢入口 → 3 艾拉（旧卷轴/6 墨/1 技能点/解锁像素改写）→ 4 落墨 ≥2 处（首次 +1 技能点）→ 5 守住 1 次夜潮 → 6 击败哥布林王（门控：≥2 据点 + ≥1 守夜）→ 7 世界边缘终章 → 8 后日谈。
- 墨：史莱姆 1 / 哥布林 2 / 守卫 3 / 擦除团 1 / 委托 10 / 艾拉 6 / 守夜 2–4 / Boss 20；消耗：落墨 8、加固 4（+20 金币）。产出每 2 游戏小时：1 级 +2 墨 +4 金币 / 2 级 +4 墨 +6 金币。
- 技能：基础斩击/火球/星辉护体/疾风步/像素改写各 0–3 级；像素改写 6 MP、冷却 6s、屏障 4s、定身 2.2s（Boss 0.9s + 打断）。
- 夜潮：每夜 21/23/01/03 时轮换一处已占据点，60 秒，3 只（加固 2 只）擦除团；每波最多 -1 稳定度；守住恢复 +1/回满并奖励；结算时稳定度归零才判失守（可重占；不丢觉醒度/装备/主线）。
- Boss：260 HP、第 1/2/3 阶段（>66% / ≤66% / ≤33%）、重砸 15–18、弹幕 8×8–12、亲卫 20HP、冲锋 14；奖励 +60 金币 +20 墨 +2 药水 +王冠。
- 存档：3 槽位 JSON v1，关键事件 + 9s 定时 + 切后台自动保存；地牢内存档记录入口坐标；进行中的夜潮保存剩余时间/波次（读档重建擦除团，不结算离线时间）。

### 实施中发现并修正的问题（全部为真实执行发现）
1. 编辑脚本时混入多余分隔行导致 `tsc` 报 TS1185/TS1005 → 清理。
2. `gainExp` 误写 `p.skillPoints`（应为 `this.skillPoints`）、`capturedStrongholds() === 0`（应为 `.length`）、`drawText` 未加 `UI.`、`prologue.ts` 重复 `fy` 变量、`save.ts` 未使用导入 → `pnpm typecheck` 全部修复。
3. 夜潮擦除团初始 `attackCd=0` 会在 2 秒内啃到墨锚并可能在稳定度 1 时瞬判失守 → 初始攻击延迟 3.4s，并把「归零失守」推迟到夜潮结算（守住可恢复）。
4. 通关画面制作名单与按钮轻微重叠（2px）→ 文字上移、按钮 `btnY 222→226`，截图复核正常。

## 2026-12-21 · v1.0 Round 9–10 — 试玩脚本、迭代修复与验证（完成）

### 试玩脚本（`scripts/playtest.mjs`，重写）
- 真实键鼠：标题菜单点击、槽位面板 Enter、序章走动/交互/点击物件/跳过、米拉对话、J 挥剑、K 火球、B/Tab 行囊、1/2/3 切页、W/S+Enter 加点、L 像素改写、E 落墨/进入地牢、1/2/3 锚点面板、暂停与操作说明与音效开关、返回标题确认、商店 1/2、H 药水、E 采药、存档槽位点击/键盘、导出 JSON 下载、删除二次确认、终章裂隙、通关画面 Enter、后日谈对话、触屏上下文点击。
- 测试辅助（仅跑图/构造场景）：`debugWarp`、`debugSetDayHour`、`debugSetPlayerHp`、`debugBossHp`、`debugTideNow/debugResolveTide`、`debugTalk/debugObject`、地牢内直接放置玩家；缩短首个魔物重生为 1.35s 以观察拼合动画。
- 脚本迭代中修正的用例问题（非游戏缺陷）：`attackLoop` 越杀超过 1 只 → 新增 `attackOne`；火球弹道在 160ms 内已命中导致计数为 0 → 改验 MP + 目标掉血；技能页默认已选中第 0 行，去掉多余的 W；像素改写 MP 阈值考虑自然恢复（-5）；暂停确认同时支持 A/D 后测试用 D 切换；`state().slots` 是 SlotsView 需取 `.slots[1]`；触屏上下文与桌面页同浏览器争用导致 `goto` 超时 → 先关闭桌面页再开触屏上下文。

### 实际执行的验证（2026-12-21）
- `pnpm typecheck` → 退出 0，0 error。
- `pnpm build` → 退出 0；`dist/index.html 1.13 kB`、`dist/assets/index--YzdIipk.css 2.82 kB`、`dist/assets/index-gdWllbPE.js 232.72 kB（gzip 81.63 kB）`。
- `node scripts/playtest.mjs http://localhost:5184`（复用已有 5184 预览服务，未 kill 任何进程）→ 退出 0；`failed=null`；**98 项检查全部 ok**；`consoleErrors=[]`；`pageErrors=[]`；51 张截图；报告 `.shots/playtest-v1-report.json`。
  - 步骤：title → new-game-prologue → prologue-watched → after-mira → after-grind → after-dungeon-entrance → after-aila → skill-allocated → rewrite-tested → strongholds-captured → reloaded → tide-defended → tide-fail-path → dungeon-cleared-partly → boss-defeated → old-features → export-download → slot-io → epilogue → final；另含触屏上下文检查。
  - 关键状态（报告 `finalSaveSummary`）：`prologueSeen=true, prologueMode='watched', stage=8, epilogue=true, endingSeen=true, bossDefeated=true, firstPageFinalized=true, captured=[pond,camp], anchorLevel 2, skills.slash=1, 守夜成功 1 / 失守 1, 墨/金币/王冠/玩家坐标均入档`。
  - 导出样例：`.verify/exported-save-slot1.json`（真实下载事件）。
- 独立触屏检查（`.verify/touch-check.mjs`，844×390 DSF2 hasTouch）：加载 799ms；`touchMode=true`；7 个按钮（bag/pause/attack/cast/rewrite/interact/potion）；摇杆存在；`touchKeys('rewrite')=['l']`；点击 新游戏 → 槽位「开始」→ 序章 → 点击右上角跳过 → `mode=play, prologueMode='skipped'`；错误 0。截图 `.shots/v1-touch-title.png`、`.shots/v1-touch-play.png`。
- 补充验证（`.verify/extra-check.mjs`，真实页面流程 + 少量 debug 构造）：**首次死亡** `damagePlayer(50)` → `mode='dead'` → 2s 后在喷泉旁 `(616,728)` 满血复活、`firstDeathSeen=true`、心声「一格一格……我又拼回来了。」、`reviveFxT=1.3→0.42`（截图 `v1-52/53-first-death-*.png`）；**夜潮离线不结算**：落墨月影池塘岸并触发夜潮（59.1s、3 擦除团、稳定度 3）→ 保存 → 关闭页面 3.5s → 重新打开「继续游戏」→ 夜潮仍 active、剩余 58.4s（离线 3.5s 未计入，仅关闭前/重开后的在线时间）、3 只擦除团重建、稳定度仍 3；继续在线 5s 后剩余 53.3s（计时继续）并出现一次墨锚受损（稳定度 2）（截图 `v1-54-tide-resumed.png`）；`deathOk=true, offlineOk=true, errors=[]`。
- `pnpm run lint` → 未配置（`ERR_PNPM_NO_SCRIPT Missing script: lint`，N/A）。

### 截图目视复核（`.shots/v1-*.png`）
- 标题（无存档/有存档）、槽位选择、存档管理、导入失败/成功、删除确认、序章房间/画布/转场巨字、晨星镇 HUD（地盘面板）、米拉对话、战斗、拼合/心声、火球、艾拉、技能页（加点前后）、像素改写屏障、墨锚面板（未落墨/已占领/加固/补给）、两据点横幅、夜潮警示与守住、地牢入口/战斗、Boss 血条/阶段 2/3/定稿、行囊背包（含墨/王冠）/装备、商店、暂停/操作说明/确认、终章闪回插图、通关画面、后日谈、传送门 NEXT CANVAS、触屏标题/游戏。
- 确认：无面板越界或文字被裁切；通关画面排版已修正；夜潮 HUD 红色提示与红圈警示清晰；无现代都市元素进入像素世界（现代画面仅在序章与终章闪回插图）。

## v1.0 最终已知限制（如实记录）

- 30–60 分钟通关时长按系统节奏估算 + 脚本化实测流程推演，未做真人计时；Boss/夜潮数值保守，可能对熟练玩家偏轻松。
- 自动试玩大量使用 `debugWarp`/时钟/血量辅助，真实长距离跑图体感（阶段 3→4、跨图守夜）未由真人从头到尾计时；夜潮失败路径用逻辑注入（`debugTideNow` + `debugResolveTide(false)`）验证，未让 60 秒自然超时。
- 离线不结算已通过「保存 → 关页 3.5s → 重开继续」验证（剩余 59.1s→58.4s，离线时间未计入、擦除团重建、稳定度不变）；未等待完整 60 秒夜潮自然超时，失败路径仍以逻辑注入（`debugResolveTide(false)`）验证。
- 触屏仅验证控件挂载、点击标题/槽位/跳过与 `touchKeys` 映射；真机手感、竖屏布局与多点触控未评估。
- 音频仅验证基础播放/开关（headless 无法评价听感）；无手柄；无多语言；无云存档。
- 「下一页」仅预告钩子；后日谈为同一地图上的自由循环，无新地图/新装备。
- 行囊物品仍不可点击使用（H 药水 / R 卷轴）；装备固定 4 槽。
- 本次仅修改仓库内文件并运行验证；未 commit/push，未停止/重启任何常驻进程（复用 5184 预览服务）。

## 2026-12-22 · v1.2 — 第一幕现代幕重做 + 落镇置办行头 + 因果口径修订 + 存档 v2

### 需求与改动
- **第一幕 · 现代《没画完的稿》**：豆包 Seedream 5.0 Flash 生成 1920×1080 key art（凌晨两点出租画室：暖灯/冷蓝雨夜城市/显示器里没画完的像素草稿/数位板/速写本/咖啡罐/泡面/缴费单/便签/亮屏手机/椅背灰橙冲锋衣），sips 裁出 `phone.png`(512)/`canvas.png`(611×640)/`window.png`(896×640)。`src/prologue.ts` 改为高清插画 + 4 热点（手机消息/画桌便签/窗外/画布·屏幕）描边铭牌 + 手机·画布对话右上特写 + 清晰文字层；缺图仍回退旧程序化出租屋。保留 S / 右上角跳过，但改为先给**回放卡**（`phase='recap'`，补足 9 点定稿/房东/妈妈/「够用，别担心」/少年草稿/2:07 墨滴/伸手碰屏）再转场；开场/转场口径改为「取景框 480×270 · 整页画布 96×96 格（1536×1536）」。文案口语化：编辑催稿/尾款、房租、妈妈关心、便签背面「答应过自己的事，别赖」、少年草稿总差最后一笔。
- **落镇与置办行头（新开局）**：新档只有现代冲锋衣（`hero-civil` 精灵/头像/立绘），HP 60、MP 30、0 金币、0 药水、无剑、不会魔法、无护符/靴。J/K 拦截提示（手里没家伙→格伦；不会魔法→露娜）；阶段 0 靠近世界边缘被罗兰劝回；镇民/卫兵/告示板/铁匠/魔法塔/杂货摊对话重写并给出人话因果（米拉不白给饭→预支第一单 20 金币→格伦短剑 12→莉莉旧冒险装 8 刚好花完 0；露娜用星辉试纸验出主角的墨）。阶段 1 买剑/衣服/学火球顺序自由；三样齐自动进入阶段 2 回米拉接「清剿魔物 3 只」并得 1 瓶回复药试用品；阶段 3 真实清剿 3 只后领尾款 +20 金币 +10 墨。米拉在预支金被乱花时再垫缺口，防死锁；未齐行头出镇反复提醒补齐。
- **换装**：`equipment.cloak` 驱动 `adventurerOutfit()`；买下旧冒险装（-8）自动换上，地图行走表/对话头像/行囊角色立绘从 `hero-civil`（索引 16）切到 `hero`（索引 0），生命 60→70；背包与装备页记录「现代冲锋衣（已换下）」；装备页 5 行（4 槽 + 着装记录）并显示未购置来源/价格；护符/旅人靴新档不拥有（后续奖励占位），旧档保留。
- **主线 11 阶段**（`ST`）：0 醒来 → 1 置办行头 → 2 接委托 → 3 清剿 → 4 地牢入口 → 5 艾拉 → 6 落墨 2 处 → 7 守夜 1 次 → 8 地牢 Boss → 9 第 0 笔 → 10 后日谈；`questTargetPos`/`questView`/HUD/NPC 标记/门控/地牢入口/世界边缘/调试与存档 clamp 全部同步。Eila/旧卷轴/石碑/传送门/终章补全因果口径：取景框 480×270 vs 整页 96×96 格；第 0 笔=每页收笔的那一笔；两层定稿（Boss=镇子定稿/停掉重置；第 0 笔=第一页收笔/翻页）；封条渗墨+守夜+墨王/四锚共鸣；后日谈仍有夜潮是因为画布还在长、未钉住边角起毛；旧卷轴来自封条/画布褶皱；掉进画里的墨；画想活。
- **终章闭环**：裂隙闪回（数位板/手）→ 画想活 → 每页收笔=下一页第 0 笔 → 旧卷轴背面「第 0 笔：把它画完。」→ 在天亮前出租屋 **8:47** 惊醒、编辑消息「稿过了。这次没拖。」、画完的晨星镇与眨眼的蓝斗篷小人 → 通关画面（第一页收笔·翻页、NEXT CANVAS `? / 96×96 GRID · 1536×1536 / UNTITLED`、按钮「再翻开这页（留下）/ 合上这页（返回）」）→ 后日谈把这页继续养着。
- **存档 v2**：`SAVE_VERSION=2`；新字段 `equipment` 实际状态、`flags.swordBought/outfitBought/fireLearned`；`normalizeSave` 自动迁移 v1.1 旧档（阶段映射 `[0,1,2,3,4,5,6,7,8]→[0,3,4,5,6,7,8,9,10]`、旧装备/火球语义保留并置三前置 true、不要求重购），`applySave` 重算 maxHp 并静默补推进；导出恒为 v2。3 槽位、导出/导入/删除二次确认照旧。
- **美术管线**：新增 `scripts/ai-art/modern.json`、`modern-generate.mjs`（豆包串行 + 额度耗尽即停、不自动付费兜底）、`modern-build.mjs`（sips 裁切/缩放 + `modern-manifest.json`）；`characters.json` 增加 `hero-civil`（绿底、无发带无剑），`generate.mjs --only hero-civil --asset walk|faces` 生成 2048 原图，`build.mjs --only hero-civil` 输出 1152×384 精灵表（72×96/帧、32 色）与 512 头像；`package.json` 加 `ai-modern:generate/build`；`pnpm assets` 实测不改 `public/assets/ai/`（前后 sha256 全一致）。
- **文档**：重写 `README.md`、`docs/design/world-bible.md`、`docs/design/game-spec.md`；`docs/project/assumptions.md` 追加 33–42；`docs/art/asset-manifest.md` 加 §0-V12；`docs/art/ai-pipeline.md` 加 A0；本日志；版本 `package.json`/`src/config.ts` = **1.2.0**。

### 验证（2026-12-22 实跑）
- `pnpm typecheck`：通过（tsc --noEmit，无错误）。
- `pnpm build`：通过（vite 6.4.6，17 modules，dist JS ≈ 265.6 kB）。
- `pnpm assets`：exit 0；运行前后 `public/assets/ai/**` 全文件 sha256 一致（AI 角色/环境/现代幕成品未被覆盖）。
- `node scripts/playtest.mjs http://localhost:5184`：**142/142 检查通过**，exit 0，`consoleErrors=[]`、`pageErrors=[]`；67 张截图 `.shots/v12-*.png`；报告 `.shots/playtest-v12-report.json`、`.verify/v12-playtest-report.json`、`.verify/v12-exported-save-slot1.json`。
  - 覆盖：标题→新游戏/槽位→现代幕 4 热点/特写/转场（watched）→落镇（现代装/0 金币/0 药水/无剑无魔法）→J/K 拦截→罗兰/世界边缘劝回→米拉预支 20→格伦买剑（J 解锁）→莉莉买衣（0 金币/换装/冲锋衣入包）→露娜学火球（K 解锁）→米拉委托+试用药→首次击杀+17 秒刷新→3 杀尾款→地牢入口→艾拉→技能点/像素改写→2 据点→reload→夜潮守住/失败/修补/加固/补给→地牢/哥布林王三阶段/镇子定稿→行囊/卷轴/商店/暂停/帮助/音效/药水/采药→导出/非法导入/v1 旧档迁移（含阶段 0–8 映射）/合法导入/删除/读取→终章（8:47 惊醒）/通关画面/后日谈→reload→触屏 844×390（7 键含改写、点击「开始」、跳过→回放卡→落镇→对话隐藏控件）。
- 防死锁/逆序购买补充验证（`.verify/extra-v12.mjs`）：阶段 1 把 20 金币花光后找米拉 → 对话出现「米拉大姐再替你垫一次」并补回缺口 20；**先买旧冒险装（-8）再买学徒短剑（-12）** 的逆序路径通过（0 金币、cloak+sword 均 equipped、dmg 6、换装切 hero、之后学火球进阶段 2）；装备页正确列出 5 行记录；console/page errors 为空。
- 豆包额度记录：2026-12-21 23:58 CST 调用 `pnpm doubao:image` 提示今日免费额度已用完；00:00 后恢复，成功生成 modern keyart（2848×1600，1 次）与 `hero-civil` walk/faces（各 1 次，2048×2048），**未使用 CodeBuddy 付费兜底**；phone/canvas/window 由 keyart 裁切，不另耗额度。原始图仅留 `.verify/`（不入库）。

### 截图索引（节选）
- 现代幕：`.shots/v12-03-prologue-phone.png`、`04-prologue-note`、`05-prologue-window`、`06-prologue-canvas`、`07-prologue-transition`、`65-touch-prologue-recap`。
- 落镇/换装：`08-dawnstar-civil`、`10-mira-dialogue`、`11-geln-dialogue`、`12-before-outfit-civil`、`13-lily-dialogue`、`14-after-outfit-adventurer`、`15-equip-page`、`16-bag-page`、`17-luna-dialogue`、`18-mira-quest`、`19-first-combat`。
- 中后期：`23-aila-dialogue`、`28-anchor-panel`、`33-tide-alert`、`39-boss`、`43-boss-defeated-dialogue`、`47-panel-equip`、`50-help`、`58-finale-flash`、`59-ending`、`60-epilogue`、`61-portal-next`、`63-touch-title`、`66-touch-town`、`67-touch-dialogue`。

### 已知限制 / 未做项
- `hero-civil` 只有行走/表情切出的 4×4 表（攻击/施法列仍由 `build.mjs` 从行走帧派生，与其他角色一致）；无独立现代装全身立绘（角色页换装前回退 `hero-fullbody`；当前已有 512 头像 + 行走表）。
- 护符/旅人靴在新档仅为占位（未实现购买/奖励任务）；旧 v1 档保留其效果与 true 状态。
- 现代特写由 keyart 裁切，phone 画面里的聊天气泡为插画细节而非真实可读文字，关键消息文案由对话/回放卡给出。
- 历史验收脚本 `scripts/ai-art/verify-hd-shots.mjs` 仍按 v1.1 流程断言，未在 v1.2 复跑；本次以 `playtest-v12` 报告为准。

## 2026-12-22 · v1.3 真实比例地图（4×4 页 / 384×384 格）

- **尺度**：落实 `docs/design/world-scale-plan.md` 的真实比例口径：1 格 = 8m，`MAP_TILES` 96 → 384（`WORLD=6144`），一页 96×96 格、整张 4×4 页约 3.07km 见方；取景框 480×270 与第一页/翻页口径不变。
- **坐标集中**：新增 `src/places.ts`（`PLACES`：镇/广场/公会/铁匠铺/酒馆/塔/传送门/地牢/月影湖/西北遗迹/药草园/农田/森林/营地/月影河/溪流/西·北裂隙）供 `world.ts`、`game.ts`、`strongholds.ts`、`save.ts` 共用。
- **world.ts**：重写地面布局——最外 4 格 void；月影湖 (192,56) 椭圆水域；南侧月影河 (z≈316) + 木桥；西北溪流 (x≈118) + 木桥；东部大森林 250–350/90–270；镇内广场 (152..168,154..167)、公会/铁匠铺/酒馆/魔法塔/6 民居/4 摊位/喷泉/水井/告示板/灯杆重排；农田 194..248（8 块田 + 田道）；药草园 (140..150,184..194)；遗迹 (76,70) 断柱/石碑/火盆；传送门石台 (184,140)；地牢石拱 (315,151,7×6)；4 据点在 `strongholds.ts` 移至 camp(272,200)/pond(188,70)/ruins(82,76)/gate(324.6,159.6)；NPC 14 名与魔物刷新点随区域拉开（近郊练习点留在农田边）；小地图 384×384；分块预渲染机制沿用（24×24 块）。
- **game.ts**：地牢返回点、landmarks、`regionName` 分区、`questTargetPos`（池塘/地牢/世界边缘）、HUD 地牢标记、终章喷泉光点、地牢门/世界边缘交互全部切到新坐标；迷雾/门控/守卫劝回沿用新边界 (tx/tz ≤ 8 或 ≥ 376)；地牢/终章台词里的方位改为「东边森林深处」，宇宙口径补充 4×4 页。
- **存档 v3**：`SAVE_VERSION=3`；v1/v2 旧档坐标统一落到新晨星广场（其余进度保留）；player 坐标上限 383×16；默认出生点 (160,163)。
- **文案**：`prologue.ts` 转场、`ui.ts` 标题提示改为「每页 96×96 格 · 4×4 页」；`game.ts` 艾拉/石碑/终章/卷轴/传送门旁白保留 96×96/1536×1536 并补充 384×384 / 6144×6144；NEXT CANVAS 仍为下一页 96×96 格。
- **验收脚本**：`scripts/playtest.mjs` 的 ANCHORS、warp 坐标、存档版本断言同步 v1.3（`v12-` 截图前缀沿用）。
- **文档**：`README.md`、`docs/design/game-spec.md`、`docs/design/world-bible.md`、`docs/project/assumptions.md`、`docs/project/progress-log.md`、`docs/design/world-scale-plan.md` 同步口径；`package.json` / `VERSION` → v1.3.0。
- **验证（2026-12-22 18:53 CST 实跑）**：
  - `pnpm typecheck`：通过（tsc --noEmit，0 error）。
  - `pnpm build`：通过（vite 6.4.6，dist JS ≈ 268.74 kB / gzip 95.11 kB）。
  - `node scripts/playtest.mjs http://localhost:5184`：**142/142 检查通过**，exit 0，`consoleErrors=[]`、`pageErrors=[]`，67 张截图（沿用 `v12-` 前缀）；报告 `.verify/v12-playtest-report.json` / `.shots/playtest-v12-report.json`（`version: v1.3.0`）。
  - 地图探针（`.verify/scale-probe.mjs` / `scale-shots.mjs`）：`ground.length=147456`（384×384）、`miniCanvas=384×384`、玩家出生 (2568,2616)=(160,163 格中心)；公会/米拉、铁匠铺/格伦、酒馆、魔法塔/露娜、传送门、地牢入口、艾拉/遗迹、月影池塘墨锚、世界边缘裂隙、药草园 10 处交互提示与区域名逐一命中；小地图像素抽查：湖心 (192,56) 深水、广场 (160,160) 石板、农田 (200,150) 麦田色、遗迹/传送门/药草园/桥均落在新坐标。
  - 存档迁移探针：v2 旧档 (616,728) → v3 新档落在 (2568,2616)（新晨星广场）；v3 坐标 (2000,2000) 保持原值。
  - 历史 verify 脚本：`scripts/ai-art/verify-hd-shots.mjs` / `verify-shots.mjs` 仅同步了 warp 坐标，仍沿 v1.1 流程断言，未作为本次验收门；本次以 `pnpm typecheck`、`pnpm build`、`playtest` 为准。


## 2026-12-22 · v1.4 第一页地图细节补满（沿路发现点 / 探索反馈 / 墨锚传送）

- **沿路发现点（15 处）**：新增 `src/pois.ts`（`POIS / POI_BY_ID / POI_TOTAL`），镇北山道（山道野营地 / 断碑·北山道 / 迷路旅人）、月影湖钓鱼点、西北溪畔（断碑·溪畔 / 溪边钓鱼点 / 藤蔓宝箱·溪畔 / 溪畔旧营地）、东部森林（迷路旅人 / 断碑·林道 / 藤蔓宝箱·林间 / 山贼营地）、月影河畔（月影河钓鱼点 / 河畔野营地 / 旧木箱·南野）。`world.ts` 生成 `poi_<id>` 交互物件并 `ensureOpen` 清树；新增导出 `drawPoiSprite` 在 `game.ts` 深度排序中动态绘制（宝箱开合、旅人问号、火堆与鱼漂随时间动）。靠近 76px 自动记录发现（`发现 · 名称（n/15）`）；宝箱 / 断碑 / 旅人一次性奖励，营地回满 HP/MP + 首次金币，钓鱼点给月光草，营地与钓鱼点 2 游戏小时冷却。
- **精英怪 4 只**：`MonsterSpawn` 增加 `elite/name`；`createMonster` 精英 ×2.6 HP / ×1.4 伤害 / ×3 经验 / 墨 +3；山贼头目 (300,180)、遗迹守卫 (68,60)、森林巨哥布林 (336,172)、巨型史莱姆 (216,196)；金色血条 + 名牌。
- **探索反馈**：24×24 雾格（每格 16 格 / 128m），玩家周围 3×3 格点亮并存入 `explored`（24 个位掩码）；11 个区域首次踏足横幅（晨星镇除外）与 `seenRegions`；小地图压暗未探索格、底部显示 `发现 n/15 · 区域 m/11`，已发现点金 / 灰紫标记。
- **墨锚传送**：已落墨墨锚面板第 4 行打开传送子页（晨星镇广场 + 其他已落墨墨锚，最多 4 行）；免费、落到 `openSpawnPos` 空地、镜头对齐、记录雾格并存档；`ANCHOR_UI` 调整为 4 行（`py=20, ph=232, rowY0=124, rowStep=26, rowH=23`），`drawAnchorPanel` 支持 4 行。
- **存档 v4**：`SAVE_VERSION=4`；新增 `discoveries / explored / seenRegions`；v1–v3 旧档自动补空，v1/v2 坐标迁移沿用 v1.3 规则。
- **文档**：新增 `docs/design/map-details-v1.4.md`；同步 `README.md`、`docs/design/game-spec.md`、`docs/design/world-bible.md`、`docs/project/assumptions.md`（48–54）、`index.html` 描述；`package.json` / `src/config.ts` → v1.4.0。
- **验证（2026-12-22 20:30 CST 实跑）**：
  - `pnpm typecheck`：通过（tsc --noEmit，0 error）。
  - `pnpm build`：通过（vite 6.4.6，19 modules，dist JS ≈ 285.65 kB / gzip 101.10 kB）。
  - `node scripts/playtest.mjs http://localhost:5184`：**151/151 检查通过**，exit 0，`consoleErrors=[]`、`pageErrors=[]`，70 张截图；新增 v1.4 检查：4 只精英怪、靠近自动发现 + 雾格、营地回血与一次性金币、宝箱一次奖励且不重复、墨锚传送子页与回镇落点；自动存档 / 导出 / v1 旧档导入 / 终章存档断言同步 v4 字段。报告 `.verify/v12-playtest-report.json`。
  - `pnpm run lint`：未配置（N/A）。

## 2026-12-22 · v1.5 怪物掉落改为素材为主（金币改为少数掉落 + 素材售卖）

- **掉落表集中**：新增 `src/drops.ts`（`rollMonsterDrops` 纯函数 + 传入 rng，便于试玩脚本固定种子统计）；`game.ts#killMonster` 不再每只怪固定掉金币，改为按表生成掉落物并散落到四周。
- **普通怪**：史莱姆 90% 凝胶 ×1、35% 再掉 ×1、12% 月光草、8% 直接掉 2–4 金币；哥布林 90% 耳朵 ×1、30% 再掉 ×1、10% 月光草、12% 直接掉 3–6 金币。
- **守卫 / 精英**：据点守卫额外必掉 1 份素材、20% 附带 2–5 金币；精英必掉 2–3 份素材、35% 掉 6–10 金币、25% 月光草。夜潮擦除团只掉墨不掉金币；Boss 奖励不变。
- **素材换钱**：凝胶 +4 / 耳朵 +6 / 月光草 +5 继续在行商巴洛与莉莉处出售；清剿尾款、据点产出、发现点与 Boss 仍是主要金币来源。
- **验证（2026-12-22 21:03 CST 实跑）**：
  - `pnpm typecheck`：通过（tsc --noEmit，0 error）。
  - `pnpm build`：通过（vite 6.4.6，20 modules，dist JS ≈ 286.24 kB / gzip 101.48 kB）。
  - `node scripts/playtest.mjs http://localhost:5184`：**153/153 检查通过**，exit 0，`consoleErrors=[]`、`pageErrors=[]`，70 张截图；新增 `debugDropRates` 固定种子统计：普通怪素材 >0.9 份/只、金币率 <20%，守卫/精英素材与金币率更高，擦除团 0 金币。
- **文档**：`README.md`（怪物掉落与行商经济）、`docs/design/game-spec.md`、`docs/design/world-bible.md`、`index.html`、`package.json` / `src/config.ts` → v1.5.0。

## 2026-12-23 · v1.6 战斗动作重做 + 3 技能槽 + 自动锁定 + 移动端 UI + 豆包动作美术 + 武器/时装骨架

- **3 段普攻连击（`src/game.ts`）**：`COMBO_BASE` 三段独立前摇/判定/后摇（时长 0.34/0.36/0.52s、命中 0.10/0.11/0.17s、范围 ×1.0/1.06/1.24、伤害倍率 ×1.0/1.15/1.7、击退 5/6/15），第 3 段重击带 0.45s 踉跄；连段窗口 0.62s、输入缓冲、命中后 0.06s 可取消后摇接下一段，技能可直接取消普攻后摇。武器 `speed/comboScale/reach/knockback/crit` 全部真实生效。
- **打击爽感**：命中顿帧 hitstop（普通 0.036s / 重击 0.075s / 跳斩 0.07s，上限 0.11s）、屏幕震动、像素块采样斩击弧光/落地环/星辉环、命中火花与暴击星屑、受击闪白、击退、伤害数字（暴击金色 `-N!` 且放大）、WebAudio 合成新音效（swing1/2/3、heavy、crit、jump、land、shield、dash、lock）。`src/audio.ts` 无外部音频文件。
- **自动锁定**：158px 内最近目标（当前目标 -26 滞回、朝向扇形 -10、精英 -6），1.25s 锁定时长防抖，>238px/死亡/离场自动取消；金色准星 + 高亮血条 + 名称；普攻/火球（轻微追踪）/跳斩/疾风步/月牙斩均对准锁定目标，无目标按朝向。
- **3 主动技能槽（默认 槽1 K 火球 / 槽2 L 像素改写 / 槽3 U 跳斩）**：新增 `src/skills.ts` 技能库（火球术、像素改写、跳斩、星辉护体、疾风步、月牙斩），每技能有 MP/冷却/前摇/判定/后摇/图标/解锁与等级成长；技能点与解锁流程保留（火球=露娜、改写=艾拉、跳斩/月牙斩=持武器、星辉护体/疾风步=Lv.2）。行囊技能页改为 9 行（基础斩击 + 6 主动 + 2 被动）+ 右侧详情/等级/3 槽位按钮/加点按钮，支持 W/S 选择、Enter 加点、1/2/3 装备到槽位与触屏点击。HUD 桌面左下/触屏底部居中显示 3 技能槽（图标 + 键位 + MP + 冷却遮罩/锁定态）与武器/连段指示；地牢 HUD 同步。
- **移动端 UI**：`src/touch.ts` 改为 8 键（右下大普攻 + 3 技能 + 交互/药水；左上「行囊」/右上「暂停」），DOM 按钮显示技能图标与冷却数字/遮罩；`src/style.css` 使用 `env(safe-area-inset-*)`，844×390 横屏（`max-height:430px`）与 320 高两档收缩，竖屏顶部「横屏游玩体验更佳」提示；`src/ui.ts` 触屏紧凑 HUD 只保留血/魔/经验条 + 小地图 + 任务一行 + 3 技能槽 + 夜潮警示，隐藏地盘/任务追踪大面板与按键条；弹窗模式继续隐藏控件。桌面键位不变。
- **武器表（`src/weapons.ts`）**：学徒短剑（+2 攻 / 攻速 ×1.0 / 暴击 10%）、铁剑（+5 攻 / 攻速 ×0.86 / 击退 ×1.4 / 顿帧 +0.012 / 暴击 12% / 30 金币）、疾风双刃（+3 攻 / 攻速 ×1.28 / 暴击 22% / 24 金币）；装备页武器行点击/Enter 购买或切换，HUD/行囊/伤害数值同步。
- **时装表（`src/outfits.ts`）**：`civil` 现代冲锋衣（hero-civil 表/头像 16）、`adventurer` 旧冒险装（hero 表/头像 0，+10 HP）、`starlight` 预留；装备页时装行/换下记录行点击/Enter 切换，地图小人、对话头像、角色页立绘、装备页文案一致。
- **存档 v5（`src/save.ts`）**：`SAVE_VERSION=5`；新增 `equipment.weapon/outfit`、`ownedWeapons`、`skillSlots`、`skills.jumpSlash/starlight/gust/crescent`；v1–v4 自动迁移（已有剑 → apprentice_sword + ownedWeapons；cloak/outfitBought → adventurer；技能槽/新技能默认值），原有字段与阶段/据点/探索数据保留。
- **豆包动作美术**：扩展 `scripts/ai-art/characters.json`（`actionPromptTemplate` + `hero/hero-civil.actions`）、`generate.mjs --asset actions`、`build.mjs`（`buildActionSheet`）。实际调用豆包 Seedream 5.0 Flash 成功生成 `hero-actions`（31.2s，4.62MB）与 `hero-civil-actions`（35.3s，4.79MB），切片输出 `public/assets/ai/sprites/hero-actions.png` 与 `hero-civil-actions.png`（4×4，288×384，72×96/帧，≤32 色；行 down/up/left/right，列 普攻1/2/3 + 跳斩），接入 `src/assets.ts`（`heroActionImage/drawActionFrame`）、`src/asset-meta.json#actionSheet`、`scripts/ai-art/manifest.json`；缺图自动回退 16 列行走表。基础瓦片继续使用既有豆包 env 管线产出的 24 格 tileset（草地/土路/石板/水面/石墙材质等），未在 v1.6 重新生成。
- **文档/版本**：`README.md`、`docs/design/game-spec.md`（§11 v1.6 补充）、`docs/project/progress-log.md`、`docs/project/task-plan.md`、`docs/art/asset-manifest.md`、`docs/design/world-bible.md`、`docs/art/ai-pipeline.md`、`index.html`；`package.json` / `src/config.ts` → **1.6.0 / v1.6.0**。
- **验证（2026-12-23 CST 实跑）**：
  - `pnpm typecheck`：通过（tsc --noEmit，0 error）。
  - `pnpm build`：通过（vite 6.4.6，dist JS ≈ 321.53 kB / gzip 114.06 kB）。
  - `node scripts/playtest.mjs http://localhost:5184`：**170/170 检查通过**，exit 0，`failed=null`，`consoleErrors=[]`、`pageErrors=[]`，76 张截图（`.shots/v16-*.png`）；报告 `.verify/v16-playtest-report.json`、`.shots/playtest-v16-report.json`、`.verify/v16-exported-save-slot1.json`。新增检查：动作表加载（288×384）、v5 新档默认字段、自动锁定命中/稳定不抖动、3 段连击命中与动作帧、跳斩 MP/冷却/落地伤害、火球自动瞄准、技能页槽位切换与火球升级数值、HUD 3 技能槽、装备页购买/切换铁剑与疾风双刃、时装切换（小人/头像同步）、v5 自动存档/导出/v1 旧档迁移/最终存档字段、触屏 8 键布局/紧凑 HUD/触屏跳斩。
  - `node .verify/touch-check.mjs`（844×390 DPR2 hasTouch）：全部通过，8 按钮、技能键 K/L/U 映射、大普攻右下、行囊左上/暂停右上、摇杆左下、按钮不重叠、canvas 679×382、紧凑 HUD 3 槽、触屏跳斩触发；截图 `.shots/v16-touch-title.png`、`.shots/v16-touch-play.png`。
  - 截图人工核查：`.shots/v16-desktop-combo.png`（连段/锁定/技能槽/武器名）、`.shots/v16-desktop-skills.png`（9 行技能页 + 槽位/加点）、`.shots/v16-desktop-equip3.png`（武器/时装）、`.shots/v16-touch-play.png`（844×390 紧凑 HUD + 8 键布局）、`.shots/v16-*-touch-*.png`。
  - `pnpm run lint`：未配置（N/A）。
- **已知限制**：动作表为每段单帧姿态（连续感由弧光/位移/顿帧/粒子/时序补足）；星辉旅装为预留项；基础瓦片沿用既有豆包 tileset；真机触屏手感未评估；未 commit/push。

## v1.7.0 守住这一页 · 实现

基线为 main 405e24d。使用独立 Chrome 上下文及忽略目录的 Playwright 适配器，全量原断言 170/170 通过，控制台与页面异常为空。保留 v5 导出、旧产物、三轮跨页路线和三地昼夜截图于 `.verify/v17/baseline/`、`.shots/v17/baseline/`。原包标为 1.6.1，原脚本内部标为 1.6.0。

2026-12-24 实现自检。格伦支线独立于主线阶段。复用熔炉、月影池塘、墨锚与旧档装备位。新增配方、两级强化与素材修补，保留金币交易、时装与三技能槽。修复新人预支金挪用、失守后重复获取首占技能点、时装说明越界，补充保存失败警告。地图用四向邻格过渡、可见物件深度排序、风动草簇、水纹、日照方向投影与剧情局部灯光。缓存使用包版本与构建标识。

Chrome 正常输入抽查使用独立上下文，从标题跳过序章开始，通过可见热区、键盘或真实触摸事件操作。脚本读取世界与人物位置规划路线，未注入库存、进度、伤害、传送或时间。首次经济路线均在 3 次击杀后卖出一份凝胶、制作双刃、强化 +1、换装并读档。按游戏内累计秒数，桌面制作/强化为 68 / 69 秒，触控为 66 / 67 秒。支线全程另跑，桌面引路灯于 172 秒、触控刻名碑于 166 秒守夜成功，重载后均保留结局。触控使用 844×390 DPR 2 浏览器仿真，未在实体手机验证。两条支线实跑后另修复触控分块暗线，补给未加固提示及装备页文字。

复验方法包括强制一项预缓存资源返回 404，确认新版本拒绝安装、断网时旧版仍能进入，再同源升级并离线继续 v5 第 9 阶段、两个据点与三槽技能，保存后离线重开为 v6。针对触控非整数缩放，13 个跨页机位每帧半透明像素从 2882 降至 0。观察到旧版几处方格地表和文字遮挡，本轮已按同角度对照检查。

补测触控守夜失败，正常等待 60 秒，累计 223 秒时稳定度由 3 降至 2，选择仍为刻名碑。用 10 金修补，228 秒守住下一波，234 秒重开读档保留守夜 1 胜 1 负与小芦留名。以上正常操作日志在 `.verify/v17/inputs/`，画面在 `.shots/v17/inputs/`。随后缩短主线提示，实测 11 个阶段的桌面目标全文均绘制，并在烘焙时对草地贴图错位取样减少重复斑点。

Chrome 159.0.8154.113 同机跨页对照。在 1440×810 DPR 1 和触控 844×390 DPR 2 各跑 3 轮，每轮首过、复过各 128 帧。控制时间和镜头，沿 y=155 从 x=176 走到 207.75 格，暂停模拟更新，仅测渲染帧间隔。两版各 1,536 帧，默认画质，均未降级。基线 P95 为 16.7–16.8 ms，新版四组 P95 均为 16.7 ms。两版 P50 均为 16.7 ms，P99、最长及跨块最大值均为 16.8 ms，超过 33.3 ms 和 50 ms 均为 0 帧（0%）。路线各观察到 14 个不同地块画布，新版另测连续跨块缓存驻留 12 块，旧版仅确认源码上限 12。数据在 `.verify/v17/final/summary.json`，新旧两版城镇、水岸、营地的昼夜同机位截图各 12 张，在 `.shots/v17/final/`、`.shots/v17/baseline/`。

最终构建自检在本地生产预览 `http://localhost:5184` 运行。`pnpm typecheck`、`pnpm build`、`node scripts/playtest.mjs http://localhost:5184` 退出码均为 0，原 170 项加新增 57 项共 227/227 通过，未见控制台异常、页面异常、失败请求或 HTTP 错误。回归覆盖 Boss、终章和后日谈，使用了调试夹具。后续独立 E2E 仍需以正常输入验证完整主线。完整报告见 `.verify/v17/final/v17-playtest-report.json`，各目录与 SHA256 清单说明在 `.verify/v17/README.md`。

### 2026-12-24 · v1.7.0 第一轮审查修复

在 f5c7e1d 上加入针对性用例，首批 71 项检查中有 12 项失败，复现了写入失败仍退出、奖励超出容量和预览污染配方。现在暂停和结局返回标题都先保存，失败时保留当前进度与地牢房间，暂停确认框可重试或取消。所有奖励按剩余空间入包并显示未收下的数量，溢出部分不补发。交易按整笔校验，越界写入保留原槽位，预览返回独立报价。存档仍为 v6。

本地生产预览 `http://localhost:5184` 自检。补充越界写入、拾取和地牢成功退出后，定向 74/74 通过。`pnpm typecheck`、`pnpm build`、`node scripts/playtest.mjs http://localhost:5184` 均退出 0，完整回归 248/248 通过，控制台、页面和网络错误均为 0。另在 Chrome 844×390 DPR 2 触控仿真中，以池塘守夜和存储失败夹具验证摇杆选项、普攻键确认、恢复写入后重试与刷新续玩。引路灯奖励在 9,998 瓶时实际收下 1 瓶并提示剩余 2 瓶，重开后保持 9,999 瓶。证据在 `.verify/v17/fix1/` 与 `.shots/v17/fix1/`，供独立复审和后续验证使用。

### 1.9.0
已按 cast.webp 身份顺序生成角色、动作、施法和市集四张透明原稿。
Chrome 构建版 playtest 248 项通过，竖屏加载失败重试、方向切换、暂停与读档通过。新增 motion 源帧坐标断言。补测屏蔽所有 dawn WebP 时可启动并用原绘制逻辑攻击。390×844 Chrome 模拟触屏，正常加载 100 帧间隔中位 16.6ms、P95 20.3ms，非手机硬件实测。截图在 .shots/dawn-{day,night,fight}.png。NPC 使用正面拆帧，仍缺独立背面和侧面原画。

### 1.10.0 晨星街巷
移除广场同心环，分离东西街区与南岸水渠。

第一轮街区布局通过 248 项完整试玩，随后统一公会、工坊、塔楼和北街。最终版本 pnpm build、playtest-lanes、playtest-portrait、离线重开通过。Chrome 测试从南街向南过桥，折返北上进公会与米拉对话，核对两次晚班与一次白班、四个旧档落点。竖屏截图及扩展视野图位于 .shots/lanes-*.png 和 .shots/pan.png。新铺面与住宅暂无独立室内场景。

### 1.11.0 比例与地表
1.10 同机位原图存于 .verify/before111，分块绘制不新增每帧贴图请求。
生产构建通过，完整试玩 248 项通过，无控制台或页面异常。Chrome 竖屏模拟通过过桥、公会对话、四向动作与离线重开。正常加载和强制阻断 paving.webp 两组测试均能过桥，分块交界无透明缺口，缓存淘汰后重绘结果一致。

### 1.11.1 贴地与背面行走
排查到两处：AI 图集（lanes/guild/dawn-decor/env）每格底部有几到十几行半透明淡影，按矩形底边落位时实体会停在锚点上方 3–13px，公会、药铺、城门、货车摊位、花树和灌木最明显；NPC 朝上走仍复用正面拆帧，没有背面。

现在绘制前量出每格最后一行的较实像素（alpha>90），按各自缩放比例把绘制下移，摊位/树/建筑/道具统一贴地；新增 16 角色背面立绘 dawn-cast-back.webp（参考 dawn-cast 同序生成，scripts/pack-cast-back.mjs 去背切格），朝上行走用背面八步条、驻足用背面立绘，图缺则回退正面。

验证：pnpm typecheck、pnpm build 通过；playtest-motion（新增 NPC 背面步态采样：巴洛朝上走命中背面步态条 4 帧、驻足命中背面立绘）、playtest-paving、playtest-lanes、playtest-portrait 通过；完整 playtest 首轮在莉莉对话前状态为 0（与本次改动无关的偶发），复跑 248/248 通过，控制台与页面异常 0。阻断 dawn-cast-back.webp 时回退正面步态、无报错。同机位修复前后截图对比：市集货车、药铺、公会、工坊、树木的实体底边由悬空 2.7–7.3px 变为贴着各自锚点（误差 <0.1px）。截图在 .shots/mobile-user.png（修复后城镇）、.shots/npc-back-walk.png、.shots/npc-back-fallback.png。

### 1.12.0 对话半身像、行走与建筑比例

- 新美术：豆包 Seedream 5.0 Flash 生成 4×4 头肩半身像图集（首轮误出全身稿弃用，第二轮采用，原稿 1536×1536 SHA256 cea07cf1…）；`scripts/pack-cast-portraits.mjs` 品红去背切 16 格，等比居中入 512×512 PNG，写入 `public/assets/ai/portraits-hd/`（覆盖 10 张旧头像并新增 vera/ranger/tom/pip/nico/bain；scene-12/13 未动）。提示词/哈希见 `docs/art/cast-portraits.txt` 与 `docs/art/dawn-prompts.json#castPortraits`。`PORTRAIT_ID_BY_INDEX` 补全 18 项，`drawDialogue` 改为 HD → cast → 旧小表。
- 背面图集：`scripts/pack-cast-back.mjs` 改为按正面 `dawn-cast.webp` 同格可见身高与脚底行逐格对齐；实测正/背中位身高均 72px，16 格身高差最大 0px、脚底差最大 0px（产物 SHA256 fba50774…）。
- 行走：`townWalk` 逐格分析底部带 y72–94。连成一片的 5 格（2/5/6/7/10：米拉/露娜/罗莎/艾拉/薇拉）整格小幅起伏，左右半幅最低点差 seamJump=0（旧分片在峰值会抬 6px）；可分片格按中心透明间隙起点切分（分割列实心像素 0，抬 6px / 横移 ±2px 保持原节奏），帧相位仍为 sin(kπ/4)。
- 建筑：`fronts` 宽度改由原图格宽高比反推（比例误差全部 0%；旧误差 cell0 -23.1%、cell3 -11.5%、cell6 +31.7%、cell8 -16.7%），塔楼 96×200→108.6×200（旧 -11.6%），公会/铁匠铺、民居/药铺/酒馆同样 0%；`cottage()` 整张一次绘制，上下段纵向缩放差 14–19% → 0；门/台阶共用 entries 并按新宽度更新，火把 y 加 drop 2.72–5.95px；`markSolid` 与碰撞未改。
- 单层影子：移除 `game.ts` actors 循环的 `drawShadow`；真实绘制路径断言 shadowRects=0、ellipseFills=1。
- 蓝斗篷：换色限制在青蓝衣料色域（H 183–216°、S≥0.33、V≤0.6）；hero→royal 改 3442 个可见像素、skill→royalSkill 改 3321 个，非衣料改动 0，亮青高光候选 15/19 个全部保留（brightChanged=0）。
- 清理：删除 `public/assets/ai/sprites/*` 12 张旧表（968KB，src/scripts 无加载引用）；`ai/env` 回退与旧 `ai/portraits.png` 小表保留。
- 验证：`pnpm typecheck`、`pnpm build` 通过；`playtest-motion`（dev 5183 与 preview 5184）通过（NPC 背面走 5 帧/驻足背面立绘、mira/pip 对话命中 512 HD 且 castAvatar=false、seamJump=0、seamSolid=0、shadowRects=0/ellipseFills=1、蓝斗篷 nonCloak=0/brightChanged=0）；`playtest-paving`（active true/false 两组 stable=true holes=false，heroPixels 81/81，cache 12）、`playtest-lanes`（visited 3418 格，problems=[]，过桥→公会→米拉 OK）、`playtest-portrait`（portrait OK）通过；完整 `playtest` 首轮 248/248 通过（failed null，consoleErrors 0，pageErrors 0，81 张截图）。同机位截图/联系表在 `.verify/art-review/fix-v1.12.0/`（dialogue-{mira,pip,vera,roland,tom,geln}、market、guild、north-gate、house-{south,orange,blue,brown}、herb-shop、mill、tower、smithy、npc-walking-up、walk-contact-sheet、cast-portraits-contact-sheet）。
