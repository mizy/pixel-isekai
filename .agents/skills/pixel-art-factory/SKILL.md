---
name: pixel-art-factory
description: 为《像素尽头》制作和验收高清 2D 实时骨骼动画、分层角色、怪物、手持武器、场景纹理和美术资源批次。用于创建动作、重绑部件、检查握持与滑步、制作正交转台、在手机横屏及战斗回放审片，以及维护旧怪物图集。
---

# 像素尽头 · 高清 2D 美术工厂

在项目根目录运行。以游戏中当前角色与材质为准。美术风格有像素气质，人物主资产是原分辨率透明部件、骨骼和连续关键帧。保留可编辑母版、半透明轮廓与纹理细节。不要把高清身体压成 24×32，也不要用整张立绘旋转代替关节动作。

## 选路径

- 新人物、人形怪、同伴与技能动作用 `rig`。先看 [骨骼与动作](references/production.md)，优先沿用当前皮肤、手掌和游戏时钟。
- 新异形怪用 [creature 分层骨架](references/creatures.md)。先用工厂出样，遇到通用问题补回归并修工厂，再从配方重建。
- 武器、灯具、地图材质、原画与既有异形怪看 [资源生产](references/materials.md)。旧图集只走兼容验收。七个参考项目的设计取舍和授权边界也在该页。
- 本 Skill 依赖仓库内 `scripts/art-factory/`、`tools/skeleton/studio/`、`tools/art/factory/` 和本机 Chrome。无需下载外部模型或仓库。

## 生产与审片

1. 从 `scripts/art-factory/batch.json` 复制所需条目到新的 JSON。用稳定英文小写 id 及不同角色槽位。每批起新名，例如 `dawn-v2`。路径相对项目根目录。
2. 运行 `pnpm art:factory build dawn-v2 path/to/recipe.json`。省略配方参数会生产仓库示范批。失败保留现场，修复后用新批次重建。程序只会为通过检查的批次写 `receipt.json`。
3. 运行 `pnpm art:factory verify dawn-v2` 核对文件摘要。使用现有开发服务，或运行 `pnpm art:review` 并打开 `http://127.0.0.1:5194/tools/art/factory/?batch=dawn-v2`。选择角色、切动作、慢放、逐帧检查关节和实战回放。证据在 `.verify/art-factory/dawn-v2/`。
4. 实际查看 844×390 和 568×320 图。重点判断轮廓、自然重心、握持、遮挡、视角、颜色与光源。对照现有户外和室内资源。自动门禁不证明艺术质量。分别说明原图、自制部件、动作曲线、已验收的绑定与未知项。
5. 确认入库范围后用 `pnpm art:factory collect dawn-v2` 归档到 `art-source/factory/dawn-v2/`。审片地址追加 `&collected` 可直接读归档。复制前后均校验，不覆盖旧批次。候选入库、正式场景注册、战斗判定、发布分别处理。不要修改 Dot 的工作树。

输出时给出可打开的审片链接、动作和方向、文件位置、实际采样数、未解决的问题。若只是验收，无需重造美术或录视频。
