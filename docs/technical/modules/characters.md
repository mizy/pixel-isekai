# 角色 · characters

[模块索引](README.md) · [目标目录](../../../src/characters/) · [架构契约](../architecture.md)

公开入口为 `src/characters/index.ts`（目标协议）。允许直接依赖：data、memory、compute。

| 契约 | 约束 |
| --- | --- |
| 输入 | 属性定义、移动与受伤命令、感知快照、显式只读的压制事实 |
| 输出 | 有效句柄、属性、实际受伤结果、死亡/复活/压制命令的冻结只读结果与行为意图 |
| 独占状态 | 生命、法力、位置、状态、行为记忆与怪物登记表的死亡倒计时/复活/压制写入 |
| 副作用与清理 | 处理本领域命令，AI 只产生意图；过期对象被拒绝且不写入 |
| 验收场景 | 槽复用后旧目标失效，预览受伤不影响本局，过期怪物不能复活或压制 |

`motion.face({x: 1, y: -1})` 与行走共用屏幕坐标，右为零，向下为正。只读 `heading` 保留弧度，`dir` 供四向接口使用。停步保留朝向，零向量和非有限输入被拒绝。

普通移动按方向归一化，摇杆超过死区即跑步。主角默认每秒 48 世界像素，按住 Shift 加速到 72，松开恢复 48。两档按实际位移推进同一跑步周期，保留装备、技能和攻击修正。

## 内部目录

`appearance/`、`attributes/`、`behavior/`、`behavior/actions/`、`behavior/decisions/`、`behavior/perception/`、`behavior/scheduling/`、`behavior/states/`、`health/`、`monsters/`、`movement/`、`npcs/`、`player/`、`status/`。仅供本领域内部组织实现。

## 角色与怪物存储

- `createCharacters(capacity)` 用 `memory` 句柄持有角色生命与位置，接受 `spawn`、`applyDamage`、`despawn` 命令，提供只读 `health`、`position` 查询，`dispose` 重置 Arena。
- `createMonsterRoster(arena, capacity)` 拥有怪物数值列（`MONSTER_NUMERIC_FIELDS`：`x`、`y`、`hp`、`attackCd`、`hurtT`、`flashT`、`animT`、`targetX`、`targetY`）与句柄生命周期，基于 `memory.createRowPool` 的行池，不暴露行、列或句柄。
- 输入为会话持有的普通 `Monster` 兼容对象；`attach` 把数值属性接到代次校验的行上，`sync` 保留活跃列表（主世界与地牢）并释放其余对象，`release` / `releaseAll` 手动归还，`has`、`size` 是只读查询。
- 命令 `damage(monster, amount)` 只对已登记怪物扣血，直接返回 `{ damage, hp, lethal }`（不截断、不改写其他状态）；未登记、已死亡、生命值耗尽、无效数值或 Arena 已重置时返回 `null`，调用方不得据此扣血。
- 命令 `advanceLife(monster, dt, suppressed, allowAliveSuppression)` 接管主世界怪物的死亡倒计时、复活与压制写入，返回冻结只读快照 `{ outcome, x, y, hp, respawnT }`：`dead` 表示仍在等待（倒计时未到 `0`、`respawnT` 为 `Infinity`，或到点时被压制而改为 `Infinity`，均不复活）；`respawned` 在 `respawnT - dt <= 0` 且未被压制时把 `dead=false`、`hp=maxHp`、`x/y=homeX/homeY`、`moving=false`、`flashT=0.25`、`attackCd=0.6`、`stunT=0`，时序与数值和旧实现一致；`suppressed` 仅在存活且 `allowAliveSuppression` 为真（非守卫）时把 `dead=true`、`hp=0`、`respawnT=Infinity`；`active` 表示存活且未被压制，调用方继续原有定身与 AI 流程。压制事实由调用方以布尔值显式传入，本命令不接收 session、可变回调或回调函数。
- 命令 `retire(monster)` 用于退场：置 `dead=true`、`respawnT=Infinity` 并返回冻结快照 `{ outcome: 'retired', ... }`，不改 `hp`、位置或计时。
- `advanceLife` / `retire` 对未登记、已归还、槽位被他局占用、Arena 已重置的对象返回 `null` 且不写入任何字段（`advanceLife` 还拒绝非有限 `dt`）；调用方只读取结果里的坐标与状态，自行触发爆炸特效、首次复活剧情与存档。
- 副作用与清理：离开活跃集合的对象先写回最后数值为普通属性再归还槽位，因此保留的旧引用不能写进下一个占用同槽的怪物；Arena 重置后所有旧句柄失效（`has`/`size` 为空、`damage` 返回 `null`），重复归还安全。两局各自持有独立 Arena 与行池，相同槽号互不串写。上限写满时 `attach` 抛出 `RangeError`，不覆盖活跃槽位。
- `spawnMonster(rng, kind, px, py, role, over)` 产生与既有存档一致的怪物兼容对象，数值列由 `createMonsterRoster` 接管。
- 验收：`tests/integration/battle-ownership.test.mjs` 覆盖两局隔离、槽位代次复用、上限、旧引用不能串写、扣血命令与 Arena 重置；`tests/integration/respawn.test.mjs` 覆盖死亡倒计时、复活数值与时序、压制与守卫/潮汐特例、首次复活剧情触发、过期对象拒绝与只读结果。

主世界和地牢都通过 advanceTimers 更新攻击、受伤与闪白计时。consumeStun 负责硬直及首领预警打断。defeat 只接受本局登记且尚未死亡的对象，成功后才允许应用发放奖励。地牢和首领永久退场，守卫和普通敌人的等待时间分别为 12 秒和 17 秒。据点压制使用 suppress，resumeRespawn 仅唤醒永久停留在死亡状态的普通敌人。无效时间步或过期对象不触发计时与剧情。

## 怪物行动与受击

战斗命令提交后才产生[动作事实](../combat-presentation.md#action-lifetime)。例如 `actions.worldTurn(turn, collision)` 提交石侍的发射意图，调用方确认整组弹体已入场后才调用一次 `actions.emitted()`。不在释放步、已发射、已中断或登记过期均拒绝。精英退招计时独立于眩晕时长，重置动作也会清掉旧锁点和冲锋剩余位移。死亡复活、退出后重新登记与切区共用动作清理，复活仍保留原有闪光与冷却。

地牢与仿真在亲卫入队后调用 `boss.resetPhase(delay, joined)`。传入实际新增数才会得到召唤动作，缺省为零。弹幕成功发射后调用 `finishMove()`，冲锋最后一步用 `charge(position, hit)` 收势。正常近战、下一次前摇、打断、死亡和释放登记会撤销旧动作。名册按模拟秒更新 `wildReaction` 和 `reactionAge`，不会向外暴露写入器。

吞色巨兽由真实控制触发 `stagger`，以当前 `stunT` 决定是否仍失衡。新一击锁定时记入 `bossPhase`，不在同一次攻击中重新检查血量。调用示例和降级顺序见[首领动作](animation.md#boss-clips)。

- `roster.actions(m)` 只为本局已登记且未死亡的怪物返回冻结的 `MonsterActions` 命令集。会话通过 `entities.monsterActions(m)` 获取。同场景连续登记复用命令集，死亡、退场、归还、同步移除或 Arena 重置后旧命令失效。即使原对象重新登记，旧命令也不能写入新代次。保留存档和调试使用的兼容对象，应用在行动和受击路径按只读视图使用。
- `actions.worldTurn(turn, collision)` 只提交行为函数约定的冷却、漫游、朝向与动作字段。`actions.dungeonTurn(turn, dt, collision)` 提交地牢普通敌人动作。像素改写用 `actions.rewrite(stun, interrupt)` 延长定身并按结算结果打断预警。
- 生产受击调用 `roster.damage(m, amount, { ...impact, collision })`。先校验数值，在临时坐标试算击退，再核对存活、生命和登记代次。通过才提交位移、硬直、受击计时和扣血，失败返回 null。应用按原坐标通知表现。两参数和第三参为 'impact' 的分步命令保留兼容。怪物的 attackT、castT、idleT、stunT 也由列存储所有，外部只能读。
- 碰撞实现仅收到临时坐标。回调结束后重新校验登记代次、存活状态和有限坐标，再提交位置与步态。非有限坐标取消本次位移，已扣血的致命伤仍可结算。换代时旧受击流程停止，不对新对象触发死亡和奖励。
- `actions.bossActions()` 提供首领激活、阶段、计时、预警、冲锋、恢复和调试生命命令。战斗域生成决策，应用负责召唤、伤害与特效。首领步行半径为 14，受阻仍推进动画，冲锋沿预警时锁定的速度移动。独立遭遇测试与完整会话均通过本局登记表提供动作命令，拒绝脱离登记的对象。
- `tests/integration/monster-ownership.test.mjs` 覆盖实际追击、近战、受击与地牢入口，以及跨局、同对象重新登记、碰撞中换代、无效坐标、额外字段和过期命令。

## 玩家生命与法力

`createPlayerVitals(arena)` 在会话 CPU Arena 中预留一行 Float64 数值。每次 `reset()` 返回当局独立命令与标量查询，默认上限为 60 HP、30 MP。新局不继承上局的旧冒险装标记。重开会归还上一代槽位，`dispose()` 永久关闭工厂。旧命令返回 false 或 null，旧查询抛错。场景切换保留当前角色。

- `player/` 持有私有行。通过 `read('hp')` 查询，使用 `spendMana`、`regenerate`、`heal`、`refill`、`equipCloak`、`levelUp` 更新。等级与装备由调用方传入。存档只保存当前 HP、MP，`restore(level, outfit, hp, mp)` 重算上限并限制到有效范围。
- `health/` 负责上限、回复率、恢复边界与受击判定。`damage(amount, protection)` 依次检查免疫、屏障和星辉护盾，返回冻结的抵挡类型、实际伤害、剩余生命和致死标志。应用根据结果消耗护盾、处理击退与死亡反馈。
- `debugHealth` 服务于调试命令，`debugSet` 仅供旧版调试属性适配。应用的 PlayerState 将这些字段声明为只读，绘制与存档按原字段读取。领域不保存应用对象。
- `tests/integration/player-vitals.test.mjs` 覆盖受击顺序、复活、药水与装备、升级、存档往返、实例隔离及销毁。

## 行为、移动与状态计时

入口均由 `characters/index.ts` 导出。行为函数只读所需字段，返回本步增量，不保留实体、随机源或碰撞查询。会话按原顺序提交怪物意图，登记表独占怪物字段写入。每只敌人重新读取玩家状态，前一只敌人造成的无敌或模式切换在同一步生效。

- 主世界在登记、死亡、压制和硬直检查后调用 `monsterTurn(m, playerOrNull, dt, samples, blocked)`。非游玩状态传入 null。感知和调度按警戒半径与无敌时间选择目标，远处每步照常更新冷却和漫游。追击进入 17 像素内转为面对目标，冷却到期才发出攻击意图。丢失目标后沿用漫游点，到期依次采样行为等待、行为角度、特效半径，阻塞时保留旧目标。

- `npcTurn(n, player, dt, sample)` 返回状态、移动或重新选点请求。到站先抽等待时间，再由 `npcDestination(n, route, hours, sample, blocked)` 按日程覆盖等待或尝试最多十个自由目的地。路线受阻短暂停留，自由漫游受阻重新选点。
- 怪物与居民按实际位移调用 `monsterStride` 或 `npcStride`。完全受阻时普通怪物保留朝向与动画时间。地牢敌人的专属决策仍在原入口。
- `tests/integration/behavior.test.mjs` 覆盖两种城镇布局的实地图碰撞查询、连续敌人行动、无效目标、路线与随机抽样、移动和计时边界。

## 玩家位置、移动和状态

`createPlayerMotion(arena)` 在本局 CPU Arena 中通过 `createRowPool` 预留一行，坐标、步行动画时间、动作和状态数值使用连续 Float64 列。方向和布尔标记随私有行一起换代。应用把 `reset(spawn)` 返回的当代命令挂到 `session.motion`，通过 `read('x')` 等查询投影出原有玩家字段。应用持有场景、存档和输入，生命、法力与技能冷却仍由原有实例处理。

- `motion.walk(session.activeCollision(), mx, my, modifiers, dt)` 使用 `playerStep` 计算方向、速度和半径。碰撞实现只收到临时坐标。校验后提交位置，按实际距离调用 `playerStride(distance, animT, sprint)`，完全受阻仍转向。`displace(collision, dx, dy)` 用于击退、突进、跳斩分步落地和挥剑前移，保留步行相位。
- `relocate(point)` 只更新坐标，适用于边界纠正和回档。`teleport(point)` 同时停止移动。`respawn(point, dir)` 还会设定朝向和两秒无敌，用于复活及地牢出入。进入地牢沿用本局行，保存时仍记录地面返回点。
- 按 `advanceProtection(dt)`、战斗冷却、`advanceTimers(dt)` 的顺序推进。`receiveHit(impact.timers)` 只接受受伤、屏障或星辉结算所需字段。`startSwing`、`advanceSwing`、`markHit`、`interrupt` 更新挥剑进度。`face`、`cast`、`barrier`、`recover`、`starlight` 处理动作和效果。旧调试脚本的属性赋值由应用适配，`session.motion` 不提供通用写入命令。
- 回档与新局重置行，旧命令返回 false、读取抛错。销毁时调用 `dispose()`，不再接受重置。碰撞过程中换代或得到非有限坐标时丢弃结果。无新增订阅和存档字段。
- `tests/integration/owned-motion.test.mjs` 验证无效输入、实际步行距离、技能与受击位移、跨局隔离、地牢切换、复活、回档、槽复用和销毁。

### 登记与所有权检查

会话从 characters 取得角色命令。调用 `entities.monsterActions(monster)?.dungeonTurn(turn, dt, terrain)` 时，角色域按本次登记的有效性决定能否提交。地形只接触临时坐标。退出或同对象重新登记后，旧命令返回失败。怪物动作内部状态按需要的字段定义，未开放整行写入接口。

架构检查使用 TypeScript 解析类型声明，跟踪经数组、迭代、回调或别名取得的 Monster、Npc、Projectile。非所有者直接赋值、批量写入或把活对象交给移动碰撞会被拒绝。正反例见 [actor-writes.test.mjs](../../../tests/architecture/actor-writes.test.mjs)。

居民由 `createResidents(arena, capacity)` 按本局出生点数量预留 CPU Arena。位置、目标、等待与动画计时等 16 个数值字段按列存储。reset 复用列并返回冻结视图，原视图保留离场前的位置。pick 和 advance 只接受本次登记的视图。跨局、过期、销毁和碰撞回调期间换局均拒绝提交。地图碰撞只接收临时坐标，交互点读取同一个只读视图。销毁会话先释放登记，再归还 Arena。

`const cancel = residents.playMotion(npc, 'beacon', 2)` 请求两秒动作。省略时长则由调用方取消或替换。无效视图、标识或时长返回 undefined。成功返回一次调用专属的取消函数。重复取消、换局、销毁或动作已被替换时返回 false。成功的 `advance` 按 dt 推进私有 clipSeconds 列，`npc.customClip` 返回只读快照。动作不控制移动、不写入存档，也不依赖纹理。见[居民生命周期验证](../../../tests/integration/owned-residents.test.mjs)。

`residents.advanceMotions(dt)` 专供主世界对话推进手势，既不选路也不移动居民。普通游玩只调用 `advance`，避免重复计时。`residents.clearMotions()` 在切场时取消手势，保留位置与行为。每个动作句柄仅可取消自己的那一次播放，销毁后两个命令均返回 false。

## 活动频率与登记

每局调用 createActivitySchedule()，按角色引用记录模拟时间。近处、警戒范围及紧急状态每步更新，超过近距至 960 世界单位每六步更新感知，更远处暂停感知。巡逻按原有步序移动和抽样，游走居民与播放动作的居民每步更新，静止居民允许休眠。死亡复活和战斗状态保持必要更新。调度结果为 dt 或 null，与镜头和画质无关。怪物数值列仅由登记表写入，actions(m) 返回连续登记期内的命令，释放或重新登记后旧命令失效。

## 主世界批量决策

`createDecisionBatch(spawn?)` 只依赖 compute 的 Worker 池和已有角色规则。每步先 `begin(tick)`，再按原序 `turn(i, actions, actor, player, dt, samples, blocked)`，最后 `submit(tick, actors, player, identify)`。256 至 1024 行时按需发送坐标与警戒半径副本，下一步核对范围、对象登记、坐标和易伤状态，过期、异常或边界情况回到单体 monsterTurn。随机数、攻击冷却和结算一直由主线程处理。256 是启动条件，收益仍待跨设备测定。换场 cancel，结束 dispose，accepted 只读累计采纳数。

## 登记身份和旧引用

`const actor = roster.attach(input)` 接收可扩展的普通对象。登记表将字段复制到私有行，数值列仍由 memory 按代次管理。actor 与原引用都只可读。活动期间写入会失败，禁止删除和重新定义属性。嵌套召唤标记为冻结快照。跨池同时登记和超容量会抛错，批量 sync 校验失败撤回待登记视图。

`roster.id(actor)` 仅查询，未登记或过期返回 0。死亡、复活和连续 sync 保持编号。release 使动作凭据失效，保留的视图可修改已脱离存储的值，再登记取得新编号。resetRun 回收全部登记并重置本局序列。场景只读坐标和动作，写入须经角色命令。见 scene-ownership、run-replacement 和 observer-counts 回归。

## 切场与巡逻

会话在切场时调用 `roster.revokeActions()`，仅撤销当前动作和首领操作能力，保留登记、编号和坐标。旧动作不能提交碰撞中的位移或伤害。下个场景通过 `roster.actions(m)` 重新取得能力。无效、死亡或已释放目标返回 null。

跳过感知的模拟步可调用 `actions.advanceIdle(dt)`。仍在目标三单位以内且本步未到决策时刻才更新冷却与空闲计时并返回 true。无效步长、过期能力、到期或仍需移动时返回 false，不改状态。此时调用方按原顺序执行 monsterTurn 和 worldTurn。此路径不增加依赖。

野外精英由 `monsterTurn` 提议蓄力和结算。通用时间见 `ELITE_STRIKE`，具体范围与冷却见 `eliteZone(m)`。裂爪灰狼与森林巨哥布林在自身中心结算，山贼头目与残线守卫使用锁点。灰狼收势冷却仍取自 `WOLF_POUNCE`。只有本次登记下的 `actions.worldTurn(turn, collision)` 成功提交、蓄力由正数自然归零时才开始重击收招。打空同样收招。一次攻击只提交一次命中意图，伤害、护盾与无敌仍由原战斗路径结算。过期或无效的回合不能提前结束蓄力。

主世界灰狼由 wolfTurn 在普通决策与批处理路径共用。worldTurn 提交 castT、attackT、目标点和位移，计时仅推进一次。改写或重击中断动作，复活清空扑击状态。

裂爪灰狼先扑击，再用 `eliteWindup` 蓄力重拍。重拍时 `attackT` 仍为 0，名册独立推进 `elite_attack` 表现时钟。定身、死亡、压制直接撤销蓄力和收招，释放登记清除收招，复用不会重播。主世界即便不需要感知，也会推进表现时钟，不改变决策调度。

狼王共用 wolfTurn，secondPounce 由怪物行动命令更新。仅首扑收势后可再次锁定，阻挡、重击、改写或死亡会终止追扑。第二次收势后使用 WOLF_POUNCE.kingCooldown，预警与行动共用恢复结束阈值。

### 野外首领

spawnMonster 校验 fieldBoss 与基础种类。monsterTurn 锁定起手距离，命中时复核当前位置与路径，由名册统一应用，复活清空攻击阶段。

残线骑士沿用 fieldBossTurn。蓄力与攻击期间锁定原方向并限制击退，结算额外复核视线。被硬直中断时清理剑路，保留收招冷却。

野外普通怪由 monsterTurn 选择蓄力、位移、命中与收招，名册应用变更。冲刺途中检查碰撞，击退不移动已锁定的施法者，眩晕与重生清理攻击。

monsterTurn 可返回只读 shot 发射参数。提灯幽灵在攻击进入第 9 列时给出一次初始位置、速度和寿命，hit 保持 false。应用层在 worldTurn 成功后申请弹道名额并交给 flight 管理，申请失败不补发直接伤害。

多发时应用层统一消费 monsterTurn 的只读 shots 数组，一次 spawnProjectiles(shots.length, ...) 申请整轮，不能再消费旧 shot。兼容字段 shot 仅在单发时指向唯一一项。遗迹石侍在起手、发射都检查两侧通路，任一侧无法生成时整轮取消。飞行命中仍由应用层调用战斗扫掠。纸鹤的起手朝向由角色名册在斜掠时保持，锁点对应翼尖，落点由该朝向偏移得出。

### 河谷狩猎

monsterActions(m)?.drain(lost) 仅允许活跃猎色水蛭按玩家实际失血恢复，返回实回血量，最多 4。

## 药园居民

createGarden() 每局创建一个实例。仅 isGardener(id) 通过的 vera、nico 使用 step，输入居民、玩家、时段、三株草、碰撞查询、步长与移动命令。decide 更新短期意图，返回候选分数、排除原因和选择副本，回放复用同一逻辑。居民位置只由 residents.gardenWalk 更新，过期实例或受阻返回 false。picked 只记亲见，exchange 仅在相遇可见时转述亲见并返回说话内容。talk 处理到场，invite、choice、answer 处理自愿选择，无邀请时答复无效。advance 以游戏秒结算，snapshot 与 restore 交换 data 的 GardenSave，无外部存储或网络依赖。


无渲染战斗也通过 `createMonsterRoster` 注册和释放怪物，由登记的动作命令处理位移、控制、受击与治疗。`heal(amount)` 只供实验治疗策略恢复已登记存活单位，不改变冒险掉落或复活条件。

哥布林王执行重砸后由 `finishMove` 设置只读表现余时 `bossSlamT`，随名单时钟衰减。决策、碰撞和技能冷却均不读取此值。

残线守卫锁定初始位置，山贼仅在前段跟踪，森林巨哥布林延长收势。角色行为保存锁点，结算时调用 eliteZone，裂爪灰狼继续使用扑击后的追击行为。

动作所有者在实际撞停、侧行反向或闭甲减伤后记录 wildReaction，reactionAge 由名册推进。离场清除，回放只读，不改变移动与判定。

残线骑士架剑时，`roster.damage(m, amount, { ...impact, collision })` 成功后按 `impact.guarded` 记录受击动作。普攻正面为 `front_guard`，侧背为 `rear_hit`。受击计时结束、出剑、中断或离场即清除。死亡立即作废旧命令，复活时重置蓄力计时。

### 装备生命上限

`playerMaxHp(level, outfit, equipmentHp = 0)` 统一供正式角色、仿真、预览与读档使用。应用从装备取得体质换算后的整数，在换装后同步调用 `vitals.equipHealth(level, outfit, equipmentHp)`。提升上限不回血，降低时只裁去超限部分。如果同一事务保存失败，立即调用返回的撤销函数恢复先前的上限和血量。角色已替换、生命已变化时不回滚。升级、购买旧冒险装和读档保持各自原有的回补规则。

## 居民感知与行动

`residentIntent(n, profile, player, threats, solid, previous, elapsed)` 返回冻结的候选、排除理由、选择和短时记忆。职责、视野、行动能力和谨慎程度可独立配置。个人只保留最近目击坐标和剩余秒数，失去视野不能追踪实时位置。重新看清空地立即清除。避让检查八个方向和最近危险距离，无法安全移动时等待或警戒。药园沿用承诺、转述和信任记录，共用视线与有效候选选择。

`residents.advance(n, player, dt, hours, nav, chosen)` 由原登记表复核对象、执行碰撞与朝向，紧急行为保留日程目标。短时警戒不写档，长期药园记忆沿用原存档。

居民目击危险后只向 32 像素内且相互可见的邻居转述。接收者保留一秒短时记忆，不能把消息继续转发。能直接确认目标消失时立即解除警戒。仿真和实机共用 residentVisible、residentIntent 和 onDuty。

`companionKit(profile, owned, current)` 评估独立实例的可用武器族、偏好、攻击与射程，原装备保留小幅优先权。技能沿已学优先级选取，检查等级、武器适配、法力预算与去重，上限三个。无可用物品时不虚构武器或技能。`stoneRetreat` 在传入的可见静止石块中选可安全后退的目标，实际踢石或投掷由竞技场重新检查触及范围和弹道。

### 注意和风险判断

`npcs/judgment.ts` 使用朝向、连续目击位置和经过时间估计接近速度。近身察觉仍受墙体阻挡。危险时回看最近目击方向，视线恢复时修正旧消息。反应速度与路人停留时间分别由 reaction 与 interest 控制。路人离开两秒后重置注意，避免在范围边缘反复停步。

守卫只在自己看清单个威胁、受威胁者及安全路线时移动掩护，固定岗位保留原位。避让比较八个方向与他人的间距，沿途检查障碍。没有开放新交互入口。评分与候选保留在 residentIntent 结果中，现场位置由居民登记表提交。

`residentIntent` 的可选环境 destination 为当前工作目标坐标。工作优先于路人，危险和警戒优先于工作。谨慎居民看到前往目的地方向有近处威胁时暂缓赶路。返回的 witnessed 仅代表亲眼确认，转述不能代替攻击视线。保持纯查询，不加载街区或读写历史。

## [生活模拟与智能 AI 工厂](../character-ai.md)

`createLife(config)` 按稳定角色 ID 持有需求、活动计时、交谈配对和冷却。`step` 接收只读人物位置、时间、遮挡与告警查询，返回行动回执。用 `profile`、`action`、`partner`、`explain` 查询，`snapshot` 与 `restore` 隔离局次。工厂与游戏共用 `lifeVariant`、`lifeProfile` 和该执行器。
