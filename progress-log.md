# 进度日志（progress-log）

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
| `game-spec.md` / `asset-manifest.md` / `assumptions.md` / `world-bible.md` / `README.md` | 同步数值、按键、UI 规格、音频与交易、头像索引、任务钩子、决策记录 | 文档与实现对齐 |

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
  - `game-spec.md`：修复 §5 残留的合并标记（`======>>> REPLACE` / `<<<<<<< SEARCH` / `=======`）与重复的旧版 §5.1/§5.2（HP 100、史莱姆 HP 12、哥布林 HP 22、魔力恢复 1.6/s），恢复为单一新版 §5.1/§5.2；§4 挥剑伤害 4→6（基础 4 + 学徒短剑 +2）；§5.4 可调查物件 14→13（西/北裂隙各计 1 个）。
  - `world-bible.md`：魔力自然恢复由「1.6/s」更正为「基础 1.6/s，装备星辉护符后 2.0/s」。
  - `README.md`：头像 8→16（4×4 格），补充音效/BGM 由 WebAudio 实时合成、无外部音频文件。
  - `asset-manifest.md`：补充 `.shots/player1-*.png`、`.shots/player2-*.png` 与两份玩家报告路径，标注 `99-failure.png` 为旧残留。
  - `task-plan.md`：新增 Round 5–7 状态；后续待办按 Round 5/6 剩余观察更新。
  - `progress-log.md`：新增 Round 5（verify）、Round 6（player_replay）、Round 7（交付收尾）并更新已知问题。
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
- 改动：`src/config.ts` TITLE、`src/ui.ts` 标题画面英文副标、`index.html` title/description、`src/main.ts` 注释、`README.md`、`game-spec.md`、`assumptions.md`、`world-bible.md`。
- 仓库名、在线地址 `https://mizy.github.io/pixel-isekai/`、包名 `pixel-isekai` 保持不变，避免已有链接失效。
