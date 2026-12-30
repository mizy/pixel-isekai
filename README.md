# 像素尽头 · Pixel's End（v1.15.8 · 守住这一页）

[开发接手](STATUS.md) · [长期路线](ROADMAP.md) · [执行清单](TODO.md) · [能力矩阵](benchmarks/MATRIX.md) · [架构决策](docs/decisions/README.md)

本地基础版用 `pnpm dev` 启动。B 打开行囊，装备页 R 卸下或装备武器，角色页 A / D 和技能页 Enter 先预览再确认，X 撤销。详见[玩家指南](docs/design/player-guide.md)。

在这款 PixiJS 8、WebGPU 和 TypeScript 制作的俯视角冒险游戏中，一位插画师掉进自己从少年时代画到今天的晨星镇。带着现代冲锋衣从零开始，在公会接委托，学习画术，探索腐朽地牢。第一章后从星界传送门前往失色河谷，找到断剑与遗忘画室，决定被擦掉的角色的命运。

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

[游戏系统设计 V2](docs/design/game-spec.md) · [完整目录与维护边界](docs/README.md) · [玩家指南](docs/design/player-guide.md) · [系统架构图](docs/project/game-system-map.md) · [唯一执行清单](docs/project/pixel-isekai-todo.md) · [版本记录](docs/project/releases.md)

开发者可从[技术架构](docs/technical/architecture.md)、[领域协议](docs/technical/modules/README.md)和[提交与发布检查](docs/technical/release-gate.md)进入。正式游戏和工坊试播需要 WebGPU 以及 HTTPS 或 localhost。
