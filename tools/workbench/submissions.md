# Dot 在独立工作树预览原稿

[批次和范围](../../docs/project/dot-todo.md) · [提交前检查](../../docs/project/dot-todo.md#review-html) · [工作台](README.md)

第一章已入库的源文件存放在 `art-source/chapter-one`。正式范围以 `tools/workbench/chapter-published.json` 的 sources 为准，只有确认接入的工程才加入清单。用 `node tools/art/chapter-one.mjs` 更新游戏和工厂共用的图集、动作与索引。游戏按需加载资源。只读预览仍展示候选版本，验收时需要另行检查游戏内的交互、遮挡与事件时序。

```mermaid
flowchart LR
  A["Dot 工作树内的工程与 studio.json"] --> B["本机 Studio 只读索引"]
  B --> C["按工厂和正式 ID 合并版本"]
  C --> D["实时预览、逐向检查、独立动作试玩"]
  B --> E["支线阶段模拟"]
  D --> F["Dot 的一份验收 HTML"]
  E --> F
  F --> G["用户审样后 Codex 登记正式资源"]
```

## 第一个样例

在含工作台的仓库运行 `pnpm workbench serve`，默认读当前仓库的 `art-source/chapter-one`。独立工作树可直接用 [5231 角色工厂](http://127.0.0.1:5231/actor#actor-roland)。若需重启，在含工作台的仓库执行下列命令，按实际工作树调整路径。

```sh
export STUDIO_CHAPTER_ONE="$PWD/../pixel-isekai-dot-night/art-source/chapter-one"
STUDIO_PORT=5231 pnpm workbench serve
```

在 Dot 工作树的 `art-source/chapter-one/D02/studio.json` 写入下列数组。

```json
[
  {"factory":"actor","target":"roland","name":"罗兰持剑测试","version":"v1","kind":"motions","file":"watch.json"}
]
```

同目录 `watch.json` 的最小可动测试如下。这个样例只验证持剑、抬臂和回位，不计作 D02 交付。正式动作需包含重心、落脚和盘问衔接。

```json
{
  "weapon":"iron_sword",
  "labels":{"inspect":"抬臂测试"},
  "clips":[{"id":"inspect","base":"idle","frames":12,"fps":15,"loop":false,"keys":[
    {"bone":"near-sleeve","frame":0,"x":0,"y":0,"angle":0},
    {"bone":"near-sleeve","frame":5,"x":2,"y":-3,"angle":-36},
    {"bone":"near-sleeve","frame":11,"x":0,"y":0,"angle":0}
  ]}]
}
```

刷新后打开 [D02 版本](http://127.0.0.1:5231/actor#candidate/D02/actor/roland/v1)，或选罗兰，在版本下拉框切换游戏动作和候选。点击动作试玩进入独立场地。同一套轨道换成 `target: "geln"` 可在格伦和[铁匠铺](http://127.0.0.1:5231/scene#scene-game-room-morningstar-smithy)测试。测试完移除临时条目。不要把测试复用计作职业动作完成。

每条都要有 factory、target、name、version、kind。target 和 version 用字母开头，后接字母、数字、下划线或短横线。批次可分子目录。图片用 PNG 或 WebP。仅允许清单目录下的普通文件，引用 `../other.png`、同批重复版本或缺失纹理会提示错误。刷新重读，删去条目即可回退。只对需要工作台预览的稿件写清单。交接 HTML 仍需逐项证据，候选不会写进存档、正式资源或离线包。

## 各类稿件

| factory / kind | 填写方法 | 验证范围 |
| --- | --- | --- |
| actor / motions | file 指向上例。骨骼见 [parents](../../src/assets/atlases/rig-validation.ts)，关键帧从零开始，位移按 86 像素参考身体、角度按度。新人物通过 base 指向已有居民 | 共用骨架，试用体型不代表新人物原画 |
| actor / creature | target 用 cave_bat 等正式 ID。file 写 `{"clips":[…]}`，按 [CreatureRig](../../src/assets/atlases/creature-model.ts) 覆盖同名动作。退场用 death。新增分件要给 image、density、parts、views 和 clips | 保留未替换动作。给齐 se 和 ne 两组关节后显示八向，sw 和 nw 可覆盖默认镜像并提供独立补偿键。未提供斜向时保留原四向 |
| actor / portrait、scene / image | image 指向候选图 | 单图查看。室内实景另从场景工厂选房间，地图地表与碰撞见 [地图资产](http://127.0.0.1:5231/map#assets) |
| dress / garment | target 用 silver-coat 或 silver-trousers 等独立 ID。slot 用 coat 或 trousers。image 指向分件图，file 例如 `{"parts":{"5":[0,0,66,90,32,71]}}` | 数字键对应 [production.parts](../../src/assets/atlases/production.json) 下标。按原图集像素填左、上、宽、高、局部枢轴 X、Y。缺件沿用原装，异槽拒绝。分别选上下装后检查八向三连 |
| weapon / weapon | base 用 iron_sword 等。image 指向武器图，file 例如 `{"rect":[0,0,64,224,32,196],"density":4,"tipLength":188}` | 矩形同服装，枢轴在握点，刀尖朝上。长度按源图像素，density 为每逻辑像素的源像素数。剑类可切换试用角色 |
| skill / effect | target 用正式技能 ID，file 例如 `{"flight":0.45,"radius":42,"color":"#ffcc44"}`。fire 支持 clips 中首个动作作为露娜示范 | 施放、挥空、中断和时序。只验证表现，判定、消耗和伤害另验 |
| actor、dress、weapon、scene、skill / project | views 填各朝向的 MZ 工程目录，例如 `{"down":"front","right":"side","up":"back","se":"front-side","ne":"back-side"}`。各目录含 project.json 和纹理，动作名及时长一致。可给 `"feet":{"down":[352,1041]}` 校准脚点 | 原工程独立实时渲染。缺 left、sw、nw 时镜像对应右向，可提供独立工程覆盖。缺斜向的稿件仍需补齐后再交八向证据 |
| quest / quest | file 指向下文配置 | 可跳阶段、重置和无界面模拟 |

[米拉对照](http://127.0.0.1:5231/actor#actor-mira) 可选主角、米拉与罗兰，同一地线比较体型和转向。米拉正面行走与其他方向共用高清角色包。居民斜向为侧身分件的肩、头、步态投影，待独立高清素材替换。动作预检与高清美术审样分开记录。

## 支线正反例

清单项用 `{"factory":"quest","target":"sample","version":"v1","kind":"quest","file":"steps.json","name":"步骤测试"}`。同目录 steps.json 如下。终点必须明确 complete，所有节点必须可达且可完成。

```json
{"minStage":3,"start":"ask","steps":[
  {"id":"ask","text":"接取","next":{"take":"return"}},
  {"id":"return","text":"交付","next":{"give":"done"}},
  {"id":"done","text":"结束","complete":true,"next":{}}
]}
```

在[任务工厂](http://127.0.0.1:5231/quest)选候选和步骤，切换前置后执行。命令行使用同一个 STUDIO_CHAPTER_ONE 环境变量。多版本时把 sample 换成完整的 `candidate/C02/quest/sample/v1`。

```sh
pnpm review quest sample stage=2 take
pnpm review quest sample stage=3 at=return give give
```

第一条停在 ask，第二条只完成一次。现场状态由预览实例持有，切换项目即释放。测试用的跳步不证明正式奖励、背包、存档与剧情衔接已经接通。
