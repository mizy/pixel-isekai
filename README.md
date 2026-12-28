# 像素尽头 · Pixel's End（v1.15.8 · 守住这一页）

本地基础版用 `pnpm dev` 启动。B 打开行囊，装备页 R 卸下或装备武器，角色页 A / D 和技能页 Enter 先预览再确认，X 撤销。详见[玩家指南](docs/design/player-guide.md)。

PixiJS 8 + WebGPU + TypeScript + Vite 的俯视角像素开放世界小游戏：**深夜赶稿的自由插画师**被自己从少年时画到现在的像素草稿《晨星镇》吸了进去。他醒来时身上只有一件**现代冲锋衣**——没有剑、不会魔法、也没有金币；在晨星镇登记、置办行头、学火球，才第一次走出镇子打怪。故事一路走到**腐朽地牢的哥布林王**、**镇子定稿**、**世界边缘的「第 0 笔」终章**与后日谈。进入后日谈后，可以经星界传送门前往失色河谷。

> 取景框只有 **480×270** 枚逻辑像素，每页画布是 **96×96 格（1536×1536 细像素）**；这片边境乡域是画册摊开的 **4×4 页 = 384×384 格（6144×6144 细像素）**，按 **1 格 = 8m** 的真实尺度排布（约 3.07km 见方）——镇、农田、森林、月影湖、地牢、西北遗迹与传送门之间都留出真实缓冲与距离。v1.4 把这一页的距离铺满：**15 处沿路发现点**（宝箱 / 野营地 / 钓鱼点 / 断碑 / 迷路旅人）、**4 只精英怪**、**小地图探索雾格 + 首次踏足区域**、已落墨墨锚的**定点传送**。高清渲染：canvas backing 按 CSS 显示尺寸 × DPR 动态设置（上限 6× / 2880×1620），文字在物理像素上原生抗锯齿。

- 在线玩：<https://mizy.github.io/pixel-isekai/>
- [在线骨骼工坊](https://mizy.github.io/pixel-isekai/tools/skeleton/studio/) · [制作与接入手册](docs/art/rig-studio.md)
- 源码：<https://github.com/mizy/pixel-isekai>

## 运行

```bash
pnpm install
pnpm dev          # http://localhost:5183
pnpm build && pnpm preview   # 或 pnpm preview --port 5184 --strictPort
```

## 文档

### 技术

- [项目技术架构规范](docs/technical/architecture.md) · 正式游戏和工坊游戏试播仅支持 WebGPU，请通过 HTTPS 或 localhost 打开。
- [领域模块协议](docs/technical/modules/README.md) · [架构测试与验收](docs/technical/verification.md#架构约束与夹具)
- [提交与 Pages 发布检查](docs/technical/release-gate.md) · [线上游戏与工坊复验](docs/technical/verification.md#网页发布复验)
- [运行时接口与存档](docs/technical/runtime.md)
- [开发脚本与验证](docs/technical/verification.md)
- [重构验收记录与已知边界（2026-12-26）](docs/technical/architecture-review.md)

### 策划与玩法

- [Web 新玩家试玩与反馈核实](docs/design/web-playtest-2026-12-26.md)
- [玩家指南](docs/design/player-guide.md) · 主线、操作、战斗、锻造与已知限制
- [游戏规格](docs/design/game-spec.md) · [世界观设定集](docs/design/world-bible.md)
- [世界尺度与地图规划](docs/design/world-scale-plan.md) · [地图细节与坐标](docs/design/map-details-v1.4.md) · [扩图参考](docs/design/expand-map-v2-2026-12-22.png)

### 美术

- [骨骼工坊](docs/art/rig-studio.md) · 创建角色、AI 分件、实时骨骼、烘焙图集、游戏试播与布娃娃预览
- [角色骨骼与美术绑定](docs/art/character-rigs.md) · 部件、关节、烘焙和预览

- [Web 美术与动作验收](docs/art/web-animation-review.md) · 逐帧预览、场景复查、素材回退


- [美术与 AI 使用说明](docs/art/credits.md) · [素材清单与许可](docs/art/asset-manifest.md)
- [AI 美术管线](docs/art/ai-pipeline.md) · [风格参考图](docs/art/style-key-v1-2026-12-22.png) · [风格参数](docs/art/style-key-v1.json)
- 提示词与制作规范 · [晨曦](docs/art/dawn-prompts.json) · [角色半身像](docs/art/cast-portraits.txt) · [角色背面](docs/art/cast-back.txt) · [街巷](docs/art/lanes.txt) · [铺地](docs/art/paving.txt)

### 项目管理

- [版本记录](docs/project/releases.md) · [进度日志](docs/project/progress-log.md)
- [二级架构图](docs/project/game-system-map.md) · [唯一待办清单](docs/project/pixel-isekai-todo.md) · [两章目标与验收](docs/project/next-stage-goals.md)
- [历版验收记录](docs/project/task-plan.md) · [假设与决策记录](docs/project/assumptions.md)
