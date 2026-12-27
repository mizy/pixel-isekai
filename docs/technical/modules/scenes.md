# 场景 · scenes

[模块索引](README.md) · [目标目录](../../../src/scenes/) · [架构契约](../architecture.md)

公开入口为 `src/scenes/index.ts`（目标协议）。允许直接依赖：ui、animation、effects、graphics、audio、world、characters、combat、dialogue、assets、data、input。

| 契约 | 约束 |
| --- | --- |
| 输入 | 模式、区域、游戏公开接口 |
| 输出 | 场景实例、退出结果 |
| 独占状态 | 标题、序章、大世界、地牢与结局各自的订阅和资源租期 |
| 副作用与清理 | 退出取消任务、退订、释放场景引用 |
| 验收场景 | 进出地牢两次，命中只播放一次 |

## 内部目录

`dungeon/`、`ending/`、`overworld/`、`prologue/`、`title/`。仅供本领域内部组织实现。

## 运行时调用

createSceneSnapshot 复制世界、地牢或失色河谷的相机、角色与投射物。buildWorldSceneInput 将快照、图集和区块查询转换为 SceneInput。场景只向渲染层交付画面描述，无法发出战斗事件。切换区域时先让旧命中订阅失效，再清理粒子、飘字、弧光、目标和待执行动作。图形宿主的首帧提交前重新查询当前场景，避免异步初始化完成后显示旧区域。

主世界和地牢共享 `monsterFrame(selection)` 查询。快照携带预警状态，场景将擦除团（eraser）和哥布林王的可用帧放入按深度排序的精灵列表。缺少查询或返回 null 时由原画布绘制，避免漏画和重复绘制。新增场景只需提供同一查询，无需拥有帧缓存或访问角色实例。

## 标题、地牢与终章的调用边界

应用从 `src/scenes/index.ts` 导入以下接口。它持有会话、选择位置和确认框，每步只消费一次点击。场景函数使用当步参数，不保存回调或注册命中监听。

- `title/` 的 `titleMenu(selection, timestamps, summary)` 只为最新槽位查询摘要。同一时间优先首槽。应用先取 `titleKeys(pressed)`，再把按键和点击交给 `titleNavigation`。`slotNavigation` 返回按输入顺序执行的操作，确认框打开时只处理切换和确认或取消。`slotAction` 根据模式和占用情况决定读取、新建、提示或请求确认。读写、导入导出、音效和切换仍由应用执行。
- `prologue/` 的 `PrologueScene.dialogueReadout` 是由序章独占的只读冻结快照，提供说话人、完整文本、当前可见文本、是否可翻页。画布渲染和竖屏应用读取同一快照，不自行推进字符时间或重复持有场景状态；首次输入补全、再次翻页，回放防误触与自动继续由场景处理。验收见 [序章状态测试](../../../tests/integration/prologue-readout.test.mjs) 和 [真实入口试玩](../../../tests/e2e/prologue-onboarding.mjs)。
- `dungeon/` 的 `sceneCamera(query)` 对主世界和地牢共用同一限位与像素对齐规则。应用写回视口并设置变换。`drawDungeonLevel(ctx, view, drawHero)` 只绘制当前帧，按背景、灯光、预警、屏障、深度排序实体的顺序执行。叠加层跳过静态画布查询和角色精灵，保留血条。应用随后绘制斩击、锁定、掉落、投射物、粒子和飘字，再用 `dungeonHud(facts)` 生成 UI 视图。暂停时不查询出口。
- `ending/` 只适配方向键、确认、取消和按钮命中。应用调用 `decideEnding(selection, { ...endingKeys(pressed), clicked: endingButton(click) })`，由 story 处理同帧优先级。应用执行后日谈或保存后返回标题。

验证见 [场景模式测试](../../../tests/integration/scene-modes.test.mjs) 和 [终章切换测试](../../../tests/integration/story-transitions.test.mjs)。切换时继续使用既有订阅清理流程。

## 大世界帧交接

`convertWorldScene` 仍负责角色动作、施法环、投射物和图集选择。主世界区块与地牢静态画布统一用 `terrain.map(groundPatch)` 转成绘制描述，清屏色由 graphics 的 `sceneBackground` 查询提供。场景保留原有视口校验与缺帧回退，主世界继续向 world 查询可见装饰。相机到缓冲区的变换、最终裁剪和绘制深度由 graphics 在提交时计算。场景无需持有 Pixi 对象或释放纹理。验证见 [场景转换测试](../../../tests/integration/visual-scene.test.mjs) 和 [可见帧测试](../../../tests/integration/frame-extract.test.mjs)。

## 场景光源交接

`buildWorldSceneInput(source, assets)` 在 `source.lowDetail === false` 时从快照提取火球光源。大世界另取 `source.nightFactor()`、灯位、灯高、颜色、强度和终章标志，按模拟时间计算脉动并忽略过暗的灯。地牢只接收火球光。敌方火球保留紫色，法球继续由 Canvas 绘制。场景向 graphics 交付数值，不传递会话或游戏实体。

应用在同一次 `paintGpuOverlay` 内查询该帧是否已合成光照。成功时仅略过 Canvas 夜色底层、场景灯光和火球光晕，保留晨昏暖色、喷泉、锚点、人物光、传送门、拖尾、飘字与 HUD。低配、无可见光、无 GPU 或旧命令沿用原画布路径。测试见 [世界光照](../../../tests/integration/world-lighting.test.mjs)。

主角的 `appendActor` 将实时皮肤的每一层映射成独立 `WorldSprite`，带上同一纹理源、切片、枢轴、朝向、角度和脚底深度。阴影与法阵在身体下方，残影先于身体，受击高光最后提交。无皮肤时提交原图集帧。世界和地牢复用同一入口。

主世界 NPC 的格号通过 assets.residentCell 查询，输入为本场景的 ActorSheets 和出生点的 id、portrait。Canvas 的 actorPainting 使用同一查询。场景不保存注册表。骨骼工坊的试播向 buildWorldSceneInput 注入独立快照，复用 WebGpuRendererHost，关闭后释放画布、设备资源和刷新回调。

居民动作由 `SceneSnapshot.actors[i].animation.customClip` 传递。快照只复制 ID 和秒数，冻结后不会随下一个模拟步改动。省略字段即可恢复普通动作。场景不推进居民动作时间，也不持有取消函数。实时皮肤沿用 visitSkin 的部件映射。

## 会话接入与生命周期

角色、聚落、战斗、主世界和地牢绘制由本域组装。只接收表现端口与 `WorldSceneQuery`，不持有完整 Game。每次按当前快照请求怪物帧和装饰帧，切换帧解析器无需重建场景。画面使用场景时间，冻结世界时不读取墙钟推进动画。

标题按 `menu.view.items.length` 调用 ui 的 `TITLE_UI.rowY` 定位点击，行间空隙不激活选项。进入存档模式仅绘制 `drawTitleBackdrop` 和存档面板，使用 `SLOTS_UI` 命中按钮。确认框独占输入，取消不写入存档。

Presentation 新增只读 day 和 drawn(id) 用于小屋、画册和遗物绘制。

undoReady 由会话按三秒窗口、学习进度、冷却和剩余墨派生。地牢与大世界复用交互命令，读档和切场景清空历史。
两种表现后端均在原野外深度实体列表之后读取存活精英的 `eliteWindup`，用 data 正式半径在世界空间绘制半透明橙红圆、进度弧及不只依赖颜色的「蓄力重击 · 闪避」。安全圈与判定中心一致；密林树冠不再盖住警告。锁定选中的精英名称和血条只归锁定层绘制，常规精英标记不重复出现；警告不参与伤害结算。

第二页通过同一 scene snapshot、terrain surface、地图和 camera query 提供绘制输入；独立局部地形 1536×1536，隐藏第一页居民、地标、夜潮与笔迹叠加，只绘制本区域返程门与导航。确认面板只回传进入/取消意图，无坐标和存档写权限。

P3-A：`overworld/valleyPainting` 用本页 data 中的坐标和只读 questChoice 快照绘制残稿、摆渡人、灯与渡船；灯或记忆分别生成局部暖光或蓝色复色结果，不持有存档或任务。原创像素摆渡人共享 UI painter，选择 UI 只回传键盘/触屏 intent。HUD、渲染、返程均不伪造已选标记。
