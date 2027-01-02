# 七槽部件源

新增部件时同步登记[性别、年龄和来源依据](../characters/metadata/part-tags.json)。源图和清单变更后运行 `pnpm parts:inventory`，按[批次复核与试装](../../docs/project/actor-factory-assembly.md#当前可用范围)检查。

先按[多体型验收方案](../../docs/project/dot-character-benchmark.md)选择底模、体型和素体。生成人脸或基础身体部件先读[独立量测协议](../../docs/project/dot-face-body-benchmark.md)。成年女性正面同体型 AI 穿戴制件先取[米拉 V1 参考包](../characters/references/mira/v1/manifest.json)和[生成与量化方案](../../docs/project/dot-mira-atom-benchmark.md)。传同槽透明图、相邻部件和整人图，保留画布、尺寸及定位信息。不同款式先确定可变区域。其他方向或体型需要单独确认。

每个款式独立引用，以槽位和款式 ID 联合标识。同批次同槽资源打包成一页。方向顺序为 down、se、right、ne、up，运行时镜像出另外三向。原始设计放在 ../characters，角色搭配源只改 ../characters/cast.json。装备数值留在 src/data，外观引用只改 ../equipment/appearances.json。

| 目录 | 槽位 | 骨点 |
|---|---|---|
| faces、hair、hats | face、hair、hat | head |
| coats | coat | body，可成对加 nearArm、farArm 与 nearHand、farHand |
| skirts | skirt | skirt |
| socks | socks | near、far，分段视角加 nearBoot、farBoot |
| shoes | shoes | 整腿视角 near、far，分段视角 nearBoot、farBoot |

bodies 保存五向体块和 profiles.json 的四体型参数，expressions 保存头像原画和锚点。对白表情通过独立时间曲线驱动，见[动作源](../animation/README.md)。

## 批量制作

1. 按[参考图流程](../../.agents/skills/pixel-character-factory/references/reference-parts.md)生产，按槽位各自装入同名透明 PNG 和 JSON 数组。例如在 hats 放入 summer.png 和 summer.json。名称使用小写字母开头，后续允许小写字母、数字、下划线和短横线。单页上限 4096 × 4096。common 和 town 是启动页专用名。
2. 参照 [Dot 帽子批次](hats/dot-headwear.json)。每款提供 slot、id、name、views。uv 是像素裁切矩形，box 是相对骨点的偏移和尺寸。按真实遮挡标记 hideHair。不得把缺向、全透明图块或错误骨点当作空槽。已有章节单件描述可引用 chapter-one 的原始 PNG，无需复制原图。
3. 在角色 slots 或装备外观表引用同槽 ID。省略槽保留原搭配，none 主动隐藏。举例，mage-trousers 同时覆盖 socks 并隐藏原鞋。装束复用无需复制文件。
4. 从仓库根目录运行以下命令。第一条在临时目录构建并校验角色包，成功后替换正式目录。第二条从空目录再建并比对。不要在同一工作区并发运行两次。

```sh
D=.agents/skills/pixel-character-factory/scripts
node "$D/rebuild.mjs"
node "$D/rebuild.mjs" --check
```

检查 .verify/cast/atoms.json 中缺件、默认槽、同款、未使用款和重复纹理。再到 Studio 检查原角色与第二个适配角色的八向动作。正式输出禁止手改。
