# 像素尽头 · Pixel's End（v0.3）

原生 Canvas 2D + TypeScript + Vite 的俯视角像素开放世界小游戏：主角转生到剑与魔法异世界，却困在一幅 480×270 的像素画卷里。

> 原代号 `Pixel Isekai` / 旧名《转生剑与魔法异世界》，v0.3 起正式更名为《像素尽头》（Pixel's End）；仓库名与在线地址沿用 `pixel-isekai` 不变。

- 在线玩：<https://mizy.github.io/pixel-isekai/>（GitHub Pages，推送 `main` 自动构建部署）
- 源码：<https://github.com/mizy/pixel-isekai>

## 运行

```bash
pnpm install
pnpm dev          # http://localhost:5183
# 或
pnpm build && pnpm preview
```

## 操作

| 按键 | 行为 |
|---|---|
| WASD / 方向键、Shift | 移动 / 疾行 |
| J、K | 挥剑 / 火球术（4 MP）；冷却中会提示并缓冲 0.16–0.18s 内的按键 |
| E / 空格 | 交互、对话推进、采集月光草；与行商巴洛 / 杂货商莉莉交谈打开交易 |
| H | 喝回复药水（+40 HP） |
| B / Tab | 冒险者行囊（背包 / 技能 / 装备；Q/E 或 1/2/3 切页；背包页按 R 阅读旧卷轴） |
| 1 / 2 / 3 / 4 | 行商交易：买回复药水（10 金币）/ 卖凝胶（+4）/ 卖哥布林耳（+6）/ 卖月光草（+5） |
| Esc / P | 暂停菜单（继续 / 操作说明 / 音效开关 / 返回标题确认） |
| Enter / 点击 | 标题界面开始冒险 |

### 手机 / 触屏

检测到触屏设备（`pointer: coarse`）时自动显示虚拟摇杆和按键，横竖屏都能玩：

| 触屏控件 | 行为 |
|---|---|
| 左下摇杆 | 移动（模拟量，轻推慢走）；推到底自动疾行 |
| 右下「挥剑」 | 攻击；长按自动连击；标题/对话/暂停中相当于「确认」 |
| 右下「火球」 | 火球术（4 MP） |
| 右下「交互」 | 交谈 / 调查 / 采集 / 推进对话 / 打开交易 |
| 右下「药水」 | 喝回复药水 |
| 右上「行囊」「暂停」 | 打开行囊 / 暂停菜单；面板和交易里都可用它关闭 |
| 摇杆上下 / 左右 | 暂停菜单选择；行囊与交易界面切换页签 |
| 点击画布 | 标题开始、推进对话；交易界面直接点商品行买卖，点面板外关闭 |

> 任务指引：金色方向箭头 + 距离（格）指向当前目标；小地图金色标记常亮脉冲；靠近关键地点会显示名称浮层。音效/BGM 由 WebAudio 实时合成，可在暂停菜单开关。

## 脚本

```bash
pnpm assets      # 重新生成全部程序化像素素材（public/assets + .shots/preview-*.png）
pnpm typecheck
pnpm build
pnpm preview --port 5184 --strictPort   # 另开终端
pnpm playtest    # node scripts/playtest.mjs http://localhost:5184（Chrome headless 试玩 + 截图）
```

## 文档

- `game-spec.md` — 玩法与 UI 规格、验收标准
- `world-bible.md` — 世界观：地理、势力、魔法、任务钩子、「困在像素世界」规则
- `asset-manifest.md` — 素材来源/许可证/生成方式/处理脚本
- `task-plan.md` — 轮次计划与待办
- `progress-log.md` — 每轮改动、验证命令与结果、截图清单
- `assumptions.md` — 假设与决策

所有像素美术（9 张精灵表、16 头像（4×4 格）、16 图标、24 格地块、9-slice 面板）均由 `scripts/generate-assets.mjs` 原创程序化绘制，无第三方素材；音效与 BGM 由 `src/audio.ts` 以 WebAudio 实时合成，无外部音频文件。
