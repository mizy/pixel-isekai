# 正面行走候选与复核

[定稿 V5](../../../art-source/hd-pair/front-walk-v5/README.md) 以冻结输入为准。需要恢复时，在独立 MZ Animate 仓库按定稿指南分别指定 hero/input.json 和 mira/input.json。制作新候选时从游戏根目录运行下列命令，使用相邻的 mz-animate 开发依赖。

```sh
RUN=$(node tools/art/front-walk/build.mjs)
node tools/art/front-walk/review.mjs "$RUN"
for actor in hero mira; do
  for file in atlas.png frames.json; do
    cmp "art-source/hd-pair/front-walk-v5/$actor/$file" "$RUN/$actor/atlas/$file" || exit 1
  done
done
```

脚本读取冻结的 front-walk-v5 的分件和布局，调用包根 frontPerson、checkFrontWalk 与 command。每次输出到新 .verify 目录。审片脚本在 Chrome 使用游戏 WebGPU 渲染器和工具导出的适配器。比较差异时保留原稿和候选，未经新验收不得更新 V5。游戏启动和资产登记不受影响。
