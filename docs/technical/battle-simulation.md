# 战斗仿真与回放

从项目根目录运行。示例用 Node 24、项目已有的 Vite 和本机 Chrome。原有 `pnpm simulate` 运行独立对战。新增 `pnpm arena:trial` 接受导出的 JSON 文件，所有写入限于内存槽、独立浏览器上下文和指定输出目录。请把报告和回放留在本地，文件中含角色状态。

## 竞技场与任务回归

```mermaid
flowchart LR
  S[本机导出档] --> V[saves 校验迁移]
  V --> A[任务模式 原区域及角色]
  V --> B[对战模式 提取参战配置]
  I[条件与按键时间表] --> A
  I --> C[本机 Chrome 游戏]
  V --> C
  A --> D[按固定步比较参与者与字段]
  C --> D
  B --> E[地图 × 种子 × 固定编队]
  E --> F[结果 诊断 逐场回放]
```

### 跨地图对抗

```sh
pnpm arena:trial sweep - /path/to/slot.json .verify/arena/wolf
pnpm arena:trial sweep team.json /path/to/slot.json .verify/arena/team
```

第一条使用当前 12 张场地、种子 99173、30 秒时限，存档主角对狼王。第二条读取下例。省略地图列表会遍历全部场地。各地图独立开局，按本地图的合法落点部署。运动、队伍策略和胜负仍走原竞技场。每场生成可用原播放器打开的 `地图-种子.replay.json`。汇总文件 `sweep.json` 带规则与档案摘要、编队、种子、伤害、死亡、拒绝、停滞记录和胜负。

```json
{"maps":["world","valley","valley-broken","dungeon","studio-gallery"],"seeds":[7,51,99173],"seconds":20,
 "team":"blue","units":[{"type":"hero","team":"blue","fromSave":true,"ai":"human"},
 {"type":"goblin_king","team":"red"},{"type":"goblin","team":"red","count":2}]}
```

仅 `fromSave:true` 主角导入实际等级、生命、法力、朝向、实战成长、武器实例、衣裤、技能、画笔、遗物及冷却。未装备武器时需先在游戏内装备。禁止叠加额外等级或装备配置。旧档锁定槽保留，使用时仍由正式规则拒绝。竞技场使用本场出生点，地图怪物和剧情按任务模式恢复。跨图结果是场地对照，不能推断自然遭遇概率。

对战输入沿用 `[tick,x,y,action?,hold?]`。例如 `[1,0,0,"parry",true]` 持盾到 `[40,0,0]`。支持普攻、已装备技能、画笔、跳跃、空中攻击、踢与投掷。任务模式使用下方真实按键，含长按和上下文交互。

### 按操作执行任务

```sh
pnpm arena:trial mission route.json /path/to/slot.json .verify/arena/route
# 独立终端先运行 pnpm dev，或换成当前本机生产预览地址
pnpm arena:trial compare route.json /path/to/slot.json .verify/arena/check http://127.0.0.1:5183/
pnpm arena:trial diff .verify/arena/check/game.json .verify/arena/check/simulation.json
```

以下示例适用于从北桥东侧约 (882,787) 向西行进、尚未击败守卫的河谷档。

```json
{"ticks":540,"require":[["area","=","faded-valley"]],
 "inputs":[{"tick":1,"axis":[-1,0]},{"tick":2,"when":[["hero.x","<=",655]],"down":["j"]},
           {"tick":69,"axis":[0,0]},{"tick":291,"up":["j"]}],
 "goal":[["pages","has","valley_guard_defeated"]]}
```

- 60 Hz，初态为第 0 步。每步可同时改变摇杆、按下及松开多键。轴与按住状态持续到改变。输入只走正式 Input 与会话逻辑，技能槽 K/L/U，画笔 F，普攻 J，跳 R，交互 E，药水 H，行囊 B，方向键、数字、确认和返回用于菜单。交互由当前模式决定。非法时间、伪指令、重复按住和未按先松直接报错。
- `require`、`when` 和 `goal` 各自全部满足时才通过。前置在第 0 步检查。操作之前的 `when` 不满足会保持当前输入并顺延后续步骤，仍受总时限约束。字段支持 mode、area、room、dialogue、day、hours、side、quest、flags、items、hero 的标量与 pages 标记，比较用 =、>=、<=，标记用 has。未指定目标则完整执行。目标初态已满足单列 already-satisfied。
- `report.json` 记录执行到哪一步、实际发出的输入、未满足条件和首差。超时、卡住、死亡、前置失败和对照差异返回非零。连续 120 步推动且原地无进展为卡住线索，等待或输出伤害时不据此改判胜负。独立对战另列无接触、命令被拒和时限耗尽。诊断是观测结果，无法证明所有寻路循环。
- 对照路径在 Chrome 游戏实例和 Node 无渲染会话分别读档，按同一固定步执行，比较主角、怪物编号、弹道序号、场景、任务、背包、标记、冷却等快照。Chrome 使用正式世界种子 99173。首差含 tick、actor、field、game 与 simulation。对照覆盖记录字段，未检查渲染帧和真人触屏延迟。独立对战回放重跑只验证确定性。反应速度沿用现有模拟档位。

## P2 · 队伍风格与跨地图对抗

运行 `pnpm simulate stone` 后打开[主角对石像守护者](http://127.0.0.1:5192/tools/replay/?example=stone)。这组短对战固定开阔地、铁剑与双方站位，可逐帧看蓄力、重砸与收势。

运行 `pnpm simulate formation` 后打开[四人编队回放](http://127.0.0.1:5192/tools/replay/?example=formation)。默认开阔地演示时限 60 秒。主角护卫，妮可绕侧，米拉持弓，薇拉沿用仿真治疗策略。红队使用相同角色与装备，主角主动追击。切换跟随对象可查看最近的动作与战术。战斗跟随每半秒取最近一秒的命中或盾反，保留交手双方及目标周围 92 像素的单位，失去有效交锋后恢复全队构图。全局、自由和单人镜头独立。

拟人档位控制反应，tactic 决定选敌，style 改变走位和出手机会。示例为 `{"type":"npc:nico","team":"blue","ai":"human","tactic":"focus","style":"flanker","weapon":"boxing_gloves"}`。旧配置省略 style 沿用原行为。只允许主角和居民使用 novice、human、expert 时指定以下风格。

| style | 行为 | 限制 |
|---|---|---|
| pressure | 偏向残血敌人，安全时主动追入攻击距离 | 不提高移速或伤害 |
| flanker | 以可见队友与敌人的连线为参照，挑可达的侧面接近 | 仅在普攻距离外尝试，绕行点和沿途有危险就放弃 |
| cautious | 低于 55% 生命时尝试回到安全治疗者身边，近身时拉开距离 | 不穿墙，不保证治疗成功 |
| adaptive | 对每位可见对手分别记录攻击和盾牌的起手。四秒内同类起手至少两次，近身时尝试拉开或诱盾 | 只读延迟观察，连续同一动作只计一次，超过三秒未见就遗忘，每局清空 |

除 pressure 外，风格角色危急时可向更远离敌人的可见治疗者靠拢。已有连段、反击窗口、迫切护卫和即时危险限制战术走位。tactic 事件记下尝试和切换，不代表成功救援、命中或完成包围。此处为离线阵容控制，未改变冒险居民行为和招募。

### 配对复测

运行 `pnpm simulate drills --seed 41 --runs 3`。开阔地、窄桥、石柱和走廊分别测试四人对四人及四人对狼王、哥布林王、裂爪灰狼。每个种子左右换边、两队登记顺序互换，每个条件运行基线和试验各一场，时限统一 45 秒。两边保留相同配置，只有蓝方前三人的 style 改变。演示的 60 秒结局不参与排名。

输出在 `.verify/simulation/drills/drills.json`。summary 按地图与对手列胜负、平局、超时、总承伤和治疗。records 保留每对的种子、方向、顺序、存活人数和最长无伤害间隔。quiet5s 统计至少五秒双方都没命中的场次，不能直接判成卡死。delayTicks / decisions 是已记录决策的平均观察年龄。cost 记录两队拟人控制调用次数与墙钟毫秒，含采样和等待，不含渲染，不写入回放。它受机器负载影响，不能推算真机帧率。每组保留一对录像，优先选择基线获胜但新策略未胜的案例，在播放器导入对应三位编号文件。交换方向的对局共享种子，不能当成独立随机样本。

## 编队和配装实测

运行 `pnpm simulate squad`，启动 `pnpm exec vite --host 127.0.0.1 --port 5192` 后打开[三人协作回放](http://127.0.0.1:5192/tools/replay/?example=squad)。主角护卫，妮可用弓集火，薇拉治疗，对阵哥布林王、银鬃狼王与裂爪灰狼。

`novice`、`human`、`expert` 可显式设定 `tactic`。用 `duelist` 把握反击和连段，`focus` 跟队友集火，`cover` 优先攻击威胁队友的敌人。护卫不会制造实体屏障。治疗沿用独立的 `healer` 策略。回放的 tactic 事件可核对观察到的目标、时机和决定。旧脚本可继续使用 jump_slash。独立跳跃与空中攻击分别发 jump 和 jump_attack，弓手策略不主动跳攻。

### 有限配装搜索

```sh
pnpm simulate search --runs 2 --seed 1
pnpm simulate search --config pool.json --runs 2 --out .verify/simulation/custom
```

以下是可替换的 pool.json。单场直接在角色的 gear 里填写一项 outfits 对象。

```json
{
  "base":{"ai":"human","tactic":"duelist","level":5},
  "weapons":[{"weapon":"iron_sword","affix":"1-0-6"},{"weapon":"hunting_bow","hunt":{"attack":2,"haste":3,"critical":0,"finisher":0}}],
  "outfits":[{},{"cloak":true,"boots":true,"amulet":true,"relics":["blade","brush","staff","ring"]}],
  "skills":[["fire","gust","dodge"]],
  "opponents":["wolf_king"],
  "maps":["open"]
}
```

`gear.kit` 使用游戏的衣裤实例快照（items、marks、armor、ring），读入后必须与原数据完全一致。沿用套装加成、遗物页面与计时规则。王冠与披风遗物的非战斗效果不计分。配置不代表特定冒险档一定能获得这些物品。

默认用同一随机种子生成固定词条，交叉组合七件武器、四组衣裤、三套技能。自定义池最多 4096 个组合。每个地图与对手分别排名，按胜场多、败场少、总承伤低、胜局总耗时短、原序号小依次比较。每个种子都交换出生边和出场顺序。排名冻结后用下一枚种子对照首个配置与第一名，另存 ranking.json 和每组一对回放，优先保存排名失效的反例。结论只覆盖给定池、策略、场地与种子。

## 快速体验

```sh
pnpm simulate party
pnpm simulate melee
pnpm simulate knight
pnpm replay
```

[三队遭遇](http://127.0.0.1:5192/tools/replay/)展示主角、薇拉、妮可与两股敌人交战。[六位首领混战](http://127.0.0.1:5192/tools/replay/?example=bosses)使用单独的样本目录。[拳套对残线骑士](http://127.0.0.1:5192/tools/replay/?example=knight) 使用单独的试战样本，仿真与游戏共用架剑和直刺判定。也可以在播放器打开本地 `*.replay.json`，文件留在浏览器本地。

- 顶栏显示各阵营存活人数与合计生命，颜色与阵营血条一致。小屏单人队省略人数。
- 扬声器只控制本页的[战斗音效](combat-presentation.md)。播放时触发，暂停、逐帧、拖动和回看历史帧不补播。不会改写游戏设置。
- 拖动时间轴、按前后帧或键盘方向键检查判定，空格播放和暂停。速度范围为 0.25–8 倍。
- 默认镜头框住存活者，可以切全局或跟随任意单位。拖动画布自由平移，滚轮缩放，双击恢复战斗跟随。回放按记录的帧定位，浏览器负载只影响显示采样。
- 真实地图使用 16 像素网格阻挡示意。回放用血条颜色区分阵营，保留自然投影与蓄力动作，隐藏脚底标记和攻击区域。仿真中的 AI 仍按原技能预警规则决策。

## 世界物理对照

```sh
pnpm simulate physics
pnpm simulate verify --out .verify/simulation/physics
node tests/e2e/physics-replay.mjs
pnpm replay
```

在[播放器打开三路样例](http://127.0.0.1:5192/tools/replay/?example=physics)，也可导入 `.verify/simulation/physics/000.replay.json`。上、中、下三路依次施放飞石、踢石、投掷。对照者都是相同距离的静止哥布林。检查 `physical` 事件的接触位置、法线、相对速度和部位，`hit` 对应最终扣血。`bodyEvents` 的 `frame` 用于回放定位，`tick` 是物体事件实际发生的模拟时刻，暂停顿帧不推进物理步。每帧 `props` 是当前物体快照，旧回放无该字段仍可播放。

```json
{
  "map": "open", "seed": 42, "seconds": 3,
  "props": [{"kind": "stone", "x": 100, "y": 150}],
  "units": [
    {"type":"hero","team":"A","at":[100,150],"skillSlots":["stone","parry","dodge"],"input":[[1,0,0,"kick"]]},
    {"type":"goblin","team":"B","ai":"dummy","at":[160,150]}
  ]
}
```

`props` 支持 `stone / crate / jar / coil`，最多 32 件，脚点必须可放置。`world` 省略时使用正式地图，显式传空数组可做无物件对照。输入最后一项改成 `throw` 或 `stone` 即可比较同一目标。也可填 `attack` 或已装槽的主动技能 ID。例如使用 `gust` 和 `dodge` 比较撞碎木箱与无伤闪避。去掉 `input` 并给人形单位配置 `"ai":"human"`，决策会从延迟观察中比较手边可用石头的两条轨迹，预测会落空时保留原战术。

`node scripts/simulation/physics-benchmark.mjs` 单独测试世界层，包含普通密度和窄间距场景。每种配置预热一轮，再测四轮。逐一核对目标、命中步、次数和伤害，打印物理步耗时、实际候选对数及组件列字节数。它没有运行完整角色 AI、渲染、真机或网络。`pnpm build && node tests/e2e/stone-impact.mjs` 则在两档手机横屏 Chrome 验证正式触控、技能槽、命中、读档、原生史莱姆、燃烧与放电。

### 生产规则的跨端对照

```sh
node --test tests/integration/{stone-impact,physics-scene,moving-cover,action-rules}.test.mjs
```

- `moving-cover` 在 `world` 东农田用相同位置、时间步和踢击输入，比对正式会话与竞技场连续 60 步的全部场景物体和事件。主世界取正式地表，其余无地表的测试场按干土计算。另用 512 个掩体在四种推进频率下核对每次停止的时刻和坐标。弓手在 (3064, 2646)，目标在 (3144, 2646)，第 1、72 步普攻。第一箭擦开未破的木箱，第二箭沿原路线命中。比对 120 步物体快照，移除物件后两次都应命中。
- `action-rules` 用同一传奇弓在第 1、20、38 步发起普攻，分别放置一个和两个相同生命与防护的目标。比对每次命中时刻、实际扣血、存活状态与成长。死亡掉落和读档在正式会话单独检验，仿真不写入库存。
- `stone-impact.mjs` 的双宽触控脚本还检查实际踢石后木箱耐久、停止位置以及重开后的独立燃烧。通过 `PHYSICS_EVIDENCE_DIR` 可指定截图和回执输出目录。

## 拟人操作对照

运行 `pnpm simulate reaction --runs 30 --replay 0` 后在播放器查看[新手](http://127.0.0.1:5192/tools/replay/?example=novice)、[普通](http://127.0.0.1:5192/tools/replay/?example=human)、[熟练](http://127.0.0.1:5192/tools/replay/?example=expert)。三档使用同一主角、装备、出生位置和狼王，结果在 `.verify/simulation/reaction`。对照其他地图时在 hero 或 npc 单位上指定 ai。`party` 让主角和妮可使用拟人策略，薇拉负责治疗。`weapons` 保留纯武器基线。旧回放仍可播放，跨版本复算会报告差异。

| ai | 观察间隔 | 快照延迟 | 含风险时漏看一次的概率 | 瞄准偏差上限 |
| --- | --- | --- | --- | --- |
| novice | 12 帧 | 24–36 帧 | 28% | ±12° |
| human | 7 帧 | 14–21 帧 | 10% | ±6° |
| expert | 4 帧 | 9–13 帧 | 2.5% | ±2° |

以上为可复现实验参数，未用真人操作数据校准。每秒 60 帧。只采集 194 世界像素内无遮挡的敌人、可见预警与飞行弹道，按单位分开抽样。以过往观察中的血量、距离及当前目标偏好评估目标，视野丢失后短暂记住最后位置。无人可见时先搜索场地中心，抵达或超时后轮流查探可走的边角，不查询墙后敌人的位置。决策比较等待、普攻和八向移动的效用，考虑安全边缘、墙体、弓箭距离和受伤程度。普通及熟练档会评估挥击前冲的落点。该策略会完成已开始的普攻，确认命中后才考虑缓存下一击。拟人策略拥有独立的选敌过程，绕过全局 selectTarget，不能与固定 input 或预设开场 rewrite 同时使用。

回放下方显示当前跟随者或首位单位最近一次决策变化。decision 事件含 action、observed、delay 和 risk。毫秒数表示该次决策采用的观察快照年龄，预警首次出现到实际走位还可能包含采样间隔、漏看和出招占用。AI 目前使用静态场地碰撞与技能形状规则，尚未根据真人数据拟合学习或疲劳。

## 人形参战者的技能

人形回放帧增加可选的 `heading`，单位是弧度。采样时优先采用本次命中角度，再取角色朝向。旧录像仍可从 `dir` 选择原有视图。见[八向显示与连续瞄准](../decisions/012.md)。

`hero` 和 `npc:居民ID` 使用同一战斗执行器。拟人策略只发出操作意图，战斗执行器校验解锁、槽位、MP、冷却、前后摇和连段窗口。受击、击退、格挡和无敌由实际命中结算决定。首领和野怪继续使用原生招式。

| 配置 | 行为 |
| --- | --- |
| `skillSlots` | 填三个不同的已解锁技能 ID。填 `[]` 作为纯武器对照。拟人策略省略此项时按 `"auto"` 配置，传统基线省略时为空栏 |
| `skillRanks` | 按已装备技能 ID 指定等级，如 `{"parry":1}`。越级、重复、未知技能直接报错。实验假定已学火球，不消耗真实档的资源 |
| `brush` | 独立画笔开关。启用后可按距离和屏障状态主动改写，占用真实 MP 和冷却。保留旧配置 `rewrite` 的开场施放入口 |
| 三档拟人策略 | 有效目标来自延迟观察。按距离、危险、当前段位及资源决定施法。近身威胁可短按盾反，提前举盾可转为格挡，闪避要检查路径。决策不保证成功 |

一级自动配置盾反、闪避、跳斩。二级起剑和枪配盾反、闪避、月斩，拳套配盾反、闪避、疾风，弓配火球、疾风、闪避，法杖配火球、星辉、闪避。可通过 `pnpm simulate list` 查技能表。

下面的配置保存为 `duel.json`，运行 `pnpm simulate duel.json --out .verify/simulation/custom`。用播放器打开该目录的 `000.replay.json` 即可逐帧查看。把主角换成 `npc:vera` 可直接比较同装备的表现。

```json
{
  "seed": 1, "seconds": 8,
  "units": [
    {"type":"hero","team":"A","ai":"human","at":[240,160],"skillSlots":["parry","dodge","crescent"]},
    {"type":"wolf_king","team":"B","at":[277,160]}
  ]
}
```

技能表包括 `jump_slash`、`fire`、`starlight`、`gust`、`crescent`、`parry`、`dodge`。独立的 `rewrite` 不占槽。实验允许手选合法等级与装备，不验证这份组合能否由某一份冒险存档获得。

## 组织实验

```sh
pnpm simulate list
pnpm simulate duel --seed 17 --out .verify/duel
pnpm simulate league --runs 10 --out .verify/league
pnpm simulate weapons --runs 10 --out .verify/weapons
pnpm simulate encounter.json --seed 100 --runs 50 --replay 3 --out .verify/experiment
pnpm simulate verify --out .verify/experiment
node scripts/simulation/benchmark.mjs
```

`list` 输出角色、策略、武器实例选项、场地和预设。单局默认录制，批量默认仅存结果。每组使用同一个起始种子，随后逐局加一，按无符号 32 位回绕。`--replay 3` 录制每组第 4 局，负一关闭。录制后自动再跑一次无录制模式并断言结果相等。每次实验使用单独输出目录，同名结果会被覆盖。默认目录为 `.verify/simulation`，melee 单独放在其下的 bosses 目录。

- `duel` 为拳套主角对银鬃狼王。`league` 为六位首领双循环，30 种有序配对，每种跑指定局数。
- `weapons` 用五级主角的七把武器分别挑战狼王，换边复测。长枪采用狼牙，其他为基础武器，未匹配稀有度、投入或取得阶段。胜率和时间只适用于这些策略、初始距离和种子。
- 基准脚本在 large 场地生成 100、500、1000 个史莱姆与哥布林。每档计时含布阵及一秒仿真，关闭回放，再跑一次比对终态。该值不能推断游戏渲染帧率或长时间吞吐。

配置文件可为一个对象或对象数组。以下是三人队对两种首领的实验样例，两位首领各自为敌。

```json
{
  "map": "open", "seconds": 45, "seed": 100,
  "units": [
    {"team":"旅人","type":"hero","level":5,"weapon":"traveler_spear","roll":"fang","refine":1,"at":[108,160]},
    {"team":"旅人","type":"npc:vera","ai":"healer","at":[84,205]},
    {"team":"旅人","type":"npc:nico","ai":"ranged","weapon":"hunting_bow","at":[84,115]},
    {"team":"狼群","type":"wolf_king","at":[360,95]},
    {"team":"狼群","type":"forest_wolf","count":2,"at":[320,84]},
    {"team":"遗迹","type":"stone_guardian","at":[355,245]}
  ]
}
```

| 字段 | 约定 |
| --- | --- |
| map | open 空地、large 大场、bridge 桥头、pillars 绕柱、corridor 狭道。world、dungeon、valley、valley-broken 复用游戏城镇世界、地牢、修桥及断桥河谷的碰撞查询。studio-gallery、studio-deep、studio-finale 复用画室三间战斗房的碰撞和移动 |
| units | 任意组合，按展开顺序分配从 0 开始的 ID。队名相同免友伤，至少两队。设置顶层 `"ffa":true` 将每个初始单位独立成队，召唤物仍属召唤者一方 |
| at / count | 世界像素脚底坐标。显式首个位置必须合法，复制单位依序在附近找空位。省略坐标时围绕场地中心或实际出生区放置。总初始单位最多 1000，狭小场地可能提前放满 |
| seconds | 1–600 整秒，默认 60。仅剩一队胜利，全部阵亡为平局，到时尚有多队记超时。录制限制为初始人数乘帧数不超过两百万 |
| type | hero、npc:居民ID、22 个普通家族、4 个精英预设及 9 个可仿真首领（含画室三战）。素材候选不会进入名单 |
| ai | 主角默认 aggressive，怪物默认 native，居民默认 flee。可选 dummy 静止、weakest 偏向低血、flee 撤退。人形还可用 ranged、evade、healer。所有居民战斗、治疗属性均为实验设定，未连接城镇人格或日程 |
| 人形配装 | level 默认 5。可传 slash、power、ward、weapon、refine、roll、affix 或 hunt。合法锻造组合见 list 的 builds。狩猎实例示例为 `"hunt":{"attack":3,"haste":12,"critical":8,"finisher":30}`。显式 rewrite 为开局一次改写的等级，不扣除正式存档资源 |
| input | 人形固定摇杆轨迹，替代自动战斗。每项为起始帧、水平及垂直方向。例 `[[10,0,1],[37,0,0],[90,0,-1],[117,0,0]]`，每次输入保持至下一项。第 0 帧为初态 |

## 结果与扩展

### 画室与地牢动作审片

仿真画室只加载战斗空间，不授予剧情、存档或奖励。展廊真身收招后按本场归属登记一次 `echo`。纸影可被打破，随真身退场时记录 `dismiss`，不多算一次击杀。普通空地对战保留原行为。

工厂可用 `creatureDuels(sim, { kind: 'unfinished_self', duelCase: 'phase2_staff' })` 生成标准终厅对局。仿真以 60 Hz 记录，顿帧期间战斗时钟暂停。拖动到第 N 步只读快照，不会触发新的攻击或注册监听。哥布林王的三阶段样本使用开放场地，证明原生行动和伤害归属，不证明自然地牢路线。详见[配方和实战条件](../../.agents/skills/pixel-art-factory/references/creatures.md#boss-duels)。

### 回放的动作时钟

```text
固定步记录 → 当前步的锁定、受击、中断、死亡 → 存活者姿态与胜负
         └→ 未冻结的 clock → 片段经过秒数 → 只读退场画面
```

`exitTrack` 用独立读取游标定位首次死亡或纸影清场的那一帧。目标已失去生命且有合适的原片段时，才用 [animation 的退场采样](combat-presentation.md#action-lifetime)。播放器在两个相邻固定步之间仅平滑仍属同一动作的连续量，锁定、释放和中断不会提前。旧记录缺少动作事实时保持基础姿态。

最后一步即确定胜负、时间和操作按钮。结算提示固定在战场右上角，保留镜头中央的落点。剩余退场画面可继续播放，期间不推进对战、不重复音效、不改文件。点击重播立即回到开头。倒拖从记录定位，切换文件取消上一段的播放。

### 对战记录

`summary.json` 按场景列出阵容、总伤害、承伤、治疗、击杀、命中、移动距离、胜平负和平均时长。`000.results.json` 保存配置与逐局单位统计。伤害按实际扣血计，击杀不含过量伤害。召唤物与召唤者分开记账，同队汇总。

`000.replay.json` 记录规则源码摘要、配置、地图、名册、事件、终态和逐帧状态。每秒首帧及新加入单位用完整行，其余按字段索引写差分。直接跳转最多回读 59 帧。事件中的 tick 与帧下标一致。CLI 的 verify 默认核对第 0 组，可用 `--replay 1` 选择第 1 组。它用文件内的种子与配置重新执行并报告首个不同字段或帧。源码摘要覆盖 src 下所有 TypeScript 与仿真适配器，无关代码修改也可能令 sameSource 为 false。回放只用于观看与对照，不含恢复运行所需的完整内部状态。

调用方可通过公开的离线入口替换目标选择。参数为冻结的只读观察，返回合法敌方 ID。选取策略每 12 帧或当前目标死亡时调用。自定义函数应保持纯净，录制文件不会序列化函数，复算时需传回同一实现。

```js
import { createSimulator } from './scripts/simulation/engine.mjs';
const sim = createSimulator({
  selectTarget: (self, enemies) =>
    enemies.reduce((best, other) => other.hp < best.hp ? other : best).id
});
const { result, replay } = sim.run({
  seed: 42, ffa: true, units: [{ type: 'hero' }, { type: 'goblin', count: 3 }]
}, { replay: true });
```

每次 run 独立拥有单位、弹道、计时和随机流。复用游戏的角色生成、怪物决策、首领技能、普通攻击伤害、长枪命中、暴击、弹道接触、冲击与护盾等公开规则。跨阵营结算由离线适配器负责。基础策略允许全场选敌，近距离绕障使用有限搜索，单位可重叠，擦除团以敌人为追逐目标。治疗策略会在 65 像素内每两秒为受伤队友或自己回复最多 12 点。场地、阵营、选敌、轮转先手和实验治疗仍由仿真负责。冒险中的任务、存档、掉落与世界光照未随场景搬入仿真。测试结果用于筛选值得进游戏复查的案例。

录像中的 `clock` 记录扣除顿帧后的逻辑步。回放读出 `attackElapsed`、接触姿势、剩余前摇、盾状态、翻滚进度、MP 和弹道。用 `decision` 查决策，用 `skill` 和 `release` 区分受理与生效，用 `parry`、`guard` 和 `block` 查实际防御。弧光、震动与声音来自记录，不重复结算。缺少动作字段的旧录像使用旧采样方式。

回归入口为 `node --test tests/integration/{simulation,unified-fighters}.test.mjs` 和 `node tests/e2e/replay.mjs`。后者在独立 Chrome 上下文验收两种手机横屏，截图与错误列表写入 `.verify/sim/phone`。

## 同种子配装对照

`pnpm simulate compare --runs 10` 默认对比 5 级拟人主角禁用和允许画笔的表现，所有已注册首领分别打空地与石柱场。每个种子固定双方间距 64，分别切换主角出生侧和单位登记顺序，共四对。登记顺序影响单位编号、拟人随机流与轮转次序，不保证某人先手。每对两局的角色编号和位置一致，出招分歧后随机数消耗可能不同。同一种子的四对有关联，不当作独立玩家样本。

可将下列内容保存为 `.verify/lv2.json`，再运行 `pnpm simulate compare --config .verify/lv2.json --runs 10 --out .verify/simulation/lv2`。两边使用单独的主角参数，省略项按引擎默认值，支持武器、技能槽与 AI 策略。场地仅支持 open、bridge、pillars、corridor。

```json
{
  "baseline": { "level": 2, "brush": false },
  "candidate": { "level": 2, "brush": true },
  "maps": ["open", "pillars"]
}
```

`comparison.json` 按地图和对手列出胜负、平局、超时、新增胜局和丢失胜局。hpDelta 是全部配对的终局剩余生命差之和。只对双方都获胜的配对计算耗时差，总帧差 winTicksDelta 除以 pairedWins 和 hz 得到平均秒差，无共同胜局时无此指标。差值均为候选减基线。rows 保存逐对结果，exampleRow 为从零开始的样本行号。优先保留由胜转为未胜的首对，其次为新增胜局、其他结局变化、血量或时间差异。两局开启录制重跑并核对结果后输出 000.replay.json 和 001.replay.json，在播放器分别打开即可。用 `pnpm simulate verify --out .verify/simulation/lv2 --replay 1` 逐帧复核候选，基线用 0。专项用 `node --test tests/integration/matchups.test.mjs`。

运行 `pnpm simulate hammer` 后打开[哥布林王固定站位回放](http://127.0.0.1:5192/tools/replay/?example=hammer)。主角不主动操作，便于比较第 122 帧重砸命中和第 194 帧受保护，以及第 226 帧近战。旧回放没有 `bossSlamT` 和受击事件扩展，需要重新仿真才能看到完整收势和冲击。

### 习惯对照

为人形参战单位传 `practice: {from:1,encounters:1,recent:[[6,3,1]]}`，level 取当前等级。记录沿用游戏归一化与伤害计算。非法记录或给非人形单位传记录都拒绝。显式传入时 result.units 对应该单位的 contribution 返回本场武器、法术、防守贡献，不授予冒险经验，不改原存档。
