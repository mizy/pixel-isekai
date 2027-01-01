# 角色资产库与试装

批量入库前运行 `pnpm benchmark atoms <批次名>`，按[画面基准](../../pixel-benchmark/references/atoms.md)检查五官、部件可见性、跑步断层和审片图。

## 对话和表情

游戏与 Studio 调用 `paintActorPortrait`，从当前搭配的正面待机骨骼采样头肩。面部绘制后叠加口型与眼睑，再按原遮挡顺序绘制前发和帽子。请在「预览搭配」切换服饰并检查说话、思考、惊讶、标点停顿和眨眼。无需为每套衣服制作表情半身图。

新脸沿用对应素体的五官位置。偏离时在 `art-source/actor-parts/expressions/parts.json` 增加 `face:部件ID`，精调头层使用 `binding:绑定ID`，面发帽配套的专用裁片用 `fitted:部件ID`。正面头图局部坐标归一化为 200 × 200，数组依次为嘴心 x、y，左眼 x、右眼 x、眼高 y、眼半宽、眼半高、嘴半宽、眼睑肤色、面颊肤色。动作参数归属 `art-source/animation/expressions/`。执行 `node .agents/skills/pixel-character-factory/scripts/appearance.mjs` 和 `node --test tests/integration/atomic-portrait.test.mjs`。

## 主角原装的五向拆件

主角原画或裁切变更时，先执行 `node .agents/skills/pixel-character-factory/scripts/dawn-parts.mjs`，检查五个分类的 dawn 源文件，再执行下方重建命令。该脚本会覆盖同名 PNG 和 JSON。普通换装无需重切。风巾、手套与衣摆属于长衣，裤脚和靴口分开。

原装部件的 binding 对应精调工程的分层。匹配时保留枢轴、遮挡、动态风巾、替换拳和剑柄。换脸或换发时拆开头层，换裤或换靴时拆开腿层。其他体型使用公共挂点。新款勿照抄原装绑定。回归执行 `node --test tests/integration/dawn-assembly.test.mjs`。

## 批量入库

人形正式资产唯一入口是共享部件与搭配。已登记角色只改搭配。设计稿、拆件、补绘和临时验收分别保留在原稿目录与 .verify，禁止发布每人一套图集。更多见[参考图快速生产](reference-parts.md)。

1. 新款放在 `art-source/actor-parts/<分类>/<批次>.json` 与同名透明 PNG 中。批次名和款式 ID 使用小写英文字母开头，后接小写字母、数字、下划线或短横线。每张最大 4096×4096，可分批扩展。每份 JSON 为数组，同槽 ID 全库唯一。每款含 slot、id、name 和 views。固定 down、se、right、ne、up 五向，另外三向镜像。
2. views 的每个方向按骨名提供图块。例如帽子的 down 项可写 `{"head":{"uv":[0,0,96,64],"box":[-96,-128,192,128],"hideHair":true}}`。uv 为源图左上像素和宽高，box 为相对挂点的左上偏移和绑定宽高。帽子可遮发，衣装可指定 mode、shoulderX、hideBelow。参照 public/assets/actors/catalog.json 的对应骨点，避免复制绝对站姿坐标。
3. 在仓库根目录执行以下命令。重建前确认原稿目录含所有保留批次，已移除批次的生成页会清理。校验失败先修复源数据。换装输入接受单条或数组，默认只校验，写入需要 --apply。新地图角色先在 src/assets/atlases/resident-identities.json 追加稳定 actorId、cell、baseCell，并在 art-source/characters/cast.json 登记同名体型与空 slots。保持已有格号和剧情 ID 不变。

```sh
D=.agents/skills/pixel-character-factory/scripts
node "$D/rebuild.mjs"
node "$D/cast.mjs" outfits.json
node "$D/cast.mjs" outfits.json --apply
node "$D/audit-atoms.mjs"
```

| 槽 | 挂点 |
| --- | --- |
| face、hair、hat | head |
| coat | body、nearArm、farArm、nearHand、farHand |
| skirt | skirt，运行时按腰带分段 |
| socks、shoes | near、far，侧向按 nearBoot、farBoot |

缺件先省略该槽，已有槽继续显示。五向不齐、重名、空图和越界不能入库。搭配示例见 [cast.json](../../../../art-source/characters/cast.json)。正式载入缺款会使用默认件，写入时拒绝错误引用。头盔遮发依据部件属性，儿童缩放依据体型。

## 生产

- 新人形沿用 build.mjs 与 finish.mjs 流程。按[五向标注](standing.md)提供 wear 和补绘。closet.mjs 按身份和骨名提取源矩形、枢轴、静态挂点。身体上衣包含双臂和袖口，裙摆沿腰带固定为六段。侧向鞋子跟随小腿，正背沿整腿投影。动作由目标骨架提供。额外拆出的图块写入 wear.png，未改变的图块直接引用已有图集。
- 批次输出 wardrobe.json、rest-方向.png 和已有 comparison.json。每向用源站姿与分件、校准目标与导出待机、校准目标与换装重组三组对照。重组要求轮廓交并比超过 97%，前景平均色差小于 10，身高误差至多 2%，肩腰各取邻近行宽中位数，误差至多 3%，足底误差至多 1 像素。头身比沿用体型检查。静态指标无法判断动画节奏和遮挡观感。
- --verify-only 仅输出临时证据。正常候选完成现有审查后通过 register 更新当前索引。候选原稿不作为正式部件。体型不一致仅供查看，不能直接试穿。

## 米拉与女性素体

- 在仓库根目录运行 `node .agents/skills/pixel-character-factory/scripts/wardrobe.mjs` 可重建已校准的女性基准库。产物为 public/assets/actors/bodies/female-base.json 和 female-base.webp。独立拆件仅用于生产和离线原画比对。原画对比的校准图片仅在本机批次与正式纹理、动作一致时读取。
- art-source/characters/female-base/wardrobe.json 保存来源、五向头发帽檐遮罩和搭配引用。base.png 为确认参考，parts.png 保留底衣，accessories.png、outfit.png 和 mira.png 提供独立部件及补绘。新增组合只写 slots，标记 candidate 后进入试装候选列表。
- 在与正式搭配对照视图中，左侧是正式搭配，右侧是预览搭配。接待姿势复用原版关节轨道，换件时只替换相关骨点。其他动作使用女性模板。摘帽后换用完整发顶，卸上衣保留下装。镜像三向仍需检查非对称帽饰。
- 自定义槽遵循 over 叠加、replace 替换、coat 领口裁切、boot 靴口裁切。肩部偏移沿胸廓局部坐标移动整条袖链，靴底匹配足底。组合头与脸、发、帽互斥，组合腿与袜、鞋互斥。

## 拼装工作台

Studio 支持七槽临时试装。选择角色，再选择槽位及已入库部件。换件沿用当前镜头与时间，预览、动作试玩和对白共享搭配。支持逐槽恢复原装。刷新恢复默认搭配，正式搭配仍通过脚本更新。

```mermaid
flowchart LR
  S[AI 维护五向分件工程] --> K[rebuild.mjs]
  K --> A[正式共享图集]
  AI[AI 维护单角色 JSON] --> V[cast.mjs 校验]
  V -->|明确应用| C[cast.json]
  C --> L[loadAssembly]
  A --> L
  L --> R[sampleActorRig]
  R --> G[地图角色]
  R --> W[Studio 实时试装]
```

从仓库根目录执行，脚本位于 `.agents/skills/pixel-character-factory/scripts/`。

1. 保留 `resident-identities.json` 的身份与格号。以 `art-source/characters/cast.json` 现有单条记录为输入。七槽为 face、hair、hat、coat、skirt、socks、shoes。壮硕和儿童复用现有骨架的体型参数。主角保留精调战斗轨道，格伦复用壮硕体型。
2. 新增图块后重建 `rebuild.mjs`。罗兰的可编辑护甲来源由 `export-gear.mjs roland <工程输出目录>` 生成，头盔独立于脸和头发，靴子与裤腿分开。
3. 运行 `node .agents/skills/pixel-character-factory/scripts/cast.mjs` 查看已知部件。传单角色 JSON 路径只校验。仅在需要写入正式数据时加 `--apply`，原子替换配置，保持其余身份和存档不变。
4. 用 `STUDIO_PORT` 指定本地 Studio 端口。执行 `check-cast.mjs` 对照游戏模块和工作台的八向采样，再执行 `check-closet-ui.mjs` 核对双宽、试玩、刷新和无写入。临时证据在 `.verify/cast/`。单帧匹配不能替代实景遮挡和完整动作审片。

体型调整只改 `art-source/actor-parts/bodies/profiles.json`。衣装映射见[部件原稿](../../../../art-source/actor-parts/README.md)。男女基础包不存动作表，重建顺序见[独立轨道](../../../../art-source/animation/README.md)。
