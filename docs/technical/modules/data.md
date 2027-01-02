# 内容定义 · data

[模块索引](README.md) · [目标目录](../../../src/data/) · [架构契约](../architecture.md)

公开入口为 `src/data/index.ts`（目标协议）。允许直接依赖：无。

| 契约 | 约束 |
| --- | --- |
| 输入 | 原始表与版本 |
| 输出 | 按稳定 ID 查询的只读内容 |
| 独占状态 | 角色、技能、物品、地图和表现定义 |
| 副作用与清理 | 构建期拒绝坏引用，运行期无状态写入 |
| 验收场景 | 重复 ID、缺失预设或不兼容布局构建失败 |

`SIMULATION_HZ` 定义生产模拟频率（60 步/秒），供 application 时钟和 combat 固定步轨迹查询读取。

ACTION_SAMPLING 的 walkCycle 和 runCycle 定义左右脚各迈一步的世界像素距离，供 characters 和 animation 共同读取。

## 内部目录

`animations/`、`audio/`、`balance/`、`buildings/`、`characters/`、`dialogues/`、`effects/`、`equipment/`、`items/`、`maps/`、`monsters/`、`quests/`、`recipes/`、`schemas/`、`shops/`、`skills/`。仅供本领域内部组织实现。

## 物体模板与材质

`hitProfile({ kind, wolfKing, fieldBoss })` 按狼王、首领、基础类型顺序选择冻结的受击部位表，未配置的类型沿用直立体型。`balance/hitProfiles.ts` 中每段的 `height`、`radius`、`forward`、`side` 均为世界像素。地表、部位与材质不依赖图集。

`balance/physics.ts` 定义 `BODIES`、`MATERIALS`、重力和动作时长，`maps/places.ts` 持有地表参数与地图位置，`WORLD_PROPS` 只提供模板键和脚点。`portable` 允许外力发射。`slide` 为 (0, 1] 内的贴地冲量系数，与 `portable` 互斥，生成高度须等于半径。`GROUND_DRAG` 覆盖每种地表，单位为 px/s²。`durability` 允许受损，`wet`、`charged` 和 `splash` 定义初始状态及破裂效果。相同外观可以配不同质量或材质，伤害不读取外观名。新增内容先复用组件，特殊行为再由对应所有者提供协议。

## 当前定义表

`createCatalog(rows)` 校验稳定 ID 与 references 构成的有向无环依赖。重复、空 ID、未知目标和环导致整表拒绝。输入与查询结果均复制，供初始化或低频查询。领域将热数据一次性提取到自有列。此协议尚未替换旧版全部配置表。

`projectileKind(shot)` 是场景快照和特效共享的弹体类型查询。显式 kind 优先。旧数据缺少 kind 时，敌方使用 orb，其余使用 fireball。阵营决定拖尾配色，类型决定哪一层绘制弹体。

## 物品、怪物、交易与主线

- `itemLimits()` 返回以 `ItemId` 为键的冻结上限表。`monsterBase('slime')` 直接读取共享冻结行，重复查询不分配新表。角色领域按行创建独立实例。
- `recipeDefinitions()` 按制作菜单顺序返回只读 `RecipeDefinition`。动作只记录内容 ID、种类或分支。配方消耗见 `RECIPE_COSTS`，渡口支线消耗品奖励 `FERRY_REWARDS` 由预览与池岸安放结算共用，商店价格、素材名、来源和修补材料见 `SHOP`。定义不引用库存、交易或任务运行时类型。
- 初始化调用 `createTradeCatalog(recipeDefinitions())`，以物品和武器为引用目标，用已有 `createCatalog` 校验交易关系。调用方也可传入候选配方，重复动作、未知武器、无效分支或缺失引用会抛错。查询示例为 `catalog.get('forge:iron_sword')`。菜单索引变化不改变引用 ID。
- `MAIN_QUEST` 提供主线目标、提示、进度文案格式化函数、封印条件和引导显示参数。格式化函数只接收标量。阶段选择和目标搜索由 quests 负责。

行为验证见 [内容定义测试](../../../tests/integration/content-data.test.mjs)。

`audio/score.ts` 保留项目已有循环的步长和音序。data 仅提供冻结定义，播放位置和上下文归 audio。

## 表现定义

`KING_TIMING` 汇总地牢首领的前摇、冲锋、接触与收势秒数。`isKingCue` 缩窄表现字段的类型。战斗指令与动画共读时长，选招和命中仍由战斗模块判定。

`studioChallenge('gallery')` 返回挑战中心、严格交互半径及警戒距。`finishedPuppetStroke(fieldBoss, before, after)` 只识别无脸画偶的收招，名额与去重由遭遇所有者负责。`STUDIO_ECHO` 定义纸影位置和零攻击属性。`echo: true` 让普通哥布林底型取画偶皮肤，纸影不带 `fieldBoss`，也不能按名字识别。

从 data 公开入口按名称读取冻结定义。静态行和嵌套数组可共享，动态台词按标量生成冻结列表。定义不保存会话、设备、资源实例或播放位置。

- `TOWN_DIALOGUE.miraClear(2)` 生成带击杀进度的台词。分支和完成动作归 dialogue。
- `ACTOR_ATLAS` 定义帧区域与锚点。`ACTOR_ATLAS.castCells` 保留原图集的 16 个角色格，新增居民包从格号 16 起，由 assets 检查登记冲突和资源是否可用。换肤不改变登记格号。
- `ACTION_SAMPLING` 定义步态列、动作分段与法阵采样，`MONSTER_FRAMES` 提供程序帧尺寸和烘焙节奏。
- `PROJECTILE_TRAIL`、`IMPACT_SPARKS`、`FIREFLIES` 分别定义弹道拖尾、命中火花和夜间萤火虫。计算与绘制归 effects。
- `PROJECTILE_TRAIL.sampleDistance` 为火球 CPU 尾迹的世界坐标采样间距（7 像素）。`IMPACT_SPARKS.cpu` 的冻结行按普通和低画质分别定义存量上限 140/70、每步远景 12/4、装饰 56/20、尾迹 48/24，以及近景反馈数量和优先级。GPU 每次命中的实例数继续由 perImpact 独立定义。验证见 [发射预算测试](../../../tests/integration/emission-budget.test.mjs)。

冻结、引用、缺省与场景对照见 [表现定义测试](../../../tests/integration/presentation-data.test.mjs)。

`townRoutes` 提供出发、返回时段及只读瓦片路标。路线、停靠点数组和每个坐标对均冻结。NPC 当前目标和进度不写回定义。

`MotionTime` 为只读的动作 ID 与秒数。AnimState 可选携带 customClip。数值计时由 characters 的居民列拥有，data 不保存实例。资源缺失且格号超出原图集时，绘制读取 `ACTOR_ATLAS.fallbackCell`。

## 投射物描述

Projectile 可带只读 element，取值 fire 或 ice，缺省按 fire 处理。该标识不持有设备、监听器或活动效果，也不改变 v6 存档结构。

## 不可变技能与表现

`ACTIVE_SKILL_BY_ID[id]` 的 `level`、`learned`、`families` 分别限定最低等级、必需的习得标志和允许的武器家族。省略的限制不参与判断。例子见 `crescent` 的 2 级与剑、长枪，以及 `fire` 的 `hasFireball`。家族匹配复用 `fitsSkillWeapon`，完整查询由 [progression](progression.md#技能查询与变更计划) 提供。

从 data 入口读取 ACTIVE_SKILL_BY_ID、ACTIVE_SKILLS 和 SPELL_EFFECTS。表、条目、默认槽位和效果各阶段均冻结。技能的 presentation 标识映射到蓄力、飞行和命中参数。例如 SPELL_EFFECTS.ice 使用冰弹贴图、冷色拖尾、霜花和独立波形。切换已有元素只需替换引用，命中结算和订阅共用。数据域不持有动作、设备、音源或贴图实例。

只读 `CONTROL_ICONS` 提供普攻、药水、行囊、交互、暂停的格号。主动技能按 `ACTIVE_SKILL_BY_ID[id].icon` 查询，格号按行排列，范围 0 到 23。不同主动技能和固定操作各有独立图案。装备与普攻可共用剑图标。格号只用于显示，存档仍保存技能 ID。

townWeather(hours) 纯查询，14–16 时下雨，7–21 时开市。任务商店夜间仍接单。

sketches、secrets 是冻结的交互点定义。moonlit(day,hour) 与 onLake(x,y) 是时段和几何查询，不写入地图。

技能规则直接给出火球前摇与 `FIREBALL_LIFETIME`，单位为秒。修改表现时长不改变结算。目录、索引、方向向量及其嵌套记录在导出前冻结，局内进度由调用方独立持有。拒绝以写共享配置的方式调节某一局的奖励。

`VALLEY` 仅定义第二页稳定区域 ID `faded-valley`，尺寸沿用 PAGE_TILES=96，入口、返回门、目的地、断桥与南侧石道端点用局部格坐标。矩形和点记录逐层冻结；地形、碰撞、地图坐标换算归 world，当前不写入用户存档或开启传送门。

旅者长枪的精英掉落使用冻结的 `SPEAR_ROLLS`。每档有唯一标识，`weaponFinds(raw, current)` 规范化收集记录，`resolveWeaponStats(id, levels, roll?)` 在强化基础上只应用一个匹配的词条。传入其他武器时忽略长枪词条。

武器定义可附只读 `BrushStroke`。line 携带刺击延伸距离，circle 用于收尾环斩。名称、说明与颜色供技能、装备、命中反馈共用。强化和词条沿用基础武器定义，不向存档写入派生效果。

MonsterKind 新增 forest_wolf，monsterBase 提供灰狼属性，WOLF_POUNCE 是扑击动画、预警与落地判定共用的冻结时间和尺寸表。

`Monster.wildReaction` 可取 `elite_attack`，对应 `reactionAge` 为从精英重击结算起经过的模拟秒。两字段均可缺省，旧回放可继续播放。`ELITE_STRIKE.animation` 控制收招长度，范围、时点和伤害不读取表现字段。

残线骑士架剑期间的 `front_guard` 与 `rear_hit` 分别记录已结算的正面挡击与侧背受创。它们沿用 `wildReaction` 和 `reactionAge`，与骑士出剑后的 `thrustResult` 分开。均不写入长期存档。

MonsterSpawn 与 Monster 的 wolfKing 标志表示银鬃狼王变体，沿用森林灰狼图集。secondPounce 只属于本场战斗。狼牙词条由 fang 标识，不新建武器类别。

### 野外首领

可选 fieldBoss 表明野外首领身份。FIELD_BOSSES 提供基础属性和时序，fieldStrike(id, lockDistance) 返回冻结的内外半径与提示，供行为与预警共用。fieldZones(id, actor) 按首领坐标与蓄力锁点返回世界坐标危险区快照。镜潮取锁点及关于首领中心的倒影，重合时去重，多个区域命中同一玩家只结算一次。

圆形区域使用 fieldStrike 和 fieldZones。直线突刺由 knightThrust(actor) 生成有向直道，长度 108，半宽 10。wildContact(lane, player) 按玩家中心判断，包含两端和两侧边界。

普通怪通过 WildKind 和 WILD 查询时序。wildZone(kind, actor) 从锁定坐标生成圆、直道或扇形，wildContact(zone, player) 判定含边界的接触。

wildZone 对直咬返回固定直道，对破土返回锁定圆，对前砸返回半圆。光弹的 aim 只用于发射方向与预警，wildContact 对它恒为 false。

PendingAtlas 标记可做战斗模拟、尚不可放入地图的种类。MonsterSpawn.kind 排除这些种类，资源加载器也禁止声明对应图集。交接时先移除对应标记，同一批补齐必需的 sprites 键、真实资源与出生点。现有地图种类仍全部强制提供资源。角色行为拥有朝向和锁点，预警只读 wildZone，无新增事件或订阅。

ProjectileKind 新增 shard 表示石侍的独立石片。只有 enemy 可登记此类弹道，位置、速度、寿命与已有弹道共用数值字段。石片不写入长期存档。PendingAtlas 在 5a786b2 到图后清空，所有已注册野怪均要求实际图集。

wildZone 的 wings 返回两翼圆心和半径，crossbar 返回沿锁定方向的近边、远边和横向半长，ring 返回起手锁点与内外半径。绘制方只读这些字段，命中方用 wildContact(zone, player)；环的内外边缘均命中，中心安全。PendingAtlas 重新列入 ink_moth、brush_imp、hourglass，图集交接前不允许地图出生。

### 再铸品质

铁剑与疾风双刃编号实例持有只读 `traits`。攻击为 0/1/2，攻速倍率增量以百分之一为单位记 0/4/8，暴击率增量以百分点记 0/3/6。0 表示无此属性，三项全零为普通。传奇只接受完整的 (2,10,6)，其他组合不得带攻速 10。越界、非整数或缺字段时舍弃整组词条，保留合法物品与强化。旧档无 traits 仍无词条，品质不读取存档自报标签。旧满值 (2,8,6) 保持史诗。

`forgeTraits(sample)` 从 [0,1) 的独立制造随机数选取一组不可变词条。按均匀连续抽样，2400 个等宽区间各有 240、1200、720、216、24 个映射到普通、精良、稀有、史诗、传奇。各档内 1、6、12、8、1 种组合等概率。理论传奇概率 1%，期望 100 次，不含保底。离散伪随机流不保证玩家按期获得。概率与上限为候选，已有长枪掉率不变。

武器表的 `arcDot` 由同一武器族三段 `weaponStage` 生成。实际命中仍采用段定义，窄刺使用 `thrustWidth`。新增倍率须同步验证百分之一精度与离线装备边界，见[数值报告](../pixel-balance-engine.md)。

### 衣裤与传奇

`equipment/kit.ts` 提供只读 Kit、四种款式和费用、readKit、kitBonus、kitSwap 与 polish。复用五档 forgeTraits，输入样本由调用方注入，计算不修改实例。衣裤沿用旧甲戒存档键。攻速和暴击原始档位分别映射火球与回蓝。

### 河谷狩猎

VALLEY_HUNTS 公开只读局部格坐标与种类。wildZone 的 aim.origins 各自提供发射位置和 angle 弧度，平行和散射共用。

### 横屏战斗界面

combatSlots(raw) 保留前三位有效且不重复的普通技能，空缺优先填对应默认技能，再填未占用默认项。

### 猎装家族与接入

```text
equipment/weapons.ts · catalog 追加稳定 ID 与 family
   ├─ WeaponId / WEAPONS / WEAPON_BY_ID → 商店基础款、存档、武器资格
   ├─ fist / staff / bow → HuntWeapon、HUNT_WEAPONS、传奇与荣誉
   ├─ weaponFamily(id) → 画偶姿态、手部图集
   └─ pickHuntWeapon(roll) → 普通精英的家族抽取与族内选款
```

例如新增弓，在 `catalog` 末尾追加完整一行，使用 `id:'reed_shortbow', family:'bow', arcDot:arcDots(bow)`，配齐价格、图标、三段倍率、攻速、笔触等字段。可加 `honor:['自定义称号','#ffe98b']`，省略继承落星。勿重排旧行。通过公开入口调用 `weaponFamily(id)` 与 `huntEffect(id)`，未知 ID 返回 undefined。弓在画偶处记作弓，传奇弓第三击分羽。攻速缩短攻击动作，基础移速不变，原弓箭击退已为零。

- 取得学徒短剑后，`quoteAction(state,{kind:'buy',id})` 预览基础款。确认沿用交易入口，成功扣金并装备，放弃报价无写入。持有同 ID（包括先获得猎装）拒绝重复购买。基础款不带实例编号，不占猎装栏。
- 非地牢符合条件的普通精英保留 20% 门槛。成功后只取一次 [0,1) 随机数，拳、棍、弓各占三分之一，再在族内均分。两把弓时各占该次成功抽取的六分之一。首领继续原定向 ID，月影水妖固定林猎弓。实例仍走 `collectHunt`，旧编号、强化、锁定和五档词条沿用原协议。
- 普通六格，首领额外一格。栏满不替换、不掷品质词条，不退回已消耗的掉落门槛和选款随机数。分解须确认，取消保留原物。

### 猎装随机表

`rollHuntWeapon(source, draw)` 接受 [0,1) 样本。按普通、精良、稀有、史诗、传奇依次分配 0–4 条，首领权重 0/20/45/30/5，精英成功掉落后 20/40/30/9/1。等概率无放回选类型，再均匀抽整数。攻击 1–3，攻速倍率加 0.03–0.12，暴击加 2–8 个百分点，普攻第三段增伤 10–30%。以上为首轮候选值。百格票面枚举只验证分段，不能证明自然游玩时长或最优配装。

`INTERIORS` defines stable interior region IDs and their original exterior door/name. `isInteriorId` validates saved and scene IDs; `interiorAtDoor` provides original door lookup. No per-visit state or collision lives here.

第三个稳定室内ID `morningstar-smithy` 绑定外部 `smithy_door`，不替换已有 `anvil`。所有ID通过单一表读取并校验。

`star-tower` 是第四个室内 ID，绑定原 `tower_door`，原外部露娜不迁移。

## 药园居民

characters/garden 通过 data 入口导出 Gardener、GardenFact、GardenHistory 和 GardenSave。只读结构包括角色标识、六条以内的近期事实及来源、信任、最近结果、待约起点、游戏秒与草株计时。无运行时状态、副作用或外部依赖。

### [战斗表现](../combat-presentation.md)

`MONSTER_STRIKE` 给出通用攻击时长、结算时的剩余秒数和受创时长。`wildRecovery('ruin_acolyte')` 返回冻结的收招定义，条件为实际发射，片段为 `cluster_return`。未匹配的家族返回 undefined。强制位移、伤害和冷却由原战斗规则计算，新增收招只需选择真实存在的条件和对应美术片段。

`strikeFeedback` 提供表现停留秒数、镜头位移与时长，`contactSurface` 区分受击材质和重量。两者不参与判定。`BattleSound` 只描述出招或接触。

`hammerStep(attackT)` 量化哥布林王绘制时钟，供像素图集与程序帧缓存复用同一组下挥姿势编号。

STUDIO 维护前置页与首领标识，ENDINGS 和 endingAvailable 维护结局条件。creatureId 优先识别首领与已知精英。eliteZone 是判定、预警和仿真避险的只读范围查询。

属性查询由公共入口导出。attackPower 与 spellPower 合计等级、技能和穿戴加成。strikePower、crescentRadius、starlightCharges 同时供面板和结算读取。incomingDamage 对正伤害保底 1。brushTiming 仅计算本次施放的屏障和普通定身时长。

### 成长计算

`readPractice(raw, level)` 限定起算等级、计数与最多六个有效的三元组，返回深冻结快照。`practiceGrowth(history, level)` 输出习惯占比与最终攻、法、防加成。每一场先分别除以该场有效贡献总和，再求平均。保留整数分子和共同分母以免半点边界漂移。无样本均分。预算为 min(6, 等级减起算等级)，攻、法每份 1 点，防御每份 0.5 点，最后四舍五入。各项上界依次为 6、6、3，不能同时达到。旧攻击和法术等级曲线仍适用于所有玩家。

`attackPower`、`spellPower`、`strikePower` 末参可选成长快照。未传时保持旧值，战技使用武技收益，星辉使用法术收益，盾反使用防守收益。

`clothingLook(kit)` 仅从已穿衣裤派生 `{coat?,trousers?}`，保留旧档 `armor/ring` 键。`footworkSpeed(rank)` 为步法的速度加成，护甲生命、裤子移速与幸运见 `clothingBenefits`。

## 童年画笔与技能

通过 fitsSkillWeapon(id, family) 检查武器条件。BRUSH_SKILLS 按画法展示顺序排列，brushAvailable(level, tone) 查询等级条件，不改变角色。

### 主世界物件标识

`worldPropKey` 以 `WORLD_PROPS` 中物件类型和初始地图坐标生成持久键。移动后的落点和每次场景分配的编号均不参与键生成。调整原始布置时需要保留键或提供旧键迁移。

## 工厂预览调用

garments 通过旧 KitStyle 查询独立衣裤 ID、槽位、配色和名称。工厂按 ID 归并，存档继续使用旧键。候选不得改写注册表。 [调用样例与反例](../../../tools/workbench/submissions.md)

`townDisposition(id)` 从居民身份读取冻结的警戒职责、视野与谨慎参数。未指定的居民采用普通居民参数。角色贴图替换不影响判断。

居民反应时间与停留时间使用模拟秒。巡逻、行商、酒客、普通居民复用同一套判断，参数通过 townDisposition 提供，独立仿真允许按实体配置。

## [技能与衣裤共鸣](../../decisions/017.md)

公开 patterns、patternIds、weaves、isPattern、isWeave 和 patternMap。Pattern 是技能 ID，Weave 由技能 ID 与 coat 或 trousers 后缀组成。每行对应两件固定特性的独立款式。garments 给出部位与套装色系，调用方不能根据字符串尾字推断部位。技能和衣裤复用旧表的等级、槽位和词条协议。

## [生活模拟与智能 AI 工厂](../character-ai.md)

`lifeConfig` 是游戏静态配置。`readLifeConfig` 校验人格、行为、稳定 ID 和引用，`readLifeSave` 校验个体状态。编辑端和游戏使用相同的字段约束。

`residentLines` 持有只读文案库与角色权重。`validLineCue(kind, cue)` 供工厂和数据校验共用，限制环境、记忆等事件的可用范围。`readLineCatalog` 校验版本、台词、事件、引用与专属归属。工作台用实际居民 ID 集合复核绑定。
