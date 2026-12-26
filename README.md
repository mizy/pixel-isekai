# 像素尽头 · Pixel's End（v1.12.0 · 守住这一页）

PixiJS 8 + WebGPU + TypeScript + Vite 的俯视角像素开放世界小游戏：**深夜赶稿的自由插画师**被自己从少年时画到现在的像素草稿《晨星镇》吸了进去。他醒来时身上只有一件**现代冲锋衣**——没有剑、不会魔法、也没有金币；在晨星镇登记、置办行头、学火球，才第一次走出镇子打怪。故事一路走到**腐朽地牢的哥布林王**、**镇子定稿**、**世界边缘的「第 0 笔」终章**与后日谈。

> 取景框只有 **480×270** 枚逻辑像素，每页画布是 **96×96 格（1536×1536 细像素）**；这片边境乡域是画册摊开的 **4×4 页 = 384×384 格（6144×6144 细像素）**，按 **1 格 = 8m** 的真实尺度排布（约 3.07km 见方）——镇、农田、森林、月影湖、地牢、西北遗迹与传送门之间都留出真实缓冲与距离。v1.4 把这一页的距离铺满：**15 处沿路发现点**（宝箱 / 野营地 / 钓鱼点 / 断碑 / 迷路旅人）、**4 只精英怪**、**小地图探索雾格 + 首次踏足区域**、已落墨墨锚的**定点传送**。高清渲染：canvas backing 按 CSS 显示尺寸 × DPR 动态设置（上限 6× / 2880×1620），文字在物理像素上原生抗锯齿。

- 在线玩：<https://mizy.github.io/pixel-isekai/>
- 源码：<https://github.com/mizy/pixel-isekai>

## 运行

```bash
pnpm install
pnpm dev          # http://localhost:5183
pnpm build && pnpm preview   # 或 pnpm preview --port 5184 --strictPort
```

## 文档

### 技术

- [项目技术架构规范](docs/technical/architecture.md) · 网页端优先 WebGPU，支持 Canvas 2D 兼容模式。
- [领域模块协议](docs/technical/modules/README.md) · [架构测试与验收](docs/technical/verification.md#架构约束与夹具)
- [运行时接口与存档](docs/technical/runtime.md)
- [开发脚本与验证](docs/technical/verification.md)
- [重构验收记录与已知边界（2026-12-26）](docs/technical/architecture-review.md)

### 策划与玩法

- [玩家指南](docs/design/player-guide.md) · 主线、操作、战斗、锻造与已知限制
- [游戏规格](docs/design/game-spec.md) · [世界观设定集](docs/design/world-bible.md)
- [世界尺度与地图规划](docs/design/world-scale-plan.md) · [地图细节与坐标](docs/design/map-details-v1.4.md) · [扩图参考](docs/design/expand-map-v2-2026-12-22.png)

### 美术

- [美术与 AI 使用说明](docs/art/credits.md) · [素材清单与许可](docs/art/asset-manifest.md)
- [AI 美术管线](docs/art/ai-pipeline.md) · [风格参考图](docs/art/style-key-v1-2026-12-22.png) · [风格参数](docs/art/style-key-v1.json)
- 提示词与制作规范 · [晨曦](docs/art/dawn-prompts.json) · [角色半身像](docs/art/cast-portraits.txt) · [角色背面](docs/art/cast-back.txt) · [街巷](docs/art/lanes.txt) · [铺地](docs/art/paving.txt)

### 项目管理

- [版本记录](docs/project/releases.md) · [进度日志](docs/project/progress-log.md)
- [任务计划](docs/project/task-plan.md) · [假设与决策记录](docs/project/assumptions.md)
