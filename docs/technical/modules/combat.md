# 战斗 · combat

[模块索引](README.md) · [目标目录](../../../src/combat/) · [架构契约](../architecture.md)

公开入口为 `src/combat/index.ts`（目标协议）。允许直接依赖：characters、world、data、memory、compute。

| 契约 | 约束 |
| --- | --- |
| 输入 | 技能意图、角色能力与世界查询 |
| 输出 | 受理结果、冷却查询、只读命中事件 |
| 独占状态 | 施法、弹道、冷却与命中去重 |
| 副作用与清理 | 向角色提交扣血命令，提交后才发布命中 |
| 验收场景 | 重复候选只结算一次，取消不触发，退订后无回调 |

## 内部目录

`attacks/`、`cooldowns/`、`damage/`、`encounters/`、`projectiles/`、`projectiles/shaders/`、`skills/`、`targeting/`。仅供本领域内部组织实现。

## 运行时调用

createCombat 接受 tick、identify 和 damage 能力。所有者持有 resolveFire 和 enterScene，对外传递 events。onHit 与 onFireHit 指向同一订阅表，返回可重复调用的清理函数。createProjectileSweep 负责当步碰撞。createCandidateKernel 接收三块独立的绑定范围，每发投射物按每 32 个目标输出一个掩码，精确判定仍在 CPU 完成。

## 场景物理适配

`createBattlePhysics` 将角色、道具和[世界组件](world.md#场景物理与组件)接起来。`track` 在角色移动前取脚点和浮空高度，`advance` 在移动后交付头部与躯干轨迹。`data.hitProfile` 给出脚点相对高度、半径和可选前向、侧向偏移。狼头、蝠翼、蛇尾等随朝向放置。一次扫掠两端共用当前朝向，原地转身不会产生虚假撞击速度。首个有效部位消费一次飞行。防护朝向和推力取撞入法线，施力者离开不改变该方向。

`createBattlePhysics(WORLD_PROPS, { ground: world.tileKindAt })` 复用场景地表。旧调用可继续传数字容量。只注入只读查询，切区时释放旧场景。

`reserve` 在消费前确认容量，取消的前摇不占后续名额。`launch` 生成物体，`use` 对 15 px 内有通路的已有物体施力，`observe` 和 `planProp` 只查询可见物体和估算轨迹。`projectile` 分派箭的动能和弹道元素，`charge` 读取首领实际夹紧后的位移，`exposeArea` 供寒霜等区域效果使用。

保留箭、火球、玩家疾风步与首领冲锋原本对角色的武器与招式数值。疾风步与哥布林王冲锋共用 `rush`，按移动受阻后的实际位移处理表面撞击，只在进入时结算，闪避不触发。弹道、击飞和冲锋共用位移、曲线、受击高度或表面接触查询，物体破坏由世界计算。导电波对同一目标结算一次，单次 6 点。燃烧和冻结波每次 2 点。首领免疫这些波次的眩晕。

## 投射物存储与纯计算

- `createProjectileRoster(arena, capacity)` 拥有投射物数值列（`PROJECTILE_NUMERIC_FIELDS`：`x`、`y`、`vx`、`vy`、`life`、`trail`）与回收，基于 `memory.createRows`。输入是调用方的普通 `Projectile` 兼容对象；`attach` 登记并接入代次校验的行，`sync` 保留在飞弹道并回收其余，`release` / `releaseAll` 立即归还，`has`、`size` 为只读查询。不暴露行、列或句柄。
- 登记时冻结整枚弹道，回收时保留最后数值的只读视图。旧对象不能重新登记，复制普通数据可创建新弹道；槽位耗尽时 `attach` 抛出 `RangeError` 而不覆盖活跃弹道；Arena 重置后旧句柄失效。两局各有独立 Arena 与池，互不串写。
- `swordDamage(baseDamage, comboScale, crit)`、`inSwordArc(strike, target)`、`selectSwordTargets(strike, candidates, view)` 是纯命中与伤害计算：连段参数与随机样本由调用方注入，首领额外触及与贴身半径保持不变，结果按原列表稳定顺序返回。combat 不持有会话对象。
- `steerFlight(velocity, from, toward, dt)` 计算追踪弹的方向混合并保持速度大小，返回冻结的 `{ vx, vy }`，由弹道所有者写回。
- `stepFlight(state, dt, steerToward)` 是纯推进函数，保持原有每帧顺序：扣寿命、注入目标点时追踪转向、按当前速度位移、轨迹间隔倒计时并在到点时重置为 `FLIGHT_TRAIL_RESET`（0.03）。返回冻结的 `from` / `to` / `velocity` / `life` / `trail` / `trailTick`。
- `advance(projectile, dt, steerToward)` 命令由登记表把 `stepFlight` 的结果写回数值列，并追加 `exhausted`（本步寿命降到 0 以下时仍先完成位移与碰撞，再由调用方结束弹道）。`contact(projectile, x, y)` 是接触点命令，只写回命中位置并返回冻结的 `{ x, y }`。两者都只接受仍登记在本池的投射物：已释放、未登记、Arena 重置后的过期引用以及非有限数值参数返回 `null` 且不写入任何列；负 `dt` 同样拒绝。
- 会话不把 session 传入 combat：追踪目标点由 `entities.advanceProjectile(pr, dt, steerToward)` 显式注入，`updateProjectiles` 保留随机消耗、拖尾粒子、`createProjectileSweep` 扫掠与命中结算顺序，命中位置经 `entities.contactProjectile` 落回弹道。
- 副作用与清理：领域只计算结果和自有行池；扣血经 characters 命令提交，命中通知只在结算成功后由 `createCombat` 发布。命中、上限与代次复用由 `tests/integration/battle-ownership.test.mjs` 覆盖，推进与接触命令的正反例由 `tests/integration/flight.test.mjs` 覆盖。

## 技能阶段与连击

- 通过 `src/combat/index.ts` 调用 `planJumpSlash`、`planStarlight`、`planGust` 和 `planCrescent`。输入仅包含位置、方向、等级、技能等级和武器数值等只读事实。计划为冻结的数值快照，应用复制到本次施法状态并附加颜色、命中集合等。领域不持有会话、目标引用或计时器。
- `stepSkillTimer(t, dt)` 同时返回剩余时间与到期标记。应用按前摇、跳斩、疾冲、普攻的顺序推进，当帧新启动的动作也参与推进。`interruptSwing` 保留跳斩已有保护、提供疾冲保护与普攻中断值。`stepGust` 到期帧仍使用完整步长，应用完成位移、去重命中与粒子反馈后清除疾冲。
- `jumpApproach` 给出分段位移。应用完成碰撞后以实际中心逐个调用 `inSkillArea({ kind: 'jump_slash', radius }, center, candidate)`，边界等距不命中。起跳时固定伤害和范围，每次命中时按当时的技能等级调用 `jumpImpact(rank)`，反馈后写入 `JUMP_RECOVERY`。月牙斩额外检查朝向与贴身距离。
- 普攻按 `swingLunge`、`swordHitDue`、`canChainSwing` 顺序处理。应用从现有连段表注入突进和取消宽限参数，提交命中后重新采样连段状态。攻击中检查命中与取消窗口，空闲时检查冷却、后摇和技能占用。输入缓冲及装备检查留在应用。
- 以上纯函数无订阅和清理要求。范围边界、同帧落地、末帧疾冲、伤害、反馈顺序与连段窗口由 `tests/integration/skill-phases.test.mjs` 验证。

## 玩家冷却

`createPlayerCooldowns(arena)` 使用会话 CPU Arena 的独立行存储普攻与所有主动技能的剩余秒数。`reset()` 归还旧行并返回本局接口。通过 `remaining('fire')` 查询、`start('fire', seconds)` 启动、`advance(dt)` 逐帧衰减至零。非法时间、未知技能和过期实例无法写入，过期查询抛错。`dispose()` 释放本领域的行，不重置共享 Arena。

`skillCooldownDuration(id, rank)` 计算技能冷却总时长。应用依次检查技能、动作、冷却和 MP，通过后取消普攻，向角色扣蓝，再启动冷却并进入前摇。兼容属性 castCd、rewriteCd 分别映射 fire、rewrite。同一局切换场景保留冷却，新局和读档清零。时序、调试别名及过期命令由 `tests/integration/player-vitals.test.mjs` 验证。

## 锁定、受击与地牢遭遇

地牢 `bossAction` 和 `bossMoveEffect` 读取 `data.KING_TIMING`。冲锋预览和最终步仍使用同一固定步长，动作时长不能用来推算一次额外接触。召援归阶段切换，攻击选择不返回独立召唤招式。

- 冲锋蓄力时从 combat 公开入口调用 `const { radius, centers, extent } = bossChargePreview(boss, data.width, data.height)`。传地牢世界宽高和当前首领的世界坐标、已锁定的 bossChargeX / bossChargeY。只在有效冲锋蓄力时查询，若被打断，渲染端随原预警一起撤掉。查询无状态，无需订阅或清理。
- `centers` 是每步移动后的世界坐标，不含起点。与 `stepCharge` 共用逐轴夹紧的位移计算，保留撞墙后沿墙滑动、角落重复点和最后一个完整步。0.42 秒在 60 Hz 下产生 26 个判定中心。无阻挡水平位移约 82.33 像素。蓄力期间若起点受外力移动，应从最新坐标重算。
- 每个中心距严格小于 `radius`（23 世界像素）才可能命中，圆周安全，同一冲锋只伤害一次。绘制离散圆盘并集可避免直线外扩掩盖夹紧后的折点。以首领为中心的方形纹理半宽取 `extent`，已含判定半径并向上取整，描边与抗锯齿余量由渲染端另加。Canvas 和 GPU 应消费同一查询结果。可运行 `node --test tests/integration/encounters.test.mjs` 核对。
- 重砸预警从 combat 公开入口读取 `const r = bossSlamHitRadius(phase)`。返回世界像素下的完整中心距半径，阶段 1、2 为 48，阶段 3 为 54。绘制时以首领世界坐标减相机偏移作圆心，两轴均取 r，无需再加角色半径。查询无状态、无副作用。命中只由 `bossMoveEffect` 在结算时按中心距严格小于 r 判定，圆周安全。

以下纯函数从 `src/combat/index.ts` 导出。应用持有本局引用和随机流，按返回结果执行移动、角色命令、音效及掉落。函数不保存引用，无需退订或销毁。

- `stepLock(player, facing, candidates, view, current, remaining, dt, rules)` 先按存活、列表成员和取消距离校验旧锁，再处理保持时间、朝向、精英和切换权重。返回原候选引用、剩余秒数与新锁标记，平分时保留列表先后顺序。`lockDirection` 保留转身所需的原始偏移，`lockAim` 在目标重合或失效时回退到面向。`distinctTargets` 按对象身份去重一次挥砍或范围技能，疾冲继续用本次施法的跨帧命中集合。
- `swingImpact` 接受连段参数、武器数值和单次随机样本，复用 `swordDamage` 的两次取整。角色模块提交扣血后，应用仅凭成功回执调用 `monsterImpact` 或 `playerImpact`，获得击退、硬直、防护消耗和致死分支。敌方弹道单独走 `barrierImpact`，保留无敌期先消耗屏障的顺序。击败命令成功后才结算掉落，火球沿用 `resolveFire` 与同一份命中订阅。
- `dungeonTurn` 计算普通敌人追击、近战和冷却。`stepBoss` 在激活后每步最多跨一个阶段，生命比例等于 0.66 和 0.33 时分别进入下一阶段。转阶段清除蓄力并保留进行中的冲锋，增援每次至多两只，场内最多三只存活亲卫。
- 应用先执行阶段切换并提交计时值，仅在行动分支且 `needsRoll` 为真时为 `bossAction` 提供一次行为样本。蓄力结束调用 `bossMoveEffect`，弹幕每发为 `volleyOrb` 提供一次战斗样本。`stepCharge` 以整步位移后的坐标判定接触，应用在扣血前登记已命中。忙碌时仍推进蓄力和冲锋。
- `tests/integration/encounters.test.mjs` 覆盖锁定失效、重复目标、死亡后重试、命中通知、保护与击退、阶段边界、招式优先级和随机抽样时序。

## 大批量弹道筛选

`createProjectileForecast(scheduler?, compute?: ProjectileCompute, canSubmit?: () => boolean)` 按会话持有预测页。由 application 在 Pixi 初始化后连接同一设备。小批量、敌方单目标和无设备时走 CPU 网格。玩家弹与存活目标的组合达到 524288 对才尝试提交，阈值参照现有单机压测数量级，尚未完成多设备调优。单页预分配上限为两侧各 1024，与当前实体池一致。只上传活动前缀，满载时每批上传 32 KiB，回读 128 KiB 候选位图。每个批次独占一套上传、计算和回读区。三槽按需分配。首次超过容量门槛创建一槽，所有槽在忙且积压延续到下一次预测时才增配。轮转时跳过尚未释放的槽，全忙时继续 CPU 扫掠，不等待。始终只有上一模拟步的结果有资格被采纳。`usage()` 返回冻结的槽位上限、当前分配数、在途数、在途峰值和全忙跳过次数（capacity、allocated、occupied、peak、skippedBusy）。

`begin` 只接受上一模拟步、同一场景代次、数量一致且目标仍被包围盒覆盖的结果。弹道实际首尾都必须落在原点两侧 32 像素范围，目标包围盒预留 12 像素。每个候选按原双精度连续接触时间、存活状态与稳定编号复核，地形阻挡仍优先。查询返回 undefined 时重走网格，null 表示已验证无候选。过期、忙碌、设备丢失均不等待。切换后端断开设备，销毁后不得重新接入。

替换实现时传入 `const forecast = createProjectileForecast(scheduler, openCandidates)`。工厂接收弹道和目标容量，异步返回 run 与 dispose。run 按索引读取本次的 Float32 四元组（路径包围盒、圆心与半径和填充），返回按行存放的 32 位候选掩码或 `'overflow'`。每行按目标容量向上取整到整字。读取器只在本次任务执行期间有效，取消、超时或后续提交后不可留用。拒绝、长度异常与溢出走精确 CPU 扫掠。只有命中结算方能发布事件。

默认 adapter.ts 连接 shaders/batch.ts 和 compute 的设备协议。显式注入时 connect 不覆盖该实现。forecast.ts 只使用调度、内存、目标数据与世界几何接口。切图 cancel 丢弃结果且保留可用批次，dispose 使连接和在途结果失效并释放批次，不销毁共享设备。

批量预测由 combat 定义几何候选和 CPU 复核，compute 管理提交、队列与解除映射。命中回调可能触发首领死亡并替换弹道数组。应用遇到批次失效时立即结束遍历，清除该批拖尾与预测，禁止把旧幸存弹道写回场景。地牢复活会重置本场景的订阅、动作前摇和锁定。

listenerCount 只属于命中源所有者，不随 events 交给订阅者。inFlight 保持原有 0 或 1，表示当前连接是否有在途候选批次。需要确切数量时读取 usage().occupied。collisionView 只透传网格的只读诊断结果，不改变命中顺序。

## 结算与表现隔离

伤害先由状态所有者结算击退、硬直、死亡和收益，再播放音效、飘字和粒子。飘字使用命中点快照。碰撞只接收临时坐标，回调后再次检查实体代次。表现失败不重试伤害。弹道容量不足时拒绝施法，保留 MP。相关验证见 `battle-safety.test.mjs`、`monster-ownership.test.mjs` 与 Chrome 的 `verifyCombatFailures`。

## 会话接入与生命周期

每局构建 `createBattleActions()`，每场构建 `createCasting()` 和 `createFlight()`。施法取消必须核对原凭据，冲刺接触按动作和目标去重。弹道成员视图冻结，位置与寿命由登记表拥有。批次只允许按原顺序保留成员，命中回调重入不得再次推进同一步。动作取消不抹除已经发出的弹道。

## 命中权限与元素

createCombat 的 accept 可注入弹道与目标的所属关系检查。生产调用要求同场、当前飞行列表、活跃目标和有效登记。每次 enterScene 更换 resolveFire 闭包并清空监听。失效、取消、重复或无效命令返回 false，无扣血和通知。追踪同时验证原登记命令和当前目标表，liveTarget 需要显式活动列表。投射物数值列只经领域命令写入。

`resolveFire(shot, target, point, amount, critical, element)` 成功后仅发布一次只读 HitEvent。默认 fire，也可传 ice，两者共用订阅和结算路径。monsterImpact 从元素预设选择颜色。计算执行器仍通过 ProjectileCompute 注入，设备归宿主持有，超时、失败和溢出由 CPU 校验补算。

`ProjectileCompute.run(pathAt, circleAt, activeShots, activeActors)` 接收两侧活动行数，每行四个数。租期内越界读取返回零，结束后读取抛错。后端只产出候选或失败状态，CPU 复核和结算保持原时序。投射物列清单在运行时冻结。FireHitScope 私有保存退订句柄，重复 off 不会删除后来的登记。通知中重入 resolveFire 返回 false，调用方的下一步攻击由会话排队。依赖方向不变。

## 结算原子性与施法结束

`resolveFire` 在校验与扣血期间阻止递归。拒绝、零伤害或无效结果返回 false，结算函数抛错时释放锁并向上传播。只有实际伤害提交或显式 cancel 才消费弹道。成功后通知当前场景，拒绝不留延迟写入。空间索引使用 world 的 begin、update、end 批量同步，切场和销毁调用 clear。

`const off = casting.onEnd(cleanup)` 按实例订阅。推进到释放、取消匹配的施法或销毁时先移除当前动作，再发出该次只读凭据。过期取消无通知。off() 或 offEnd(cleanup) 可退订，销毁清空订阅。调用方只用凭据识别动作，结算仍使用 advance 的直接返回值。

### 场景与弹道的只读边界

`const source = battle.events` 只代表此刻的场景。换场后通过新的 `battle.events.onHit(fn)` 订阅。旧 source 的 on、off、返回的退订函数和旧 resolveFire 都失效，即使新场景使用同一个 fn。销毁重复调用无效。弹道视图的阵营、元素、伤害及数值列均不可改写或重定义。跟踪对象留在应用的局内登记表中。施法前摇和飞行寿命由 data 的技能规则提供，表现预设只控制反馈。

预测任务的 `ProjectileCompute` 仍只收容量、有效长度和按索引读取的函数。每台设备的执行器共享 compute 提供的三组槽位，每页保留自己的 CPU 掩码。取消先让所有旧任务失效，再逐页释放。某一页释放失败时继续释放其余页，最后上抛 AggregateError。迟到的初始化结果就地释放，异步清理异常记入控制台。

### 弹道登记输入

`roster.validateIncoming(rows)` 在获取容量前验证整批。只接受普通或空原型的自有数据字段，阵营、种类、元素、有限伤害与暴击标志按 Projectile 类型检查。访问器、继承模板和可变伤害对象抛出 TypeError。调用方可以先把模板展开到自有字段再生成弹道。直接 attach 和 sync 同样校验，错误输入不挤出旧成员。数值仍由 memory 的行池保存，未新增依赖。

## 首次命中与追帧

`resolveFire` 在结算前仅读取一次命中坐标，坐标或身份查询换场时返回 false。伤害已提交后换场仍返回 true，组装事件读取 tick 后再核对代次，通知中换场也会停止旧分发。`FireHitScope(source)` 先登记本次监听身份，再向来源注册。注册中关闭会立即退回迟到的退订函数。dispose 先使回调失效，逐个清理，退订异常时用同一包装监听调用 offFireHit，最后汇总错误。即使来源拒绝两种清理，旧回调也无法通知业务方。

`createProjectileForecast(scheduler, compute, canSubmit)` 的第三参数是可选同步只读查询，独立使用时默认允许提交。返回 false 仅省略本步末尾的预报，当前步照常精确扫掠，不延长旧票据。每次提交使用原步号和下一步截止，保留掩码范围、身份校验和唯一结算。无新增依赖。

`forecast.statistics()` 返回冻结的本局累计快照。submitted 是后端调用数，completed 是正常返回数（含迟到和非法结果），late 是返回时已失效数，rejected 是异常或非法结果数，fallback 是截止时调度器选用 CPU 的批数，coalesced 是追帧中略过的批数，invalidTargets 是目标身份或位移复核拒绝次数。accepted 按可用弹道查询计数，包括经验证的无命中，与批次数分开。原 usage 和离线诊断帧结构不变。

### 施法、飞行批次与预测页

每场持有独立的 `createCasting()`。正常结束和主动取消在清空前摇后调用 `onEnd` 订阅者，返回的清理函数和 `offEnd` 仅影响该实例。销毁清空待执行技能和所有订阅。结束回调内更换施法或销毁实例时，`advance(dt)` 返回 null。

`flight.finish(batch, remaining)` 只读取一次保留项。原批次已被清空、替换、追加或销毁时返回 false。合法子集保持顺序，成员未变时复用原视图。`roster.validateIncoming(rows)` 返回冻结的只读成员列表，拒绝空洞、索引访问器和非有限数值。冻结的列表可以复用，逐行归属每次重新校验。批量同步在回收旧行之前完成两组输入的校验和冻结准备。

预测页先登记再打开计算实现。取消时撤回尚未打开的页，已提交的页仍按已有租期回收。初始化失败时本步走 CPU 网格，已失效的初始化结果只释放一次。取消和关闭不改变命中判定。依赖方向不变。

每局分别构建 `createBattleActions()`、`createCasting()` 和 `createFlight()`。施法取消必须核对原凭据，冲刺接触按动作和目标去重。弹道成员视图冻结，位置与寿命由登记表拥有。批次只允许按原顺序保留成员，命中回调重入不得再次推进同一步。动作取消不抹除已经发出的弹道。

疾风步的显式方向是现有待施法记录 `PendingSkill.gustDirection` 的可选只读值：施法接受时由 casting owner 拷贝、单位化、冻结，仅对 Gust 生效；取消/完成/场景释放跟随原施法生命周期。应用将到期快照传给技能执行，不在前摇后重采输入，不改变普通攻击与其他技能的锁定策略。无有效方向则保持原目标辅助，消耗、冷却、位移速度、路径命中和无敌时间不变。

武器数据提供统一 weaponStage(weapon,index)，原三剑沿旧阶段参数，长枪前两段携带 thrustWidth 虚拟命中半宽，按单位瞄准方向的前向投影与侧向距离筛选，不走旧近身无方向命中；第三段复用扇形。命中仍通过原 clearStrike、伤害/击退/重击/去重和动作缓存契约；技能的计划及疾风步不改变，装备栏不能在活动连段中改变阶段。

### 改写屏障与武器

`swingImpact(stage, base, weapon, power, roll, barrierT)` 在命中时读取剩余屏障秒数，未传按零处理。返回的 stroke 只对本次攻击有效。勾线延长前两刺，泼彩让第三击的 SwordAim.fullCircle 生效。两者继续共用距离、障碍、去重和伤害结算。屏障的消耗与计时仍由角色模块负责。

`shellDamage(target, attacker, damage)` 与 `resolveMonsterHit(target, attacker, 'sword', damage, options)` 共用蓄力防御查询。按套装加成、合甲减伤、致死判定、伤害通知的顺序结算。敌方光弹复用现有轨迹扫掠与屏障判定。

残线骑士架剑时，普攻结算返回的 `impact.guarded` 在锁定方向的前半平面为 `true`，侧边界与背后为 `false`。正面伤害向上取整减半，原伤害 1 仍算正挡。法术或架剑以外的攻击省略该字段。甲壳虫只在实际减伤时返回 `true`。

### 武器倍率的取整

`swingImpact` 对两位以内小数的段倍率与武器倍率分别转为百分之一单位，先乘整数再除以 10000，最后按原先的普通伤害、暴击顺序各取整一次。更高精度的自定义倍率仍走原浮点乘法。回归用例为铁剑第二段面板 56，准确普通伤害 81、暴击 122。详见[装备数值报告](../pixel-balance-engine.md)。

### 衣裤与传奇

swingImpact 通过武器 id 与合法传奇词条判断铁剑第三击 +4、双刃第二击 +3。先结算基础伤害和暴击，再追加一次固定值。延用单次命中和单次遗物判定，不改变时序。

### 河谷狩猎

玩家受击按来源 kind 区分残线小卒的 18 像素盾推，沿用原阻挡检查。

### 猎装与改写屏障

`swingImpact` 在命中或发箭时读取屏障。拳套第二段可提前挑飞普通敌人，沿用首领免控；长棍第三段半径增加 12 像素；弓箭速度 280→350，寿命仍为 0.6 秒。第三段词条在首次取整前乘算，暴击沿用原二次取整。传奇拳套第二段结算后固定追加 4，传奇长棍第三段环扫，传奇弓第三段附带两支 ±0.28 弧度、主箭伤害一半向上取整的侧箭，共用本次暴击，容量不足时仅尝试发主箭。传奇无需屏障。

### [战斗表现](../combat-presentation.md)

`createBattleActions` 通过 `swingContact` 只读暴露本次首次命中的时间、方向、暴击与已有停顿秒数。开始下一击、重置或释放都会清除。原 `swingContactAt` 查询保持兼容。


实战与仿真通过 `resolveMonsterHit` 统一在致死检查前应用甲壳减伤，再由角色所有者提交伤害。`projectileBody(kind)` 提供相对脚底偏移和命中半径，供 CPU、GPU 候选和多队首触点查询使用。`createBattleActions().defense` 返回举盾或闪避的只读动作进度，时窗来自 `PARRY_SECONDS` 和 `DODGE_SECONDS`。

## 独立跳跃与空中普攻

独立起跳窗口 0.32 秒。单次起跳只接受一次普攻，无额外无敌和 MP 消耗。空跳落地只进入恢复。空中普攻复用 planJumpSlash 和武器攻击加成，落点受场景碰撞限制。旧 jump_slash 保留入口，两种跳攻均沿用已有保护，不额外获得无敌。空中按攻击时剩余不足 0.20 秒，前进距离按剩余时间缩短。位移随固定步缓入缓出，沿途检查碰撞，落地时只在实际位置结算一次。

```text
独立出招 → 接触去重 → 主动防御 → 防围攻 → 结算实伤 → 受击反馈
              ↑                     ↑
同轮弹幕共享身份，每个防守者独立记录   首次受伤锁定来源，同源追击不续期
```

普通受伤保留闪白、击退和受击姿势。防围攻仅拦截来自其他敌人的伤害，基础 0.20 秒，星辉余韵每级增加 0.05 秒，最高 0.35 秒。无攻击者的环境伤害不占用这段保护。发射者身份与近战反击对象分离，远程命中不会变成近战推退。清场时清除记录。

### 结算与通知

`weaponEffects(stage, weapon, barrierT)` 读取接触时的屏障、连段和装备，返回画法及传奇效果。`swingImpact` 统一结算伤害，附伤不额外触发暴击或遗物。甲壳虫实际减伤时由 `resolveMonsterHit` 标记 guarded。

命中由 createCombat 结算，伤害通知由会话的伤害结算者负责。外部只取得 onHit/offHit 或 onDamage/offDamage。先提交结果，再发送只读快照。退出时销毁订阅，旧订阅和退订函数均不能影响下个场景。

### 命中与成长

createCombat 的 damage 结算回调最后一项为本次弹体的只读身份，用于关联发射批次。命中事件不携带弹体。planJumpSlash 与 planCrescent 从 SkillPower.growth 读取可选加成，planStarlight 和 planGust 通过可选末参读取。

### 实战留名

`createBattleActions(enrollment, equipped)` 每位战斗者各一份。实际出手先用 `recordSwing(key, stage)` 关联一次挥击或一组箭。只在有效普攻伤害落账后用 `weaponContact(key, victim, defeated)` 查询是否触发。正面窄刺按同一次实际命中的不同敌人计数。盾反成功且反击可达时，`counterWindow(from)` 记住这一次敌人登记和枪的身份，随战斗时钟推进，1 秒到期。盾反的直接反伤不能算追刺。

同次群攻最多一份反馈，场景替换、销毁或读档清空临时凭据。装备端确认首次留名后通过原命中事件发布只读的 `flourish`。后续同类命中可重复出现短光痕。动作、伤害、射程、暴击、掉落流均无改动。仿真用合法满阶武器指定 `deed` 即可回放同一份效果。例见 `tests/integration/weapon-deeds.test.mjs`。

### 可携带物件

`propOptions(position,solid)` 返回当前最近可用物件的只读快照和允许动作。玩家及仿真人形角色使用同一 `use` 入口，传入预期物件 ID 并在执行时重新检查距离、阻挡与可用性。按住期间丢失物件或更换场景时取消。AI 只能以观察结果规划，实际轨迹、命中与结算仍归原物理场景。

## [技能与衣裤共鸣](../../decisions/017.md)

resonanceStrike(id, origin, lock, enemies, kit, rank, clear) 接收当前场景只读目标、地面通行查询与装备快照，返回 hits、marks、proc 和 pair。无有效目标返回空命中。只在可见且距玩家不超过 220 像素的候选中选择，每次最多 8 个不同目标，回刃逆序追加各 1 次，雷链最多 6 段。无订阅、写入或递归。首领免控。升级每级主伤 +2、冷却减 0.2 秒。
