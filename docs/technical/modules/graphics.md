# 画面绘制 · graphics

[模块索引](README.md) · [目标目录](../../../src/graphics/) · [架构契约](../architecture.md)

公开入口为 `src/graphics/index.ts`（目标协议）。允许直接依赖：assets、memory。

| 契约 | 约束 |
| --- | --- |
| 输入 | 视口、只读表现数据和计算输出 |
| 输出 | 帧提交结果和性能统计 |
| 独占状态 | 相机、绘制通道、临时目标与渲染管线 |
| 副作用与清理 | 设备上提交绘制，释放已完成的临时纹理 |
| 验收场景 | 无辉光仍保留预警，设备恢复不回退进度 |

## 内部目录

`camera/`、`canvas/`、`extraction/`、`graph/`、`lighting/`、`materials/`、`particles/`、`passes/`、`postprocessing/`、`shaders/`、`sprites/`、`targets/`、`terrain/`、`webgpu/`。仅供本领域内部组织实现。

## 运行时调用

WebGpuRendererHost 接收场景查询、命中订阅和应用注入的 sparkFactory。start 完成后检查 actualBackend，首帧失败或设备丢失时释放显示资源并报告 failed，actualBackend 为 none。宿主只接收容器及可选的插入位置，禁止提供第二渲染后端。destroy 回收订阅、纹理和在途租期。宿主不向调用方开放 Pixi Application 或内部缓存。

程序化怪物的离屏画布与普通图集走同一精灵提交路径。图形层负责纹理复用和释放，帧选择与画布缓存由动画模块提供。运行 `pnpm test:renderer` 可验证两类程序化怪物实际上传、跨帧复用以及后端状态。

每次绑定命中源都生成独立的订阅。重绑、场景重置和销毁先使旧订阅失效，再调用退订函数。即使旧源清理失败，迟到的命中也不会进入新场景。同步注册期间销毁会立即释放刚返回的退订句柄。兼容仅提供 offFireHit 的来源。验证见 tests/integration/renderer-subscription.test.mjs。

## 世界粒子与夜景

宿主接受可选的 `fireflyFactory`，与 `sparkFactory` 一同使用 Pixi 的设备和当前世界画布。应用先调用 `host.render(scene)`，再把当帧的 `host.drawFireflies` 传入同步 HUD 绘制。命令接收只读 `FireflyFrame`，包含时间、亮度、数量、逻辑尺寸和从 HUD 变换换算的裁剪空间比例与偏移。每帧只允许一次提交。下一帧、切场景和销毁都会使已取出的命令失效，即使模拟时间相同也不能复用。

两种效果共用 `createParticleDraw`、实例 Arena、队列和销毁完成信号。火花用一个 vec4，萤火虫用两个 vec4，存储和顶点绑定使用同一切片。两次绘制分别在世界完成后、HUD 请求夜景时提交，均保留已有颜色。萤火虫使用加色混合，位于透明 HUD 下方。原 Canvas 路径在 HUD 内加色，夜幕和其他半透明层的最终合成需实机对照。可选管线不可用时仍由 WebGPU 提交世界，HUD 保持独立。见 `tests/integration/gpu-night.test.mjs`。

## 通用战斗粒子

主世界和地牢共用可选的 `SceneInput.battleParticles`。查询方负责冻结当帧副本，场景透传，绘制方同步调用 `visit((x, y, size, color, opacity) => …)`，不保存访问器或粒子池引用。爆发、拖尾和其他池内粒子仍由模拟端控制寿命、顺序和数量。

`Battle particles` 在世界合成与命中火花之后加载同一颜色附件。每个实例用两个 vec4 表示矩形和 RGBA，先按 Canvas 规则取整逻辑左上角，再映射到裁剪空间。每个渲染器复用一个暂存数组和一块 GPU Arena，一次上传有效区间并调用一次 `draw(4, count)`，使用 source-over 混合。设备失效或销毁后，等队列完成再释放切片。

renderer.battleParticlesDrawn 只表示本帧批次提交成功。缺省、溢出、颜色非法或管线失败均停用可选粒子，世界和战斗继续使用 WebGPU。必要预警由场景精灵独立提交。

## 世界通道与临时目标

`WebGpuSceneRenderer.render(scene)` 更新相机、可见精灵和冲击波寿命后，调用实例私有的 `passes.render(scene, impacts, waves, drawBattle)`。无可见光源、全档火花和有效冲击波时，世界和覆盖层按顺序直接绘入舞台，不申请临时目标。有光源或冲击波时，世界从舞台移出，单独绘入颜色纹理，再由原 Pixi 滤镜与覆盖层合成。两条路径都只画一次世界。全档先把火花写入颜色与发光层，再合成得到 `sparkScreen`，通用战斗粒子随后产出 `worldScreen`。HUD 请求萤火虫时，后续图导入这一帧的 `worldScreen`，沿用粒子模块的单次提交与回退语义。各粒子通道均使用原设备。

`graph/compile.ts` 按每个逻辑资源唯一的写入者排序，从输出反查保留通道，拒绝缺失输入、重复写入和循环（包括被裁剪的分支）。屏幕版本表示附件加载顺序。需要采样的中间颜色声明 `temporary`，在最后一次读取完成后才能复用，异常退出也归还租用的目标。新增后处理可读取前一颜色、写入新名称，并将合成输入改为新颜色。关闭时直接连接上游，避免同一绘制读写同一纹理。

`targets/pool.ts` 按实例隔离，匹配宽、高、格式与用途。冲击波结束后可保留空闲纹理供下次复用。诊断的场景纹理尺寸在池为空时为零。尺寸变化清空旧规格，设备丢失或销毁永久关闭池，并使已取出的夜景命令失效。图和纹理句柄均不经领域入口公开。验证见 `tests/integration/render-graph.test.mjs`。

临时目标退役时使用 `texture.source.unload()` 回收 GPU 分配，再 `texture.destroy(false)` 释放纹理对象。Pixi 的批次绑定组可能跨渲染帧引用纹理源和采样器，不能随目标一起强制销毁。

## 可见帧与世界颜色

场景经公开入口调用 `groundPatch(chunk)`，只复制 ID、位置和逻辑尺寸，借用源图。调用 `sceneBackground('world')` 或 `sceneBackground('dungeon')` 取得原有清屏色。两个查询均无缓存和写入，调用方无需清理。自定义 `SceneInput.background` 优先，包括黑色。

每帧由宿主内部的 `extractFrame(scene, width, height)` 生成只读可见列表。输入数组和纹理引用仍归提供方所有。相机按逻辑尺寸和缩放求世界范围，四边各外扩 160 世界单位，边界接触保留。世界容器和冲击波共享按绘制缓冲区像素取整的偏移，覆盖层只用逻辑尺寸到缓冲区的比例。地形按输入顺序提交，角色和装饰以 `sortY ?? y`、稳定 ID 排序，覆盖层跳过隐藏项。精灵池更新后，同一帧交给已有世界通道。

`terrain/` 按左上角和逻辑宽高放置地块。`lighting/` 统一清屏色、染色和透明度默认值，保留显式零值。`materials/` 对源图、图集帧和临时颜色目标使用最近邻采样。每个渲染器的三层共用一套源图与帧缓存，切场景只清精灵。销毁时每个基础源卸载一次，基础纹理和帧视图均用 `destroy(false)`，保留 Pixi 绑定组引用的源。验证见 [可见帧测试](../../../tests/integration/frame-extract.test.mjs)。

宿主通过 `onComputeDevice` 在实际 WebGPU 初始化完成后提供共享计算设备。应用比对宿主代次后交给弹道筛选器，降级或销毁前解除连接。计算使用者不得销毁宿主设备。浏览器测试用 740 枚弹道和 740 个目标确认共用设备与候选采纳。

## 局部光、夜色和辉光

场景提供可选的只读 `SceneInput.lighting`。例如 `{ night: 0.5, lights: [{ x: 50, y: 30, radius: 21, color: 0xff8d28, strength: 0.62, emission: true }] }`。坐标和半径使用世界单位。图形层复用可见帧的相机变换，按光圈与视口的交集筛选。无可见光源及全档火花时保留冲击波或直接绘制路径，夜色由场景的离屏色块提供。

`pixel-world-light-map` 用一次 Pixi Mesh 加色绘制生成半宽半高的光图。RGB 保存局部光，Alpha 保存火球发光遮罩。仅有普通灯时图会裁去辉光分支。有可见发光源时，`pixel-emission-downsample` 用遮罩提取发光颜色，再由 `pixel-bloom-horizontal` 和 `pixel-bloom-vertical` 分离模糊。三步在四分之一宽高的两个线性采样目标之间交替，尺寸向上取整。世界颜色继续使用最近邻。

世界精灵的 Pixi Filter 链先用 `pixel-world-light-composite` 混合夜色和局部光，随后执行已有冲击波，最后按需运行 `pixel-bloom-composite`。覆盖层是该精灵的同级节点。每次提交在 finally 中解除临时纹理引用，恢复原滤镜。尺寸变化时清池，设备失效或销毁时释放网格、滤镜和目标，保留 Pixi 绑定仍可能引用的源。

宿主的 `drawFireflies` 保持可调用，额外提供可选的只读查询 `drawFireflies.hasLighting?.(time)`。仅成功提交光照的当前代次和模拟时间返回真，与萤火虫是否可用无关。查询不消耗绘制机会，下一次提交、尺寸变化或销毁使旧引用失效。见 [光照集成测试](../../../tests/integration/world-lighting.test.mjs)。Node 使用真实 Pixi 资源和模拟提交端，实际 WGSL 编译与画面对照需浏览器验证。

帧开始时预留本帧地面、深度物件和浮层全部可见源。只允许无子帧、同尺寸且不再可见的生成画布复用旧纹理槽，替换 resource 后发出 update。静态图片仅首次转为可上传源，不在帧内反复转码。图集子帧不参加槽位复用。详见 `tests/integration/texture-reuse.test.mjs`。

火花着色器不受设备支持时，释放该组计算资源并保留 Pixi 主场景。宿主另行注入 timeAtTick，按命中事件的模拟步计算出生时刻。一个显示帧跨越多个模拟步时，每次命中独立计时。战斗订阅接口不暴露时钟控制权。

`WorldSprite.additive` 为可选布尔值。受击亮层使用加色混合，其余提交恢复 normal。复用精灵时每次设置混合模式、朝向和旋转，不保留上一帧姿态。图集和部件共用纹理缓存，渲染器销毁时统一释放。

### 呈现与退出

渲染宿主申请一个场景设备并通过 Pixi 的 `gpu` 选项注入。计算与特效借用同一设备。宿主销毁时先退订、释放管线与图集，最后释放设备。外部设备可避免库和应用同时启动恢复。首帧必须通过验证才绑定游戏输入并启动模拟。每次绘制的错误作用域同步关闭，异步结果由仍存活的宿主处理。首次提交错误记录为 `first-frame`，后续绘制错误记录为 `render`。换代后迟到的错误无法再次发出失败通知。

HudOverlay.draw 返回 painted、hidden 或 unavailable。零尺寸隐藏，HUD 上下文不可用时释放浮层，浏览器宿主暂停并允许重试。游戏与工坊仅使用 PixiJS 8 和 WebGPU。

## 会话接入与生命周期

`SceneInput.refraction` 可省略，默认允许折射。显式 false 在当前提交前清除已有冲击波，仍提交世界、粒子与 HUD。恢复全量画质只响应新命中。渲染器在同步调用内部复用可见列表，在 finally 清空，公开帧提取仍返回独立容器。场景标识变化后清空旧精灵与效果并重绑本局命中源。

每局相机通过 `createCamera()` 创建，读取 `position`、`duration` 与 `offset(time)`。跟随和震动只由命令推进，销毁后旧引用不能再移动相机。贴图来自场景给出的资源身份，切换动画帧时保留精灵的深度与锚点。

## 元素表现与清理

同一个 FireHitSource 按 element 选择冲击波预设。fire 触发火花，ice 使用独立半径、强度和持续时间。换场退订，设备重建不重播事件。预设只依赖输入事件，图形模块不导入战斗逻辑。

WorldLight 的可选 occlusion 由场景提供，grid 为光源格内坐标与半径，mask 用四个 21 位整数记录 9×9 邻域。WGSL 按光线穿越的格子检查遮光，缺省仍使用径向衰减。天气通道接收 FireflyFrame.rain，在同一驻留区绘制最多 256 条雨或 64 只萤火虫。无内核或帧租期失效返回 false。所有临时资源沿用设备与场景清理路径，无地图领域依赖。

## 火花与发光层

应用向宿主提供只读 `impactStyle(element)`，返回是否发射火花与冲击波参数。图形层只依赖此类型和命中事件。全档有活动火花时，即便弹体光源已消失也创建发光层。同一批 GPU 实例先后加载场景颜色和半分辨率发光附件，随后降采样、双向模糊、场景合成、折射和辉光叠加。两次绘制共用一次计算，附件写入期间不采样同一纹理。低档跳过折射和辉光，直接绘制。失败禁用可选管线，设备销毁释放目标，不重播命中。见 world-lighting 和 render-graph。

`hitSource` 接收固定 FireHitSource 或按场景取得当前来源的 FireHitSourceProvider。应用传入 `() => game.combatEvents.events`，禁用反馈时返回 null。场景标识包含局和场景代次。首次渲染和标识变化时解除旧绑定，再绑定当前来源。来源只提供订阅，释放宿主清除监听。graphics 无需访问战斗对象或应用状态。

## 先绑定再绘制

`host.enterScene(id)` 供应用在新局发布或切图后立即调用。就绪时同步清理上场精灵、波纹、火花，按标识取得只读命中源并换绑。相同标识重复调用无副作用，首次 render 沿用同一入口，保留本场先于绘制到达的命中。未就绪或已销毁时无操作，绑定失败沿用 render 失败与重试流程。再次切换或销毁会清掉旧监听，设备恢复使用当前场景，无事件重放。graphics 不依赖 combat 或 application。

### [战斗表现](../combat-presentation.md)

`cameraImpulse` 以秒和世界像素计算定向回弹。`WorldSprite.stretch` 只在当前帧绕原锚点改变显示比例，精灵复用时重置，原图集尺寸与排序键保持不变。

## 角色实例化

见 [ADR-022](../../decisions/022.md)。WorldSprite 的 actorPart 由场景标识不可变分件，tween 可附带两个局部姿态和 ratio，宽度符号表示镜像。相机剔除和普通精灵回退按同一比例计算。已排序的连续图层通过共享四边形和只读姿态表批量提交。非兼容项中断批次，保留透明深度。图集上限为 8 张 2048² RGBA8 页，按需分配，切场时销毁。diagnostics().actorStats 报告实例、批次、页数、唯一切片、图集像素容量与当帧实例和姿态数据量。图集容量不含 Canvas、原图、驱动和临时缓冲。

`WorldSprite.resident` 随阴影提交同一角色的只读 parts、ratio 和可选 blend。每个 part 的 parent 是同表索引，根为 −1。渲染器把绝对端点转为父骨空间并按 parts 身份复用，GPU 先还原两个端点再插值。更换动作或配方时调用方提供新数组。共享表最多 262144 条，每条 96 字节，超过 95% 在下一帧重建。环、超深层级、超限和不可合图的区域安全回退。

同深度按层交错，紧邻深度只排序相交的索引区间。外部精灵穿插、接近裁剪边缘时局部展开。状态每人 32 字节，实例索引高 24 位是批内人号，低 8 位是图层，0 表示阴影。场景销毁一并释放动作表、图集、批次与索引。lastSprites 按逻辑图层统计。
