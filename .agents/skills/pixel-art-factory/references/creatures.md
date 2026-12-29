# 异形怪生产

新怪先选体型，再选战斗身份。默认走分层骨架。旧版 27 套图集用 legacy 复验，不推断分件。发现关节反折、裁切、动作时钟、审片定位等问题，先加失败样例，再修公共生产或采样逻辑，用原配方重建验证。

## 生产

```sh
pnpm art:factory build brood-v1 scripts/art-factory/recipes/creatures.json
pnpm art:factory verify brood-v1
pnpm art:review
```

审片路径为 /tools/art/factory/?batch=brood-v1&asset=scorpion&fight 。去掉 fight 检查四向关节。小屏与标准横屏各看一次。回放由仿真器在开放地图用主角和原生敌人生成，主角默认静止。检查首次掉血截图、前摇、实际命中与回收，不能用静止对手证明可躲避。未进入游戏的皮肤标为审片候选。

## 中央安全区的配对回放

石侍 `ruin_acolyte`、墨蛾 `ink_moth`、沙漏怪 `hourglass` 保留原生 `kind` 即可自动各跑两场。默认主角 (218,150)，怪物 (236,150)。`duelOffset` 只指定主角相对怪物的初始位移。对照场和移动场共用出生点、种子、60 Hz 时钟及 5 秒时长，只改变主角摇杆输入。两份文件均计入批次摘要。

- `duel-center.json` 记录静止对照。301 帧内主角脚点和血量必须保持不变。
- `duel.json` 用于命中审片。首次锁定后必须产生原生命中事件和等额扣血。仅后续一轮命中也按 `No hit in duel` 拒收。用战斗回放播放器分别打开两份 JSON 比较。锁向、出招阶段和战斗时钟必须一致。范围攻击核对命中前一帧的脚点，结算帧已有击退。

### 默认走位

- 石侍在对局第 10 tick 前锁向。主角在第 10 tick 横移，第 34 tick 松手。首次双弹的发射位置与速度须和对照一致。
- 墨蛾两个伤害圈位于身体两侧。默认相距 18，直接横移仍在半径 11 外。主角在实际锁定 4 tick 后沿安全中线靠近到约 5 像素，再横移到侧翼并松手。默认第 1 tick 锁定，第 55 tick 命中，扣 6 点。
- 沙漏怪将环心锁在主角起始脚点，调整出生位移仍会落在安全孔里。锁定 4 tick 后主角沿垂直于锁向的方向行走，按实际步速和内外半径计算最接近环带中间的整步数。相距 22 时第 1 tick 锁定，位移 16.8 像素，第 73 tick 扣 8 点。内外沿 10 和 24 均命中，内孔与外侧安全。

### 可选锁后输入

仅上述三种原生身份支持 `duelAfterLock`。需要指定侧移方向或复验边界时，将以下字段加入沙漏怪的原配方条目。省略该字段使用默认走位。

```json
{"kind":"hourglass","duelOffset":[-22,0],"duelAfterLock":[[4,0,-1],[25,0,0]]}
```

每行是 [首次锁定后经过的 tick 数, 横轴, 纵轴]。相对时间须为严格递增的正整数，两轴均在 [-1,1]。上例锁定后第 4 tick 向上走，第 25 tick 松手。远距出生按实际锁定时刻顺延。最后一行必须在首次结算前松手，前面每行都要有方向。石侍在发射前松手。墨蛾按接近、横移、松手三行提供。走位留在孔内、越过外沿或未在时限内锁定，均不能以静止回放补交。

## 修改配方

内置 form 有 bat 与 scorpion。首次构建输出每只怪的 creature.json、分件 parts.png 和可编辑 parts.svg。新体型可以复制 JSON 和 PNG 到项目素材目录，按以下方式替换。也可只给 form 配套 image 换同布局皮肤。省略 kind 可为尚无玩法的新怪单独审片。指定 kind 须使用已登记的战斗身份，需要在 5 秒内触发一次真实扣血。不要套用错误的战斗身份。

```json
{"version":1,"items":[{"id":"variant","type":"creature","kind":"cave_scorpion","project":"art-source/my-creature/creature.json","image":"art-source/my-creature/parts.png","focus":"attack"}]}
```

- density 为每世界单位的纹理像素数。parts 使用原图矩形与相对矩形左上角的 pivotX / pivotY，PNG 或 WebP，每个分件四边至少 1 透明像素。
- views 分 down、up、right，left 统一镜像。每视图先声明 root 原点，再按父先子后声明关节。x/y 为相对父节点的世界单位，angle 为顺时针角度，z 从小到大绘制，flip 只翻转局部贴图。无 part 的空节点可作挂点。新怪直接编辑关节树和局部绑定。
- clips 中 idle 和 walk 循环，windup、attack、hurt 单次。keys 给 bone、frame、x、y、angle，带 view 的键叠加在共享键上。新动作可直接在审片器选择。回放中出招由生产战斗时钟驱动，最后 0.1 秒为回收。
- 可选 reach 给 base、mid、tip 和两节等长 span。两节沿局部 +X，针尖在 tip，禁止平移中节和末节。preview 是单独审片的示例锁点距离，实战用怪物原锁点。超过可达距离时保留原骨长，命中抽检误差超过 0.1 世界像素则拒收。
- CLI 验 JSON 和部件，Chrome 检查半帧、根锚、透明边、首个实际扣血 tick。收录前人工判断动作质感、穿插和风格。场景注册与玩法验证独立处理。

## 精英蓄力与重击

配方 `kind` 使用 [独立身份](../../../../src/data/monsters/identity.ts) 中的 `rift_claw_wolf`、`bandit_leader`、`forest_giant_goblin` 或 `valley_guard`。例如裂爪灰狼填 `"kind":"rift_claw_wolf","focus":"elite_attack"`，仿真自动选用 `claw_wolf`。保留五种必备片段，在同一 `clips` 数组按需增加以下非循环片段。两段可单独交付，缺片保留原姿态。

| 片段 | 起止与取样 | 制作要求 |
| --- | --- | --- |
| `elite_windup` | 按剩余 `eliteWindup` 从 0.90 秒到 0 归一化 | 裂爪抬起单爪，末帧蓄足，打断时可直接撤销 |
| `elite_attack` | 结算当步为第 0 帧，随后 0.40 秒按 `reactionAge` 收势 | 第 0 帧就接触，既可能命中也可能落空。17 帧片段在 0.20 秒取第 8 帧，不再等第 12 帧 |

例行扑击仍走 `windup` 和 `attack`，狼王二扑只认 `second_windup` 和 `second_attack`。精英重击不从 `attackT`、扣血或墙钟猜测。单片审片可设 17 帧、蓄力每秒 16/0.9 帧、收势每秒 40 帧。实战由模拟时钟取样。

固定站位可能先吃普扑并在重拍时受保护。审片中首个伤害截图只能证明该次接触。运行 `node --test tests/integration/elite-pose.test.mjs` 核验先躲扑击、重拍命中或打空、倒拖回放、旧资源与撤销。构建后用 `node tests/e2e/forest-wolf.mjs` 核验原地图触控画笔打断，重拍不得补播。

## 首领原生对局

<a id="boss-duels"></a>

在已有 creature 项目行添加 `duelCase`。举例，使用 `"kind":"stone_guardian","duelCase":"ring"`，复用原 `project` 和 `image`。不与 `duelOffset`、`duelAfterLock` 混用。审片可以在同批用不同 id 比较同一 kind 的多场，正式 stage 仍要求每种身份仅一行。用同份源另构建登记批次，保留多场审片凭证。

指定 `duelCase` 时，`focus` 填该场真实选中的片段 ID。例如 `"kind":"faceless_puppet","duelCase":"sword","focus":"echo"` 验纸影。工厂按本行 id 查 `proof.rigs[].motions`，缺片或只播放了其他动作时会列出实际片段，拒发回执。旧回执在 verify、collect 和 stage 时也复查。仅看作者单片时可省去 kind 和 duelCase，保留 project、image 和 focus。

每档保留首击 `fight`。指定动作有直接命中画面时优先取该步，蓄力、纸影、失衡和弹幕发射取首次选中步。其他截图尚未覆盖时补存 `focus-568.png`、`focus-844.png`。例如王的标准对局先在第 242 步近战命中，`"focus":"slam_attack"` 另取第 853 步重砸。发射与弹体到达各自核验。

实战回放顶部显示当前帧的真实动作 ID。纸影出现时同时显示真身与纸影，例如 `recovery + echo`。退出回放会恢复原先手选的单片。两档实战截图均须见到目标片段。

#### 作者片段和实战 ID

保留作者源。配方构建时将原轨道绑定到以下片段，运行时只读[战斗快照](../../../../docs/technical/modules/animation.md#boss-clips)。同一轨道可以供不同片段采样，单看片段名或文件存在无法确认它被选中。

| 身份 | 配方如何绑定 | 需区分的状态 |
| --- | --- | --- |
| 265 石像 | `windup/attack` → `slam_windup/slam_attack`，`ring_*` 原名，`stone_recover` → `recovery` | 同为 1 秒预充，锁点后不随玩家换招 |
| 267 哥布林王 | `slam/charge/volley_release/attack` 依次绑定 `slam_attack/charge_attack/volley_attack/melee_attack`。各前摇、`charge_stop`、`summon`、`phase_roar` 保留原名 | 有援军才用召唤。重砸已含收锤，`hammer_recover` 的 `recovery` 副本无独立播放事件 |
| 268 无脸画偶 | 真身使用四种武器的 `<武器>_windup` 和 `<武器>_attack` 成对轨道。`false_dissolve` 取样生成循环 `echo`，`true_pause` 派生真身 `recovery` | `observe`、`copy_prepare`、`copy_strike` 可单独审片。纸影不攻击 |
| 269 吞色巨兽 | `absorb_color/expel_color` 与 `windup/attack` 共用姿势，`stagger_expose` → `stagger` | 二阶段用 `phase2_windup/phase2_attack`，主动打断用 `stagger`，常规收招用 `recovery` |
| 270 未完成的自己 | 四种武器各有前摇、攻击及 `phase2_` 两段，`restore_settle` 派生 `recovery` | 落笔并入二阶段轨道。`copy_normal`、`brush_windup`、`brush_mark`、`paper_loss` 保留单片，无独立命中 |

五套均保留 `death` 原稿。击败由玩法立即结算，不为播片延迟移除。以下每行给出真实仿真条件。

| 代号与身份 | 可选 duelCase | 复现条件 |
| --- | --- | --- |
| 265 `stone_guardian` | `slam`、`ring` | 17、18 世界像素起手，首击均为第 79 步 15 伤害。用边界专项核对跨界走位 |
| 267 `goblin_king` | `phases` | 开放场地，种子 25，Lv.8 弓手 human 自动技能，20 秒。第 234、684 步实际增援，第 613、919 步发射 8、12 枚，第 1122 步冲锋命中，第 1124 步急停。记录落锤、发射和伤害分别发生的步数 |
| 268 `faceless_puppet` | `sword`、`staff`、`bow`、`fist` | 展廊 (164,120)，棍与拳锁定后用摇杆贴近。第 61 步首击，第 67 步出现纸影。纸影没有自己的出招 |
| 269 `chroma_devourer` | `ring`、`stagger`、`phase2` | 深厅 (240,172)。静止吃环、改写打断后重新锁定、弓手实打至半血。后二者分别在第 415、429 步打出恢复后首击与二阶段首击 |
| 270 `unfinished_self` | `sword`、`staff`、`bow`、`fist` 及每种加 `phase2_` 前缀 | 终厅。二阶段剑和棍从 (240,190)、(260,190) 用 human 走位，弓和拳从 (240,172) 用 aggressive 交战。二阶段首次真实命中依次为第 650、612、517、573 步 |

画室配方种子 13，挑战位置在原提示范围内，仿真使用房间的原碰撞。无自定义偏移时，三间默认依次为剑、环、剑。对局不跳血、不改相位、不保送命中。回放 tick 从 0 计，播放器显示帧号为 tick 加 1。动作名、接触帧和回退顺序以[动画协议](../../../../docs/technical/modules/animation.md#boss-clips)为准。

`pnpm art:factory build <新批次> <配方.json>` 后运行 `pnpm art:factory verify <批次>`。检查 `receipt.json` 的 `proof.rigs[].motions`、`hits` 和两档截图。motions 为片段首次实际选中的 tick。仅首领本人的命中事件和同帧实扣血可计入 hits。弹幕要对照生成与飞抵两个时刻。回退到通用片段能通过命中检查，不能据此认定专属片段已播放。回归命令为 `node --test tests/integration/boss-poses.test.mjs tests/integration/factory-boss-duels.test.mjs tests/integration/creature-runtime.test.mjs`。审片后仍需用原地图验证正式分件与缺图回退。

267 另跑 `pnpm build` 和 `node tests/e2e/throne-charge-proof.mjs`。这是受控地牢入口、血线和走廊站位的双宽检查，选招由原 AI 完成。新档首场可能始终选弹幕，可通过正常出入地牢重试。两档都要实际观测到蓄力、移动和 `charge_stop`，缺一项即失败。

## 正式游戏接入

用户要求接入且审片通过后执行 `pnpm art:factory stage-creatures <批次名>`。仅在本地登记已验收且有回放命中的野怪，更新现有同种皮肤。先查看该批次全部 kind，确保每项都在本轮范围。保留旧图集及其他种类。资源由 assets 的租约持有，使用现有 creatureSkin、creaturePose、creatureLayers 和 paintMonsterAction，无需手改角色专用渲染分支。

执行 `pnpm test` 和 `pnpm build`，用 `node tests/e2e/creature-rigs.mjs` 验证首批蝙蝠、蝎子和回退。新体型应增加对应出生点的实战样本。检查两档横屏的实景尺寸、层级、锁定、命中、主动躲避和旧资源回退。记录实际覆盖的敌人，不能把样例通过计作整批实装。
