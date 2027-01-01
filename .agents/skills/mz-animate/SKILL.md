---
name: mz-animate
description: 在游戏项目中调用独立的 MZ Animate 制作工具，制作演出、授剑跟练和失衡变体，为主角动作和换装生成候选产物。
---

# MZ Animate 游戏接入

**角色只描述搭配，装备只引用外观，动作只操作骨骼，渲染器只负责拼装和绘制。**

批量加款先读[部件原稿](../../../art-source/actor-parts/README.md)，增加动作先读[独立轨道](../../../art-source/animation/README.md)。修改武器先读[武器与副手](../../../art-source/weapons/README.md)。按[目录职责](../../../docs/decisions/021.md)改源文件。禁止把动作复制进角色、把数值写入图块、为 Studio 另建渲染分支或手改烘焙结果。

正面行走先看本页「高清正面步行」。其他通用制作流程、SDK、样例和测试由同级独立仓库 `../mz-animate` 维护。按[接入说明](../../../tools/art/hero-motion/README.md)配置本地依赖。从游戏根目录运行 `pnpm mza schema` 检查引用。通用任务读取独立仓库的 `.agents/skills/mz-animate/SKILL.md`，在该仓库执行其命令。

主角动作和换装使用[游戏分件与验收规则](references/wardrobe.md)。从游戏根目录执行以下命令，审片通过后再由美术工厂决定入库。

```sh
RUN=$(mktemp -d)
pnpm mza:hero "$RUN/hero"
pnpm mza:check "$RUN/hero"
```

## 演出与动作变体

制作落地起身、多人示范、失衡和收势，或在演出工厂审片，读[演出动作接入与验收](references/cinematics.md)。通用变体参数和限制查同级仓库 `../mz-animate/.agents/skills/mz-animate/references/variation.md`。

## 高清正面步行

主角已确认 [V5 定稿](../../../art-source/characters/front-walk-v5/README.md)。恢复旧稿和制作新候选按[复核脚本](../../../tools/art/front-walk/README.md)区分。正面参考取原像素帧，保留已确认分件。到同级 mz-animate 仓库的 .agents/skills/mz-animate/SKILL.md 按当前阶段读取一份指南。游戏保留角色配置，模板、检查和渲染适配由独立包提供。当前仅确认正面行走。
