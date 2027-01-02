# 角色动画 · animation

[模块索引](README.md) · [目标目录](../../../src/animation/) · [架构契约](../architecture.md)

公开入口为 `src/animation/index.ts`（目标协议）。允许直接依赖：assets、data。

`paintChapterFrame(ctx, take, x, y, scale)` 按正式图集和逐帧变换绘制游戏或 Studio 选中的帧，缺帧返回 false，纹理由调用方持有。

通过 sampleActorRig 采样，使用 drawActorSkin 绘制全身。可选的 FramePose.expression 由调用方传入台词、已播放秒数、时钟和情绪。dialogueFace 解析身份，speakerPose 将同一时钟交给对话双方的绘制入口。只有当前说话人接收表情。无表情时沿用原有姿势缓存。正面、斜前与侧面共用局部眼口标定，转头用头层实际朝向，斜后与背面保留原图。WebGPU 提交独立的动态头层纹理，避免写入静态图集。

```ts
const expression = { mood: 'think', text: '你来了？', elapsed: 0.2, clock: 1.5 } as const
const sample = sampleActorRig(sheets, cell, { ...pose, expression }, feet, ACTOR_ATLAS.worldScale)
if (sample) drawActorSkin(ctx, sample)
```

| 契约 | 约束 |
| --- | --- |
| 输入 | 角色动作、方向、阶段和时间 |
| 输出 | 采样姿势与挂点 |
| 独占状态 | 播放相位和过渡 |
| 副作用与清理 | 更新表现状态，不决定命中 |
| 验收场景 | 骨骼和帧序列切换时挂点协议一致 |

[主角八向](../../decisions/012.md) 在 `sampleActorRig` 内选择。传 `{ ...pose, dir: 'right', aimAngle: -Math.PI / 4 }` 取右上视图。斜向按最近 45° 选姿势，武器保留原角度。缺角度、自定义动作仍沿用 dir。

侧面支撑脚在半个步态周期内抵消角色前移。步行、跑步分别使用 ACTION_SAMPLING 的 walkCycle、runCycle，切换时保留相位。

铁剑的可选姿势输入为 `{ ...battlePose(frame, cues), swordForm: 'crescent' }`。仅铁剑主动挥击读取该字段。省略时铁剑和学徒短剑使用[共享单手剑轨道](../../art/character-rigs.md)，其他武器忽略该字段。调用方沿用 `sampleActorRig(sheets, cell, { ...pose, weapon: 'iron_sword', stage: 1, strike: 0 }, origin, scale)`，切换 cell 即可复用。角色需要提供人形分件。取消时去掉 strike，无跨帧缓存。工厂对练可对比新版和原版，正式调用方无须改动。共用四向瞄准、握点、支撑脚与收招时钟。场景特效和仿真命中记录由调用方持有。

## 内部目录

`attachments/`、`frames/`、`skeletal/`、`transitions/`。仅供本领域内部组织实现。

## 运行时调用

sampleActorFrame 根据朝向、行走相位、武器接触时刻、跳跃、冲刺和换装选择图集与局部变换，WebGPU 和 Canvas 共用同一个取帧函数。

程序化角色先调用 `sampleMonsterFrame(kind, state, time)` 选择动作、受击或预警帧，再通过会话持有的 `createMonsterFrameCache({ sprites })` 获取可复用画布。默认最多缓存 96 帧，按最近使用顺序淘汰。缓存只保留图像，不保留怪物实例。会话销毁调用 `clear()`。替换烘焙实现时保持 MonsterFrameResolver 契约。

## 英雄姿势和挂件

主世界和地牢使用同一套采样。会话将攻击计时传给 `sampleHeroAttack(elapsed, contact, duration)`，将施法计时传给 `sampleHeroCast(releaseLeft, windupLeft, windupDuration)`。两者只计算表现相位。换向保留行程，侧身向左镜像。冲刺、跳跃、挥剑、施法、步态依次选帧，保留四列英雄图集和原命中分界。

```ts
const rig = sampleActorRig(sheets, heroCell, pose, feet, scale);
if (rig) {
  const shield = frameAttachment(rig.body);
  const effects = frameAttachment(rig.body, handPixel, 'near');
}
```

- `feet` 和返回坐标处于同一坐标系。WebGPU 交付世界坐标，Canvas 可直接传入已减相机的脚底坐标。法阵跟随根节点，身体只应用一次原有起伏和旋转。挂点先减去 96×96 帧内枢轴 (48, 94)，再镜像、缩放、旋转和平移。缺失或越界时取胸前预设，返回 `fallback: true`。星辉护盾使用该位置。
- `createCastFrames()` 由绘制会话持有，通过可选的 `FramePose.castFrame` 查询法阵透明层。两端将法阵相位按 1/64 取样，角色动作仍连续采样。仅 WebGPU 请求离屏图，每个会话最多 63 张 96×48 图，不保留角色或场景。施法结束即停止提交，释放会话后缓存可回收。缺少画布时跳过该层。
- 缺技能帧时优先同装束同向站姿、同装束正面，再尝试基础装束。无可用底图时 `sampleActorRig` 返回 null，场景组装返回 null，宿主跳过该次世界提交，显示后端仍为 WebGPU。`sampleSkeleton(pose)` 在原半逻辑像素坐标下求骨盆、躯干、头、远近手、腿、剑和施法点。程序角色按远手、身体、近手绘制，头部相对躯干整像素移动。完整图集保留自带武器和头部，不叠加程序身体或第二把剑。
- `resolveReplacement(definition, patch, available)` 仅校验独立分层源稿。调用方用包含装束、视角、动作和帧号的唯一 frameId 配对。只接受完全落在指定手臂、腿或衣摆矩形遮罩内且避开头部保护区的整像素区域。素材缺失、错帧或越界返回 null，保留原像素。局部补图只用于离线生产，当前主角运行时使用明确标注的部件选区。

定向验证用 `node --test tests/integration/rig.test.mjs`，覆盖动作边界、程序剑、镜像、换装、法阵层、场景往返及局部替换拒绝条件。

## 图集与采样定义

`sampleActorFrame(sheets, id, pose, scale)` 从 data 的 ACTOR_ATLAS 读取格宽、列数和动作起始帧。技能图越界时退回装束站姿，基础图缺失时 `sampleActorRig` 返回 null。挂点校验、重绘遮罩与绘制共用同一格宽和脚底基准。

ACTION_SAMPLING 提供步态列、挥剑分段、施法时长和法阵量化步数。transitions 保持冲刺、跳跃、挥剑、施法、行走或待机的优先顺序。MONSTER_FRAMES 由程序帧选择与反向烘焙共用，缓存仍按实例管理。方向和边界见 `tests/integration/presentation-data.test.mjs`。

离线工具 [actor-bake.mjs](../../../scripts/ai-art/actor-bake.mjs) 通过 animation 入口读取骨骼和局部替换契约，导出保护区外的可编辑遮罩、合成结果和逐帧挂点。[调用示例](../../art/ai-pipeline.md#三视图局部重绘与图集烘焙)包含素材输入与复验方式。三视图测试使用合成像素，未替换现有美术。

### 逐帧挂点与角色换装

传入 `clothing: clothingLook(kit)` 后，`sampleActorRig` 只在绘制时替换衣摆、躯干、围巾、袖及裤靴的贴图区域。掌心、头、武器、脚点、阴影与挂点保持原变换。背包模特和回放使用与场景相同的姿态协议。

`sampleActorAttachment(sheets, cell, pose, feet, scale, 'cast')` 与人物绘制共享动作选择。挂点名称还支持 `nearHand` 和 `farHand`。角色 ID 和动作选出图集，左向复用右向帧。走路、挥剑、跳跃和施法相位由动作系统传入，按各帧时长分配。循环待机按表现时间取模。

逐帧挂点随图集一起采样。旧图集无标注时回退到胸前。整张图集不可用时，程序骨骼按与绘制相同的半像素比例投影。火球释放粒子读取施法挂点，弹道起点、命中与伤害仍由战斗决定。护盾继续以胸前为中心。场景退出后不保留上一帧角色引用。

### 晨曦施法挂点与动作验收

实时皮肤通过肩、肘、手的父子变换得到掌心。整体图集回退使用技能表第三行的四组掌心坐标。动画模块仅在实际命中该施法行时采用标注。调用方使用 `rig.attachment('cast')` 取得两掌中点，镜像、起伏和旋转与角色一致。独立动作片段使用自己的标注，缺图退回站姿时保持胸前默认值。动作结束后不保留上一帧挂点。见 [Web 动作验收](../../art/web-animation-review.md)。

### 主角实时关节链

`sampleActorRig(actors, cell, pose, feet, scale)` 返回本次采样结果。绘制层用 `rig.live` 判定是否存在部件，调用 `visitSkin(rig.live, paint)` 按顺序取得部件、绘制阶段、横向偏移和透明度。需要挂点的调用方统一使用 `rig.attachment('nearHand')`，无需区分图集和实时求解。未命中已登记动作时，两套主角装束取独立皮肤，缺失时回退整体图集。居民烘焙步态不再附加原步态的第二次旋转和起伏。

`FramePose.weapon` 是装备 ID，`sprint` 是本次移动的表现输入。躯干和四肢按当前相位求解，不持有游戏对象。新动作只要提供同一时间与空间约定即可替换采样器。解除装备或取消施法后下一次采样立即移除相应层。见[骨骼正反例](../../../tests/integration/live-hero.test.mjs)。

### 人形角色的动作迁移

`sampleActorRig(actors, cell, pose, feet, scale)` 是场景入口，`articulateHumanoid(skin, pose, origin, size)` 是美术工具可复用的纯求解器。后者不需要 Game、相机、输入或 GPU 设备。结果包含可绘制部件、关节、双手、足底、剑尖与短暂刀光。离线导出使用 `drawSkin` 绘制筛选过的部件，游戏使用同一组世界变换。没有武器时不提供 tip。

调用方只传动作进度。三段挥击统一以 strike 为相对命中时间，stage 分别取 0、1、2。防御预览用 `defense: {kind: 'guard', progress: 1}` 或 `defense: {kind: 'dodge', progress: 0.5}`。下一帧删除 defense 即恢复原动作，无需维护额外计时器。接口只产生姿势，不写入战斗状态。见[迁移和引导图示例](../../art/character-rigs.md#三段挥击与新角色迁移)和[四方向动作反例](../../../tests/integration/combat-motion.test.mjs)。

### 自定义动作与实时骨骼

FramePose 可传 `customClip: { id: 'beacon', seconds: 0.6 }`。调用者拥有局部播放时钟，同名烘焙动作优先，缺少烘焙时按实时骨骼曲线求解。移除字段、时间非有限或找不到对应片段时恢复已有采样流程。仅影响表现。见[骨骼工坊](../../art/rig-studio.md)。

具备居民登记标记的角色优先响应显式命名片段。未指定片段或片段缺失时，移动按 stride 取行走或奔跑。优先使用已登记的步态图集，其次求解对应实时动作，最后回退待机。工坊将三向整段动作放进固定图格，采样用 framing 恢复原尺寸和脚底位置。Canvas 与 WebGPU 通过 sampleActorRig 获取同一姿势与挂点。见[多角色实测](../../../tests/e2e/studio-actors.mjs)。

`solveRigMotion(skin, project, clip, frame, dir)` 是编辑器和游戏共用的姿势计算。输入只读，输出当前姿势、按遮挡关系排列的部件名和挂点。内部先解基础人形，然后逐层合成父节点偏移、局部关键帧与视角修正。左向只镜像一次。游戏把局部结果投影到脚底坐标，使用同一倍率提交分件和挂点。两种包均使用 96 像素游戏格作为单位，86 像素是创作时人形参照宽度。

新增手势的调用方保留同一 `sampleActorRig` 查询。传入命名动作时使用秒数乘 FPS 计算分数帧，循环接缝插值，非循环停在尾帧。普通动作仍可由步幅、挥击相位和格挡进度驱动。没有居民标记的手势包不会覆盖原皮肤的常规动作。见[动作回归](../../../tests/integration/rig-playback.test.mjs)。

## 会话接入与生命周期

普通敌人用 `sampleMonsterAtlas(kind, state, time)` 选择方向和动作列。哥布林王与擦除团用 `sampleMonsterFrame` 生成有限帧描述。两条路径均从快照取样。14 位居民共用三视图骨架，具名手势优先取同名烘焙动作，其次实时求解，步态仍取距离相位。

paintKnightThrust(ctx, actor, x, y) 从锁点和行动时钟绘制剑路及剑光。场景传屏幕坐标，回放默认使用世界坐标。提示与特效均不写入战斗状态。

sampleMonsterAtlas 接受 forest_wolf，蓄力 10–13 列，扑击 6–9 列。离地来自原图，脚底基准保持不变。

### [战斗表现](../combat-presentation.md)

`sampleStrike` 按秒采样接触与收招，`FramePose.aimAngle` 用世界弧度。`bladePath` 与 `paintBladeTrail` 读取实际握点和刃尖。`wolfMotion` 和 `paintPounce` 只取当前姿态。


`battlePose(frame, cues)` 从参战者时钟、攻击段位、接触时刻、蓄力、跳斩和防御进度生成 `FramePose`。场景和回放传入相同单位的秒数，不由播放器重算命中。

`monsterMotion(kind, dir, clock, fieldBoss, wolfKing)` 读取剩余秒数，返回以脚底为轴的宽高倍率和旋转弧度，静止时无附加姿态。WebGPU 将结果传给深度精灵。Canvas 和回放用 `paintMonsterAction(ctx, sprites, monster, view)` 完成身体与局部动作绘制。WebGPU 上层传入 `null` 代替 sprites，仅绘局部特效。无状态、无订阅，无需在换区或回放跳转时重置。详见[怪物战斗表现](../combat-presentation.md#monster-action)。

`kingAction(m)` 为哥布林王返回只读绘制姿势，供场景快照与 Canvas 从原始状态各自采样一次。不要把结果写回角色或重复投影。下挥子帧参与缓存键及反向烘焙。

### 异形骨架与审片

<a id="boss-clips"></a>

#### 首领动作

调用 `creaturePose(rig, actor, time)`，传入本步原始战斗状态即可。例子见[姿态回归](../../../tests/integration/boss-poses.test.mjs)。按剩余模拟秒数或已提交的动作年龄采样非循环片段，帧数和美术预览帧率不决定命中。缺片按下表降级，缺图保留旧资源。表中 `X_*` 代表 `X_windup` 和 `X_attack` 两段。

| 身份 | 动作契约 | 结算与取消 |
| --- | --- | --- |
| 石像 `stone_guardian` | `fieldStrike` 读取原锁距，严格小于 18 用 `slam_*`，其余用 `ring_*`，缺片走通用两段 | 前摇 1 秒。选招后玩家跨界仅影响能否命中，半径 30 或内 18 外 54。收招后恢复 1.40 秒 |
| 哥布林王 `goblin_king` | `slam_*`、`volley_*`、`charge_*` 的前摇依次 0.62、0.50、0.45 秒，缺片走通用两段 | 重砸结算和弹幕生成各是对应 attack 的第 0 帧，随后各播 0.25 秒。冲锋按 0.42 秒剩余量采样，实际夹紧后的末步转入 `charge_stop` 0.20 秒。弹体飞抵不重播发射 |
| 王的近战与增援 | `melee_attack` 从接触当步播放 0.40 秒，缺片退回 attack。转阶段有援军时 `summon` 优先，缺片或实际无人加入时取 `phase_roar` | 阶段片段最多 0.40 秒，下一招可以提前接管。无独立召唤前摇。容量拦截不提前释放，动作本身不画第二次伤害 |
| 无脸画偶 `faceless_puppet` | 挑战时的 `imitation` 选 `sword_*`、`staff_*`、`bow_*` 或 `fist_*`，缺片走通用两段。带 `echo` 的纸影可循环播放同名片段，非循环则保持末帧，缺片显示基础姿势 | 前摇 0.70 秒，恢复 1.35 秒。纸影在真身首次收招后出现，1 HP、0 伤害，不共享真身攻击时钟 |
| 吞色巨兽 `chroma_devourer` | 一阶段用通用两段，二阶段优先 `phase2_*`。受控时 `stagger` 按已失衡时间除以已过与剩余时间之和采样 | 前摇 1 秒，恢复 1.50 秒。下一次锁定才把环从 26–60 切到 16–84。被改写中断的招式不能补伤 |
| 未完成的自己 `unfinished_self` | 模仿同画偶。二阶段例为 `phase2_bow_attack` → `phase2_attack` → `bow_attack` → `attack`，前摇同序 | 前摇 0.80 秒，恢复 1.30 秒。二阶段墨痕和模仿共用原判定，不因有两个区域重复计伤 |

除地牢王外，上表攻击段共 0.40 秒，剩 0.10 秒时结算。17 帧片段接触键在第 12 帧，编号从 0 开始。正常收招后的 `recovery` 只在静止、未受创、冷却有效时使用，缺片仍能正常作战。画室读取 `fieldBoss` 和本次锁定的 `bossPhase`，半血线含等号，绝不使用随机外观相位 `phase`。具体配方见[工厂说明](../../../.agents/skills/pixel-art-factory/references/creatures.md#boss-duels)。

#### 击败动作的只读接口

`const take = departure(foe, skin)` 从当步脚点与原图集复制退场所需的值。调用方保留 `take`，用 `take && sampleDeparture(take, elapsedSeconds)` 取得帧号、透明度和位置。未开始、已结束或资源不适配时可直接跳过。缺少纸影图集时保留原淡出。Canvas 调用 `paintDeparture(ctx, sprites, pose)`，深度渲染用 `creatureLayers` 拆分相同的姿态。两者只用当前资源租约，均不持有战斗实体。

`transitions/actionClock` 统一蓄力、挥击和受创进度，`skeletal/creature` 对已发生的动作选择可选片段。受击叠亮跟随同一关节变换和 `CREATURE_FLASH`，退场不带叠亮。见[触发条件与反例](../combat-presentation.md#action-lifetime)。

#### 通用采样

`sampleCreature(rig, pose)` 从只读关节树按父子关系求解局部运动，复用人物轨道插值，最后按深度排序。脚底是原点，左向只镜像一次。`paintCreature(ctx, skin, pose, x, y, scale, debug)` 可独立预览动作与挂点。配方与部件协议见[美术工厂](../../../.agents/skills/pixel-art-factory/references/creatures.md)。

回放传入 `paintMonsterAction(ctx, sheets, m, opts, skin)`，仅匹配同种野怪时替换身体，原特效与战斗判定保留。动作来自 `creaturePose(skin.rig, m, opts.time)`，按真实蓄力、攻击、受击和步态取样。尾刺按锁点执行双节等长逆运动学。未传皮肤继续走原图集，传入空 sheets 的 GPU 覆盖层不会重复绘制身体。图片由调用者持有，切换时释放原引用，无订阅和全局注册。本地游戏和普通回放默认使用 assets 已注册的皮肤，审片时可显式传入同种候选。Canvas 与 WebGPU 均读取 `creatureLayers(rig, pose)` 的关节顺序、朝向、贴图区域和旋转。

异形骨骼按 creatureId 选取身份。二扑、突刺落空与成功盾反可选专用动作，缺少动作沿用通用姿态。动画不驱动伤害。

野猪撞停、甲虫格挡、沼泽蟹折返按 wildReaction 和 reactionAge 选取非循环片段。缺片、动作结束或当前姿态不匹配时回到五态采样。

骑士架剑受击复用以上字段。正挡和绕背仅在蓄力与受击同时有效时播放，缺片退回当前架剑相位。出剑时 `creaturePose(rig, frame, time)` 根据 `knightThrust(frame)` 的锁向与原画朝向之差，给出可选的世界弧度 `hiltTurn`。采样时只绕右手的 `hilt` 节点转动，子节点 `blade` 自然跟随，左向只镜像一次。接触时取完整偏角，收招回到原关键帧。剑芒、危险线和伤害都由原模块负责。

精英重击可分别提供非循环的 `elite_windup` 和 `elite_attack`。前者读 `eliteWindup` 剩余时间，后者读角色提交的 `wildReaction` 与 `reactionAge`。例如 `creaturePose(rig, frame, time)` 在重拍结算时取第 0 帧，经过 0.20 秒取 17 帧片段的第 8 帧。拖动回放无需从前一帧推算。缺少片段时保留原姿态，包括裂爪重拍后原有的待机。狼王只使用自己的二扑动作。详见[动作契约与取样用例](../../../tests/integration/elite-pose.test.mjs)。

## 武器招式与施法姿势

```text
游戏会话 ── 当前招式、遗物与动作时钟 ──┐
竞技回放 ── 对应帧的只读快照 ─────────┼→ battlePose → sampleActorRig → 分件绘制
美术工厂 ── 公开武器与技能配置 ────────┘
```

持械人形由武器族、段位和出手相位选择关节曲线。负相位蓄力，零相位出手，正相位收势。支撑脚与武器握点在角色局部坐标内求解，无权改变角色位移或战斗判定。青橡长棍沿用近战族。星辉法杖沿用遗物资格，在火球和冰环的动作时钟内提供 `starStaff` 提示，分别前送和落杖。无提示或旧回放使用原姿势。视觉施法挂点跟随杖头，逻辑弹道仍由战斗模块生成。工厂入口及审片边界见[动作导演](../../../.agents/skills/pixel-art-factory/references/animation.md#招式回放)。

## 工厂预览调用

FramePose.wardrobe 按高清分件下标替换局部图像，heldArt 指定武器纹理、枢轴和像素密度。覆盖只在本次采样生效。CreaturePose.diagonal 按斜向关节采样，左侧镜像，缺图沿用侧面。居民按体型选择共用动作和关节。 [调用样例与反例](../../../tools/workbench/submissions.md)

### 人形拼装
游戏和 Studio 通过 `sampleActorRig(sheets, cell, pose, origin, scale)` 读取同一份图层顺序和握点。基础动作按体型采样，主角保留精调战斗轨道。居民招呼等自定义动作从同一搭配取得旋转中心和遮挡顺序。具名剧情通过 assembleStory 将完整搭配绑定到动作骨点，肩部跟随躯干，短裤跟随大腿，前景桌面与手持道具保留各自的层次。Canvas 和 GPU 复用图层，工具不参与运行时依赖。

## 人形动作和装备

[目录与数据流](../../decisions/021.md)。使用 src/animation/index.ts 的 sampleActorRig 传入正式资源、角色格号、姿势和坐标。精调动作与剧情保留骨骼时序，七槽部件取自同一搭配。装备 ID 只影响本次拼装，不写回角色或背包。新增轨道按[源文件规范](../../../art-source/animation/README.md)烘焙。

## 居民基础动作

场景调用 createResidentPoses(scale) 取得会话内采样器。按不可变搭配、方向、动作、帧号共享局部姿态端点，右端沿用左端的图层顺序。每人单独传入相位，渲染器插值。主角、独立动作包、闪白、持械、缺图和特殊动作继续由 sampleActorRig 处理。角色换装产生新配方，旧配方由弱引用缓存自动回收。战斗查询仍以 CPU 采样为准。

基础动作端点附带最近可见父骨的层号，同骨装饰引用主体，隐藏关节已计入端点。渲染缓存由图形模块独立管理。配方或帧表替换后重新解析，调用方不得原地修改缓存键。

```mermaid
flowchart LR
  B[体型 + 方向 + 动作相位] --> T[体型骨点及帧内遮挡顺序]
  T --> P[按素体静止挂点投影]
  T --> F[按骨点绑定标定图块]
  W[服装与底模] --> P
  W --> F
  P --> C[按槽合成]
  F --> C
  C --> S[应用个人比例]
  S --> G[游戏和工厂]
  S --> Q[标杆与匿名试装验收]
  A[个人剧情与战斗轨道] --> C
```

例如 `sampleActorRig(sheets, cell, { ...pose, moving: true, sprint: true, stride: 0.25 }, origin, scale)` 只按配方体型读取 `actorProduction.locomotion[body]`。待机、走路、跑步每向分别有 40、20、14 帧。五种体型只共享采样时钟、触地时点与骨骼求解方法。[步态参数](../../../art-source/animation/locomotion/gaits.mjs) 分别控制每种体型的呼吸、步幅、重心转移、前倾和手臂跟随。角色身份、上衣和鞋均不参与选轨。现代与公会外观共享男性骨点，发布时校验共同关节变换及相对层序。图块和局部枢轴由皮肤绑定持有。替换件从静止姿势接收位移、角度与缩放，绕腰旋转领口和肩点，整腿依据髋踝距离伸缩。这样允许不同裁片共用动作，仍需检查袖口等局部接缝。特殊剧情、持械约束和战斗继续由原有入口求解。

高挑女性在原画骨架标定完成后应用 [体型比例](../../../art-source/actor-parts/bodies/profiles.json)。`displayScale` 以脚底为中心缩放全身，`displayHead` 以颈部为中心同步缩放脸、前后发和帽子，二者与个人比例相乘。`neckShortening` 按 1130 单位的骨架基准下移整个头组，避免换发型或转身时颈长跳变。原画标定保留原始尺寸，拼装评分用 `displayHeads` 表示裸头目标头身比。罗莎与切换到高挑女性的预览均须比主角高 2% 到 7%，裸头高度与主角相差不到 5%。

高挑女性的标定装保留颈部、躯干、骨盆和两侧短裤。上衣与袖子覆盖躯干和上臂，短裤跟随髋点，裙摆沿腰线摆动。恢复体型默认上衣和裙装后，保留原有肩髋挂点。八向回归在待机、走跑逐帧检查头颈、肩肘、髋膝的实际像素重叠。

单件试穿直接使用部件图集。组合穿戴时，主角和居民共用 composeLayers，按头、躯干、双臂、裙装和双腿保留命中的标定层，鞋袜共用裁剪边界。跨体型底模沿用目标的关节与层序，按肩髋投影判断左右，躯干与骨盆按髋点对齐。居民姿态缓存区分图集来源。剧情按骨点投影，颈层随躯干、袖子随上臂、前臂随肘点。缺省脸由基础体型头层提供。

### 胸部挂点

```mermaid
flowchart LR
  A[成年女性或高挑女性] --> B[躯干骨点加速度]
  B --> C[循环阻尼采样]
  C --> D[左右挂点]
  D --> E[正面与侧面衣片跟随]
  D --> F[工厂金色骨点]
```

`sampleActorRig(sheets, cell, pose, origin, scale)?.attachment('chestLeft')` 和 `chestRight` 返回世界坐标。使用前检查 fallback，未绑定的体型不绘制。仅 female 和 tall 在 [chest.mjs](../../../art-source/animation/locomotion/chest.mjs) 登记。左右骨点从躯干派生，正侧面走跑使用平均位移驱动连续上衣，两段共用接缝，固定领口和下摆。背面保持衣片，待机保留呼吸。非循环拼装动作保留领口相对挂点，不套用走跑振幅。

居民可引用共享 fit 适配值，也可在 `ActorRecipe` 上声明个人参数 `proportions: { scale: 0.98, head: 0.94, stance: 0.6, bodyWidth: 1.08 }`。bodyWidth 仅调整非头部图层的宽度与横向偏移。整体缩放以足底为原点，头、发、帽围绕颈点再乘头部倍率。可选站距倍率作用于静止髋点水平偏移，沿用原动作位移。未配置时各倍率都为 1。参数必须为有限正数，换装时保留宿主参数。配方与分件由 assets 持有，动画和角色工厂使用同一采样入口。
