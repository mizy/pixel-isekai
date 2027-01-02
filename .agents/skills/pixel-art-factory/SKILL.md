---
name: pixel-art-factory
description: 为《像素尽头》制作和验收高清 2D 实时骨骼动画、分层角色、怪物、手持武器、场景纹理和美术资源批次。用于创建动作、重绑部件、检查握持与滑步、制作正交转台、在手机横屏及战斗回放审片，以及维护旧怪物图集。
---

# 像素尽头 · 高清 2D 美术工厂

居民人设、八向分件、表情与自动验收统一使用[角色工厂 Skill](../pixel-character-factory/SKILL.md)。

制作四向人物、复核接地与姿势替换、扩充动作库时，先读[标准动作与调试](references/standard-motion.md)。

主角换装先按[纸娃娃流程](../mz-animate/references/wardrobe.md)验证分件、动作和搭配。需要用透明分件制作可编辑的骨骼动画、网格形变或表情时，转到 [MZ Animate](../mz-animate/SKILL.md)，在游戏仓库根目录用 `pnpm mza` 调用[独立动画工具](../../../tools/art/hero-motion/README.md)。导出后回到工厂核对角色、装备、命中帧和滑步，审片通过后再决定入库。

在项目根目录运行。先读[美术总规范](references/art-direction.md)，按资产种类选择配方。保留当前游戏身份、原始透明部件和连续骨骼动作。

```text
母版与配方 → generate → layers / rigging / motion / textures
                                   ↓
项目采样器、战斗仿真 → preview + validation → 回执 → export / 归档
```

| 生产对象 | 规范 | 起步配方 |
| --- | --- | --- |
| 主角、同伴、人形 NPC | [角色装配](references/character.md) · [动作](references/animation.md) | [character](templates/character.json) |
| 异形怪、精英、首领与旧图集 | [怪物](references/creature.md) · [对局协议](references/creatures.md) | [creature](templates/creature.json) |
| 武器与附件 | [握点、转台、Blender](references/weapon.md) | [equipment](templates/equipment.json) |
| 场景纹理与地块 | [环境](references/environment.md) | [environment](templates/environment.json) |

## 场景组件制作与验收

制作场景原子、组合物件、预制体或场景动效时，先读[场景组件 Benchmark P0–P1](references/scene-benchmark.md)。冻结独立标准原画与逻辑挂点，保留可替换的独立部件和阴影，再用 Scene Kit 重新装配。制作与返修后运行 `pnpm benchmark scenes <新批名> --batch=<批次>`，提交验收前加 `--p1 --gate`。对照经确认原画时提供 `--standard=<标准文件> --lpips`。检查双密度、错误换件、错层负例、差异热图、游戏空间、天气、动效和千件同屏证据。缺证据保持 PENDING，禁止将历史图复现、局部得分或不同设计间的比较当作整体验收。

## 生产一批

复制模板到工作配方，路径相对项目根目录。每次使用新批名。以下示例只生产信使，省略条目 ID 会选中整份配方。

```sh
D=.agents/skills/pixel-art-factory
B=courier-v1
node "$D/scripts/run.mjs" plan "$B" "$D/templates/character.json" courier
node "$D/scripts/run.mjs" build "$B" ".verify/art-factory/plans/$B.json"
node "$D/scripts/run.mjs" verify "$B"
pnpm art:review
```

打开 [审片台](http://127.0.0.1:5194/.agents/skills/pixel-art-factory/preview/index.html?batch=courier-v1&asset=courier)，替换批名和 ID。按[质量标准](references/quality.md)检查双宽、回放和实景。证据在 `.verify/art-factory/<批名>/`。确认归档范围后才用 `pnpm art:factory collect <批名>` 写入 `art-source/factory/`。登记、战斗改动和发布需单独处理。

## 依赖和边界

脚本与[审片台](preview/index.html)由本目录维护。旧命令 `pnpm art:factory` 与旧审片链接继续可用。历史配方及示范批在 `scripts/art-factory/`。本工具调用项目骨骼编辑器、战斗仿真、回放和游戏公开采样器，需本机 Chrome。游戏运行不依赖工厂。无需下载外部模型或示例素材。[外部参考与使用边界](references/materials.md)。

## 专项入口

制作元素、粒子、流体、波动与技能视觉原子时，转到独立[特效工厂 Skill](../pixel-vfx-factory/SKILL.md)，不在角色或场景配方重复特效规则。

运行 `pnpm skill:check art-factory`。范围见[测试清单](check.json)，加 `--list` 只查看文件。专项不能替代完整门禁。
