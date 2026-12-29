# 像素尽头 · Pixel's End（v1.15.8 · 守住这一页）

本地基础版用 `pnpm dev` 启动。B 打开行囊，装备页 R 卸下或装备武器，角色页 A / D 和技能页 Enter 先预览再确认，X 撤销。详见[玩家指南](docs/design/player-guide.md)。

PixiJS 8 + WebGPU + TypeScript + Vite 的俯视角像素开放世界小游戏：**深夜赶稿的自由插画师**被自己从少年时画到现在的像素草稿《晨星镇》吸了进去。他醒来时身上只有一件**现代冲锋衣**——没有剑、不会魔法、也没有金币；在晨星镇登记、置办行头、学火球，才第一次走出镇子打怪。故事一路走到**腐朽地牢的哥布林王**、**镇子定稿**、**世界边缘的「第 0 笔」终章**与后日谈。进入后日谈后，可以经星界传送门前往失色河谷。

- 在线玩：<https://mizy.github.io/pixel-isekai/>
- [在线骨骼工坊](https://mizy.github.io/pixel-isekai/tools/skeleton/studio/) · [制作与接入手册](docs/art/rig-studio.md)
- 源码：<https://github.com/mizy/pixel-isekai>

[游戏系统设计 V2](docs/design/game-spec.md) · [系统架构](docs/project/game-system-map.md) · [完成度与验收](docs/project/pixel-isekai-todo.md)

## 运行

```bash
pnpm install
pnpm dev          # http://localhost:5183
pnpm build && pnpm preview   # 或 pnpm preview --port 5184 --strictPort
```

## 文档

[完整目录与维护边界](docs/README.md) · [玩家指南](docs/design/player-guide.md) · [系统架构图](docs/project/game-system-map.md) · [唯一执行清单](docs/project/pixel-isekai-todo.md) · [版本记录](docs/project/releases.md)

开发者可从[技术架构](docs/technical/architecture.md)、[领域协议](docs/technical/modules/README.md)和[提交与发布检查](docs/technical/release-gate.md)进入。正式游戏和工坊试播需要 WebGPU 以及 HTTPS 或 localhost。
