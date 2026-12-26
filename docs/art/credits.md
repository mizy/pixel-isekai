# 美术与素材（AI disclosure）

本次 Web 增补采用项目内代码绘制。高清史莱姆、哥布林、王冠与重锤、擦除者、五类掉落物、地牢纹样与战斗特效均未引入第三方图包。主角与居民继续使用下述已有图集。详见[动作验收](web-animation-review.md)。


- **现代幕 key art（v1.2，AI 生成）**：`public/assets/ai/modern/keyart.png`（1920×1080）+ 裁切特写 `phone.png / canvas.png / window.png`，由**豆包 Seedream 5.0 Flash** 生成（脚本 `scripts/ai-art/modern-generate.mjs` / 后处理 `modern-build.mjs`，配置 `scripts/ai-art/modern.json`，清单 `scripts/ai-art/modern-manifest.json`，原始大图在 `.verify/ai-modern/`，不入库）。提示词：精致二次元厚涂插画、凌晨两点出租画室、暖灯与冷蓝雨夜、显示器里的未完成像素画（晨星镇/星辉塔/蓝斗篷小人）、数位板/速写本/咖啡罐/泡面/缴费单/手机、椅背灰橙冲锋衣、无文字/水印/logo。序章缺图时仍回退程序化出租屋。
- **现代装主角（v1.2，AI 生成）**：`public/assets/ai/sprites/hero-civil.png`（1152×384，4×4 行走表，72×96/帧，无发带无剑）+ `public/assets/ai/portraits-hd/hero-civil.png`（512×512 高清头像），由豆包 4×4/4×2 表经 `scripts/ai-art/build.mjs --only hero-civil` 色键/切片/≤32 色量化生成；角色配置在 `scripts/ai-art/characters.json`（id `hero-civil`），清单 `scripts/ai-art/manifest.json`。穿上旧冒险装后切回 `hero.png` 与 `portraits-hd/hero.png`；冒险装全身立绘仍用 `hero-fullbody.png`。
- **其余 AI 角色/环境美术（2026-12-21 高清 3×）**：9 位重要 NPC/主角冒险装精灵表（72×96/帧）、512 头像、主角 404×1024 全身立绘；11 张环境源图拼装 tileset 384×192（48×48，草地/土路/石板/水面/森林/遗迹/木地板等 24 格 + 墙体/屋顶材质与建筑部件）、建筑/道具 HD 与标题 1440×810；说明见 `docs/art/ai-pipeline.md`、`docs/art/asset-manifest.md` §0。**`pnpm assets` 只重画程序化回退素材，不写 `public/assets/ai/`，不会覆盖 AI 成品。**
- **v1.6 动作美术（豆包 Seedream 5.0 Flash，2026-12-23）**：`public/assets/ai/sprites/hero-actions.png` 与 `hero-civil-actions.png`（4×4，288×384，72×96/帧，≤32 色）：行 = 下/上/左/右，列 = 普攻 1/2/3 段 + 跳斩；由 `scripts/ai-art/generate.mjs --only <id> --asset actions` 生成，`build.mjs` 切片接入。运行时 `src/assets.ts` 的 `heroActionImage/drawActionFrame` 按当前时装、连段段数与跳斩状态选择动作帧；缺图自动回退 16 列行走表。**AI disclosure：这部分动作图由 AI 生成**（原始 2048 图仅留 `.verify/ai-art/raw/`，不入库）；基础瓦片继续使用既有豆包环境管线产出的 24 格 tileset。
- **程序化/回退**：UI 9-slice/图标/旧 40×40 头像底表、史莱姆/哥布林回退精灵、擦除团、哥布林王、墨锚、地牢内部、现代序章回退出租屋、终章闪回插图、运行时特效与 WebAudio 音效/BGM（`src/audio.ts`）；无第三方下载素材。
