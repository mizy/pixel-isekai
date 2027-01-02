# 独立部件生产入口与验收

查已有身份、体型和七槽库存。换搭配直接复用已有 ID。缺件按[逐件生成与返修](reference-parts.md)制作，候选及失败证据存入独立的 .verify 批次。原画、独立源件、装配清单和评审图分开保存。

## 标准样本复测

以下命令只针对[标准体型和 M0 双套样本](standing.md)，不会自动读取任意新角色。只复核当前结果时跳过构建，直接运行两个 verify 和 refs。更换批次名。构建会重写 candidate 或 hero/kit，修改前保存对照图，不将试验件写入已确认的样本。

```sh
B=art-source/characters/references/profiles/standards
node "$B/build.mjs"
node "$B/hero/build.mjs"
node "$B/hero/review.mjs"
node "$B/verify.mjs"
node "$B/hero/verify.mjs"
pnpm benchmark characters fit-01 refs
```

- 素体读 types、骨点和独立脸层。主角由 hero/parts.mjs 读 identity、modern、guild 独立件板，hero/build.mjs 编排。改部件板时核对格界、方向、实际像素和挂点。hero/hands.mjs 的腕口曲线只适用于该版袖图。新款直接输出独立的袖与手套。
- hero/replay.mjs 只用清单和独立 PNG 重拼，hero/review.mjs 单独读取原画做对照。refs 复测当前标准包，按[画面专项](../../pixel-benchmark/references/atoms.md)另传人脸、素体或支持的单层候选。未被脚本加载的款式不得引用主角通过率。
- 新款对照同槽件和宿主，展示五向、单件、卸装、跨宿主试穿和修改前后。注明来源、未确认视角与未验证动作。按[角色资产库](wardrobe.md)映射正式槽位，获准接入后再检游戏尺寸、八向动作、镜像饰品、持物点、对白与支撑脚。静态参考通过不等于正式发布。
- 四足沿用[四足步态](animal.md)，不套人形比例。
