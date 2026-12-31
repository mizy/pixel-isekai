# 骨骼工坊 · 从分件到可播放动作

本页维护存量角色工程和 NPC 自定义动作。新高清角色制作见[四向骨骼动作库](../../tools/art/hero-four/README.md)。

[角色绑定](character-rigs.md) · [架构图 5](../technical/architecture.md#图-5--三视图骨骼与-ai-局部重绘) · [示例项目](../../tools/skeleton/studio/courier.json) · [命令示例](../../tools/skeleton/studio/courier-ops.json)

## 在浏览器中创作

直接打开[在线骨骼工坊](https://mizy.github.io/pixel-isekai/tools/skeleton/studio/)，或在仓库根目录执行 `pnpm studio` 后打开[本地工坊](http://127.0.0.1:5186/tools/skeleton/studio/)。游戏和工坊分别启动。进入游戏不会预下载编辑器和示例。工坊草稿只存在当前浏览器和站点中，跨站点编辑请先保存 JSON。CLI、测试服务器和未审核的角色映射不随网页发布。

1. 点「载入萤灯信使示例」，按空格播放「举灯示意」。左右箭头逐帧查看，正、右、背、左切换视角。「游戏试播」默认使用实时骨骼。把进度条拖到第 7 帧，切换到「烘焙图集」比较灯柄与手掌。换向和切换模式保留进度。试播复用游戏场景与 PixiJS 8 WebGPU 渲染器，窗口内显示实际后端。设备不可用时显示 WebGPU 要求，关闭试播后仍可编辑和导出草稿。
2. 点「新建角色」，修改名称、选择基础人形和武器。「下载模板」提供分件表、关节参考、布局和提示词。「导入分件」会一次替换 12 个部件。也可选中单骨，替换 PNG 或 WebP 并修改轴心。
3. 选择手套后按左侧加号添加子骨骼，绑定装备图片。手套子骨的位置原点在手掌。用「绑定姿势」调所有动作共用的偏移，用「关键帧」调当前动作。旋转工具横向拖动增减角度。撤销和重做支持 ⌘/Ctrl Z 和 Shift Z 组合。
4. 「新动作」选择基础姿势，设置总帧、FPS、循环。界面帧号从 1 起，JSON 从 0 起。拖动关节或调整右侧数值写键。相邻键线性插值，循环跨首尾，非循环保持端点。只有一键时整段保持该偏移。改短动作前先删除超出范围的键。
5. 保存 JSON 可带走全部动作与内嵌贴图。「当前动作」附带引导图、遮罩、关节和源项目。「角色包」可设置目标角色并导出全部游戏动作。浏览器只保留一份本地草稿，切换项目前请保存重要作品。项目图片较大时可能超过本地存储额度。

## 分视角调整

先在「三向共用」中做好动作，再切换「正面微调」「侧面微调」或「背面微调」。左右方向共享侧面轨道。带 Δ 的位置、角度和贴图轴心叠加在共用值之上。时间轴的菱形只标记正在编辑的轨道。删除某一方向的键会保留共用键。「重置当前视角绑定」只清理选中骨骼的视角绑定修正。

默认绘制顺序跟随实际姿势。手中物品先于手套绘制，帽饰跟随头部，武器随近远手改变遮挡。局部的显示、隐藏和绘制顺序优先于共用设置。若背面提灯穿过衣摆，可单独把背面提灯置于底层。以下操作适用于示例角色，正面第 7 帧和侧面第 7 帧互不覆盖。

```json
[
  {"op":"setView","id":"lamp","view":"up","order":"back"},
  {"op":"setView","id":"scarf","view":"up","angle":-6},
  {"op":"setKey","clip":"beacon","bone":"near-sleeve","view":"down","frame":6,"angle":-8}
]
```

## AI 分件协议

给图像工具提供 `parts.png`、`pivots.png`、`layout.json` 和 `prompt.txt`，补充角色设定及色板。输出透明 256×576 PNG，正面、右侧、背面各三行，每格 64×64，四列。三视图共用层级，视角由贴图切换，左向镜像。AI 输出必须保持每格的部件身份和枢轴。空格与碰边会拒收，仍需人工检查遮挡和颜色。原画若只有一张整身图，先补齐遮挡部分并拆件。工坊不自动向外部服务发送图片。

单骨也接受 192×64 的三视图横条，其他尺寸视作单图。导入后可在共用轴心上添加各视角的轴心偏移。重新导出模板时，红色十字和布局清单反映修正后的关节。先用姿势图引导细化，使用 editable 白区限制重绘，protected 白区保留原头部。重绘后的整幅动作图不能直接作为分件导入。

## 可复现的命令行流程

从仓库根目录运行，需要本机 Chrome。下列命令使用临时目录，保留旧项目。所有输入输出通过项目文件或 JSON 传递，浏览器「执行 JSON 指令」也使用相同的操作数组，浏览器图片字段须内嵌为 data URL。

```sh
work=$(mktemp -d)
studio=tools/skeleton/studio
cp tools/art/courier/{parts,lamp}.png "$work/"
pnpm studio:ai schema
pnpm studio:ai new "$work/base.json"
pnpm studio:ai kit "$work/base.json" "$work/reference"
pnpm studio:ai bind "$work/base.json" parts.png "$work/skin.json"
pnpm studio:ai apply "$work/skin.json" "$studio/courier-ops.json" "$work/courier.json"
pnpm studio:ai inspect "$work/courier.json"
pnpm studio:ai validate "$work/courier.json"
pnpm studio:ai export "$work/courier.json" beacon "$work/beacon"
pnpm studio:ai pack "$work/courier.json" "$work/character"
```

图片路径相对于项目文件，禁止父级路径和符号链接。每张输入图片上限 1 MiB，解码尺寸每边最多 2048。validate 负责结构校验，导出时实际解码。批处理任一步无效则整批撤销，既有文件与目录不覆盖。新增动作只需 addClip 和 setKey，换肤只需 bind。样例原画由 [原创像素绘制脚本](../../tools/art/courier/generate.mjs) 生成，提灯作为独立挂件使用。

## 输出与接入

| 文件 | 用途 |
| --- | --- |
| project.json | 可编辑源项目，保留全部动作 |
| atlas.png、attachments.json | 128 像素母版，脚底 (64,103)，三行逐帧挂点与边缘警告 |
| poses.png、editable.png、protected.png | 骨架引导、允许重绘和保护区域 |
| game-atlas.png、game-clip.json | 96 像素游戏图集和清单，脚底 (48,94)，整段统一缩放 |
| ragdoll.json | 当前动作右向第 0 帧的关节、胶囊、质量、限位和手部挂点 |
| actor-rig.json、actor-格号-parts.png | 角色包内的实时骨骼、层级、动作曲线和去重分件。仅用内置皮肤时省略 PNG |
| game-clips.json、actor-格号-序号.png | 角色包内所有烘焙动作及独立图集 |

正式接入以 [assets](../technical/modules/assets.md) 和 [animation](../technical/modules/animation.md) 的公开接口为准。新项目未指定目标时使用 studio-guest 和格号 16 试播。基础皮肤由 `character.cell` 选择，不决定最终格号。单个自定义动作按名字调用，不抢占已有角色的待机或行走。

```ts
const clips = await loadActorClips([source], loadImage)
const sheets = { ...actors, clips }
const pose = { ...standing, customClip: { id: 'beacon', seconds: 0.6 } }
const rig = sampleActorRig(sheets, source.cell, pose, origin, 1)
drawActor(ctx, source.cell, origin.x, origin.y, { ...pose, sheets }, 1)
```

示例使用独立试播资源。生产使用时把审核过的清单与现有来源一起交给加载器。调用方维护动作时钟，撤销 customClip 即恢复常规动作。无动作命中时走原有回退。重名拒绝加载。试播关闭后停止刷新。游戏不读取编辑器状态和本地草稿。

### 多角色包

在「角色包」中设置与游戏 NPC 的 spawn.id 相同的标识，并分配未使用的独立格号。命令行可在操作数组里加入 `{"op":"target","actorId":"lantern-courier","cell":16}`。保留 0–15 给原有角色，新角色使用 16 及以上。示例的基础皮肤为 0，游戏格号为 16。不同角色可以使用相同动作 ID。

`pack` 同时输出实时骨骼、烘焙图集和完整 `project.json`。文件名依清单解析。命令行使用新目录。界面导出时可取消，已取消的操作不下载文件、不写回目标设置。

### 让游戏实时驱动新角色

推荐给会换武器、需要手部挂点或有专属动作的角色使用实时骨骼。将角色包中的 `actor-rig.json` 作为只读配置，按清单将新增分件 PNG 放到 `public/assets` 下的对应位置。应用入口接受已审核的配置。以下示例假定 `courierRig` 和 `guardRig` 是两个项目导出的清单。

```ts
startBrowser({ actorRigs: [courierRig, guardRig] })
```

对已经持有资源的场景，可只绑定新角色。返回值与原批次相互独立，底图由原批次持有，释放前先停止使用新场景。无需加载任何整帧图集。

```ts
const rigs = await loadActorRigs([courierRig, guardRig], actors.skins ?? [], loadImage, actors.clips)
const audition = { ...actors, rigs }
const cell = residentCell(audition, npc)
const pose = { ...standing, customClip: { id: 'beacon', seconds: 0.55 } }
const sample = sampleActorRig(audition, cell, pose, feet, 1)
const lamp = sample?.live?.layers.find(layer => layer.name === 'lamp')
```

0.55 秒对应举灯动作的第 5.5 个零基帧，游戏在相邻键之间求解手臂与提灯。角色自身的步态按位移推进。要在会话中播放指定动作，调用角色所有者的命令，传入本次登记的只读居民视图。最后一个参数是可选的播放时长，单位为秒。到期回到原动作，省略时持续到取消或替换。旧取消函数不会打断后来播放的同名动作。

```ts
const cancel = residents.playMotion(npc, 'beacon', 2)
// 若对话提前结束
cancel?.()
```

新增居民还需要内容系统中具有同一 ID 的出生点。编辑器不会创建地图角色。已有角色仅添加手势时可指定原格号，例如米拉用 `mira / 2`，罗莎用 `rosa / 6`。工坊会自动关闭居民登记，保持原有待机和移动。同格号使用其他角色 ID 会被拒绝。对话期间手势继续计时，居民保持原地。切换场景时自动取消，旧取消函数无法中断下一次播放。不要同时注册同名烘焙动作来验收实时骨骼，完全命中的烘焙动作优先。

### 让常规居民使用烘焙图集

对同时出现的大量普通居民，建议只登记待机和行走图集，每人每次绘制只需要一张身体精灵。需要单独举灯的居民还能另外绑定实时骨骼。烘焙待机不会覆盖实时举灯。

```ts
const clips = await loadActorClips([...courierPack, ...guardPack], loadImage)
const actors = { ...baseActors, clips }
const cell = residentCell(actors, { id: 'lantern-courier', portrait: 8 })
```

正式资源只登记审核后的图集和清单。将图集放进独立资源目录，登记时将 image 解析为相对 public/assets 的路径。若 target 已设置且格号在 16 以上（含 16），以 idle 为基础且 ID 为 idle 的动作会获得 resident 标记。只有加载成功的该标记才能通过角色 ID 匹配地图居民。游戏按行走距离取 custom:walk，缺少行走时显示待机。待机缺图或无标记时沿用原有头像映射。相同格号不同角色、重复居民 ID 和重复动作会被拒绝。正式地图、角色 AI 和对话头像由内容系统独立维护。

### 防裁切与物理数据

导出前对三个方向的整段曲线扫描透明部件可见边界、旋转后的角点和关节。母版绕脚底 (64,103) 统一缩放并预留透明边。game-clip.json 中 framing.scale 记录从创作空间到图集的总倍率，framing.baseline 记录图集内实际基准线。渲染和挂点查询使用同一逆变换，避免跳跃落地或切动作时突然缩小。不能单独删除该字段，旧格式默认为倍率 1 和基准线 94。

布娃娃按钮使用当前帧，固定步长演示重力、骨长和地面约束。导出的角度限位供后续物理解算器使用，当前演示未执行关节限位、角色碰撞、皮肤跟随与起身切换。

运行 `pnpm test:studio`，检查两个角色包、同名动作隔离、WebGPU 上传与设备不可用提示、四向绘制、逐帧挂点、分件往返、编辑保存与导出。测试服务器在独立浏览器环境临时借用罗莎与罗兰的位置，分别预览信使与守卫。默认游戏入口和正式地图保持原样。

产物位于 `.verify/studio/run-*/`。查看 `report.json`、`game.png`、`live-0.png` 至 `live-39.png`、`town-webgpu.png`、`town-legacy-query.png`。解压 `character.zip`，在工坊点击「打开项目」并选择 `project.json`，可以接着编辑。

## 全角色与环境动画验证

主角和居民共 16 个基础格均可生成部件模板并重新导入。原格号附加动作保持身份，扩展居民使用第 16 格或更高的独立编号。正式游戏的招手使用与工坊一致的骨骼校验器。
