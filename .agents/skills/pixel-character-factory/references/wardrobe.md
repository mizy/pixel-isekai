# 角色资产库与试装

批量入库前运行 `pnpm benchmark atoms <批次名>`，按[画面基准](../../pixel-benchmark/references/atoms.md)检查五官、部件可见性、跑步断层和审片图。

## 对话和表情

游戏与 Studio 调用 `paintActorPortrait`，从当前搭配的正面待机骨骼采样头肩。面部绘制后叠加口型与眼睑，再按原遮挡顺序绘制前发和帽子。请在「预览搭配」切换服饰并检查说话、思考、惊讶、标点停顿和眨眼。无需为每套衣服制作表情半身图。

新脸沿用对应素体的五官位置。偏离时在 `art-source/actor-parts/expressions/parts.json` 增加 `face:部件ID`，精调头层使用 `binding:绑定ID`，面发帽配套的专用裁片用 `fitted:部件ID`。正面头图局部坐标归一化为 200 × 200，数组依次为嘴心 x、y，左眼 x、右眼 x、眼高 y、眼半宽、眼半高、嘴半宽、眼睑肤色、面颊肤色。动作参数归属 `art-source/animation/expressions/`。执行 `node .agents/skills/pixel-character-factory/scripts/appearance.mjs` 和 `node --test tests/integration/atomic-portrait.test.mjs`。

每张脸同时在 `art-source/actor-parts/expressions/views.json` 标定斜前 se 和右侧 right。按运行时头层完整 UV 归一化到 100 × 100，裁片透明边距保留。数组依次是嘴心 x、y、嘴半宽，近眼中心 x、y、半宽、半高。斜前再加远眼中心 x、y、半宽。看不到嘴时前三项写零。左向自动镜像，斜后和背面保留原图。需要单独校准正面裁片时同表加 down。使用 `node --test tests/integration/actor-preview.test.mjs` 复核，最后在工厂切换方向看眼睑、嘴角、刘海与侧脸轮廓。

## 批量入库

人形正式资产唯一入口是共享部件与搭配。已登记角色只改搭配。设计稿、独立件、补绘和临时验收分别保留在原稿目录与 .verify，禁止发布每人一套图集。更多见[参考图快速生产](reference-parts.md)。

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

## 五向部件映射

按[独立生成与返修](reference-parts.md)准备同向分件。正式七槽按上表映射。离线袖子和手套分别绑定肩与腕，导出时对应 coat 下的臂和手。内衬随所属衣摆，鞋靴沿踝点匹配足底。使用目标骨架的动作。衣装更换不写入脸、素体或动作数据。先卸装复核露出的区域，再验正式资源。

## 米拉与女性素体

- 在仓库根目录运行 `node .agents/skills/pixel-character-factory/scripts/wardrobe.mjs` 可重建已校准的女性基准库。产物为 public/assets/actors/bodies/female-base.json 和 female-base.webp。独立部件仅用于生产和离线原画比对。原画对比的校准图片仅在本机批次与正式纹理、动作一致时读取。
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

正式运行时体型调整只改 `art-source/actor-parts/bodies/profiles.json`。衣装映射见[部件原稿](../../../../art-source/actor-parts/README.md)。男女基础包不存动作表，重建顺序见[独立轨道](../../../../art-source/animation/README.md)。

### 同体型复用动作

新增同体型人物只登记体型、部件和必要的个人比例。禁止按角色或上衣 ID 选择待机、走路、跑步轨道。先用匿名素体试装，替换上衣和鞋，检查背面摆臂、斜向肩腰、侧向肘点与脚底。领口挂点与腰部枢轴的差异由 retarget.ts 处理。独特剧情动作仍单独登记。

新增体型时在标准注册表声明对照样本并提供五向骨点与外观绑定。运行 `node tools/art/hero-four/publish.mjs` 生成体型数据。同一体型的多套皮肤必须保持共用骨点变换和层序一致。运行 `pnpm benchmark characters body-check quick` 检查 characters/locomotion.json，并运行 `node --test tests/integration/actor-anatomy.test.mjs` 验证换装和无标定图集投影。
