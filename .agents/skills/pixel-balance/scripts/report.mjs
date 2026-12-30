import { scenes, builds, data } from '../../../../scripts/balance/runtime.mjs';

const fmt = (x) => (x === null ? '∞' : x.toFixed(2));
const pct = (x) => fmt(100 * x) + '%';
const namesByKey = new Map(builds.map(b => [b.key, b.label ?? b.stats.name]));
const title = key => namesByKey.get(key);
const line = (cells) => '| ' + cells.join(' | ') + ' |';
function table(labels, rows) {
  return [line(labels), line(labels.map(() => '---')), ...rows.map(line)].join('\n');
}
function choice(v) {
  return (
    title(v.key) + ' · L' + v.level + ' 斩' + v.slash + ' 旧攻' + v.power + (v.brush < 0 ? ' 无盾' : ' ' + data.BRUSH_TONES[data.BRUSH_SKILLS[v.brush]].name)
  );
}
function characterReport({v2,kit}) {
  const {damage,transitions,passive}=v2;
  const pieces={silver:'银鬃两件',ember:'星火两件',mixed:'一银一火'};
  return [
    '## 角色与装备 V2',
    '按《游戏系统设计 V2》第二章核对结算。下表覆盖 '+damage.other+' 种基础与锻造组合，以及 '+damage.hunt+' 种猎装强化组合。每一列独立取最大值。同一件装备不一定同时达到各列上限。',
    '### 单次普攻的数学边界',
    '面板普攻 = 4 + ⌊(等级−1)/2⌋ + 2×斩击 + 旧攻点 + 武器加成 + 衣裤加成 + 武技成长。新角色旧攻点恒为 0，兼容旧档为 0–3。成长的连续预算为升级次数与 6 的较小值，取最近最多六场有效遭遇的贡献比例的等权平均，防御折半，分别取整。三路收益上限为 6、6、3，不能在同一历史下全部取满。单场分母最多 36，六场分母乘积最多 36⁶，预算乘以六场累加分子仍小于 2⁵³。上限由同向历史达到，未枚举所有六场序列。',
    table(['武器','面板含旧档','攻速上限','最高暴击率','非暴击上限','新角色暴击上限','含旧档暴击上限'],
      Object.entries(damage.peaks).map(([id,p])=>[data.WEAPON_BY_ID[id].name,p.low+'–'+p.high,p.speed,p.chance+'%',p.normal,p.fresh,p.critical])),
    '一次命中只含本段和武器附伤。林猎弓按主箭，侧箭、遗物、目标抗性、额外目标另计。以 a、b 表示放大一百倍的两项段倍率，f 为终段词条的百分点。先取整 P×a×b×(100+f)/10⁶，暴击再乘 1.5 取整，最后加固定追伤。对同武器、段号、攻击加成、附伤与终段词条，暴击结果一旦确定，攻速和暴击率不再参与此次伤害。合并为 '+damage.groups+' 组，逐个整数面板检查常规、暴击、开盾与无盾，共 '+damage.checks+' 次，另逐件复核暴击阈值、速度与效果。覆盖可达值的超集，未假设每个中间值均自然可得。',
    '达到上限的例子为 99 级、基础斩击 3、全武技成长、满强传奇铁剑和满攻击银鬃两件。新角色面板 85，铁剑终段暴击 417。另有 3 点旧攻且仍有六级以上成长空间时，面板 88，终段暴击 430。以上均为单次原始伤害，无法推出实战每秒输出或最强流派。',
    '### 衣裤、幸运与重铸',
    table(['穿法','完整配对','普攻加成上限','火球加成上限'],Object.entries(kit.pairs).map(([key,v])=>[pieces[key],v.count,v.attack,v.spell])),
    '衣裤含空槽共 '+kit.states+' 种。实际组合也取决于词条，例如两件 +2 普通银鬃合计普攻 +5、火球 +0，两件 +2 传奇混搭可到 +7、+6。换下银鬃可能失去套装效果，最终以穿脱后的数值为准。生命上限 '+passive.hp+'，防御上限 '+passive.defense+'，最高跑速 '+passive.speed+' 像素/秒。法术方向火球最高 '+passive.magic+'，星辉法杖分裂每发最高 '+passive.split[0]+'，均为暴击前。',
    '猎装每条均可空，非零档数分别为 3、10、7、21，共 4×11×8×22 组，每组 3 种武器、3 个强化等级。按非零数分档的组合数为 '+transitions.counts.join('、')+'，与掉落概率无关。检查 '+transitions.hunt+' 种猎装重铸、'+transitions.tune+' 种定向淬炼、'+transitions.other+' 种锻造词条和长枪重铸结果。重铸可降、可平、可升，不改变词条数和品质。固定传奇锻造组合与狼牙没有可重掷项。',
    '已掉落猎装时，每点幸运将百分之一的品质区间由稀有转到史诗，最多三点。首领史诗区间从 30% 到 33%，精英从 9% 到 12%，传奇仍为 5% 与 1%。按连续均匀输入推导，校验全部 800 个品质桶中心，不含能否掉落猎装的概率。以上只限数值和规则。下文保留无习惯加成的历史对照，固定旧攻点的实验不能当作新角色成长路线。',
  ].join('\n\n');
}

function equipmentReport(a) {
  const {kit,weapons,order,distribution,passive,relicMasks}=a.equipment;
  const legacy=weapons.flatMap(w=>w.stages.flatMap(s=>s.exceptions));
  const range=pair=>pair.join('–');
  return [
    '## 基础与锻造武器对照（不含习惯成长）',
    '本节排除猎装，取等级 1–99。武器共有 1 + 2×3×(1+28) + 3×(1+7) = 199 个来源与强化组合。普通再铸和基础款数值可相同。按实例恢复后再核对战斗定义。槽号、锁定、同属性副本不额外叠加。旧档无词条副本与同强化基础款属性相同。卸下武器后普攻不可用，不计入持武器极值。',
    '### 五档与词条概率',
    '装备三元组依次是攻击、攻速倍率的百分之一、暴击百分点。前三个维度各有零和两种正值，恰有 k 个非零的组合数为 C(3,k) × 2ᵏ，得到 1、6、12、8，另加传奇专属 2-10-6。每个百分点分为 24 桶，同档等宽。将输入写成 j / 2³²，第 k 桶整数边界为 ⌈k × 2³² / 2400⌉ 至 ⌈(k+1) × 2³² / 2400⌉ − 1。j × 2400 小于 2⁴⁴，可精确表示。逐桶校验两端并统计输入个数。仅当输入均匀时可用个数除以 2³² 得到概率，未证明伪随机序列独立均匀。',
    table(['品质','档内组合','桶数','32 位输入个数','设计占比'],Object.entries(distribution).map(([q,t])=>
      [q,Object.keys(t.variants).length,t.buckets,t.words,t.buckets/24+'%'])),
    '同为 L10 斩 3 旧攻 3、强化 +2，维持贴身，按档内等权计算。不同品级有重叠，升级品质不保证任意一次重铸都提高输出。',
    table(['最弱组合','最强组合','最低 DPS','均值','最高 DPS'],a.tiers.map(t=>
      [t.lowest,t.highest,fmt(t.min),fmt(t.mean),fmt(t.max)])),
    '额外按武器、强化相同且攻击、攻速、暴击逐项不低、至少一项提高来配对。把全部合法等级和技能组合按不含武器的面板贡献压缩为 '+order.inputs+' 个值。命中三段的重复周期只由武器和实际命中帧决定，暴击不改变时序。共比较 '+order.comparisons+' 次，贴身持续输出下降 '+order.drops.length+' 次，持平 '+order.equal+' 次。该比较未对射程、材料和敌人行为赋权。',
    '反例可查上表。稀有 2-8-0 能超过同武器史诗 1-4-3。双刃 2-8-6 与 2-10-6 的攻速分别为 1.36、1.38，但 60 Hz 贴身命中都在第 5、15、28 帧，周期 45 帧。传奇第二击追加 3 点，贴身全中时每秒多 3×60/45 = 4 点。距离和走位可能改变实际命中。',
    '按设计独立同分布抽取时，等待首件传奇的期望为 1/0.01 = 100 次再铸，n 次都未出为 0.99ⁿ，69 次至少一件的概率首次超过一半，299 次首次超过 95%。不含首铸、满栏、材料时间和读档行为。',
    '### 单武器伤害与属性界限（无衣裤加成）',
    '令 h = ⌊(等级−1)/2⌋。面板攻击 P = 4 + h + 2×斩击 + 旧攻点 + 武器攻击。短剑攻击 2，铁剑 5 + 2×强化 + 词条，双刃 3 + 词条，长枪 2 + 强化 + 词条。因此 6 ≤ P ≤ 73。L1 短剑与 L99 满攻铁剑分别取等。双刃每级强化加 8 暴击百分点，疾风枪加 0.06、0.12 或 0.18 倍速，狼牙加 2 攻和 25% 距离。',
    '以百分之一为单位记段倍率 a、武器倍率 b。普通命中 N = max(1,⌊(Pab+5000)/10000⌋)，暴击 C = ⌊(3N+1)/2⌋。Pab ≤ 73×170×190，整型乘积可精确表示。每步单调，铁剑满攻收招 N = 236、C = 354。下界需按武器族分别求最小，长枪首刺 round(6×0.92) = 6，短剑 6，双刃首击 round(7×0.92) = 6，铁剑首击 10。传奇铁剑第三击和双刃第二击在暴击结算后分别加 4、3。单武器上界 358，遗物齐套再加 2，上界 360，蓄力甲虫正面再向上取半，背面保持。旧浮点路径与定点对照有 '+legacy.length+' 个变体与攻击值组合偏差，均是铁剑 P=56 第二段 80.5 被截低，已修复。',
    '暴击率 p 为武器值加收招额外 8 个百分点，范围 10%–52%。独立连续均匀模型下一击期望 N+(C−N)p+固定追伤，未将暴击乘数应用在取整之前。固定命中时序的贴身持续 DPS = 60 × 三段期望之和 / 周期帧数。每个 32 位阈值两侧也做了实测，理想连续概率与离散均匀概率相差小于 2⁻³²。技能点、等级和攻击只改变伤害，相同武器和面板攻击可复用轨迹，时间与范围仍按真实动作逐帧模拟。',
    '每段基础时长和命中时刻除以武器攻速，另计命中顿帧 min(0.05,(轻重击基础值+武器修正)×0.48)。普攻前两段距离 36×段距离×武器距离，第三段基准 44。勾线给前两刺另加 18，泼彩改变第三段方向。狼牙第二刺 75.6，勾线 93.6，大体型额外 14。跳斩 = 10 + h + 武器攻击 + 3×技能等级，范围 12–79。月牙斩从 L2 开放，伤害 = 11 + h + 武器攻击 + 4×技能等级，范围 13–83。两技能不叠加普攻暴击、力量、斩击和残墨普攻加成。',
    '### 衣裤配对、首领配方与淬炼',
    '衣裤各有两种款式、28 种属性与三级强化，共 '+kit.variants+' 件。每槽可空，169² = '+kit.states+' 种穿戴都经过存档规范化和独立公式比较。槽号与锁不参与计算。三元组 (a,b,c) 转为普攻 +a、火球 +⌈b/4⌉、每秒回蓝 +c/30。衣服防御或裤子普攻另加 1+强化。银鬃双件再加 2 普攻，星火双件再加 3 火球。两套互斥。',
    '普攻和火球的附加值各覆盖 0–9。依据实际调用只依赖该项，将配对分组，逐武器遍历整数面板、逐级和火球等级验证单发与分裂。满级传奇铁剑与满强双传奇银鬃面板 82，收招 265，暴击 398，加破锋到 '+kit.peak+'，刀笔遗物齐备时 404。星火火球基础上限 71，分裂单发上限 37。护甲最高 3，加防御技能共 6，正伤至少扣 1，屏障另算。回蓝上限 2.4/秒。衣裤不增加跳斩与月牙倍率。下文武器排名和场景抽样均无衣裤加成。',
    '常规打造花 8 金 2 凝胶。野外首领掉落及额外花 1 印记的定向打造只在末 960 桶抽取。等概率桶模型下稀有、史诗、传奇占 720、216、24 桶。每次淬炼消耗 1 印记，未达传奇时势函数 7−a−b/4−c/3 每次减少 1，满史诗再升传奇归零。全部合法分支最多 7 次，保留其余词条。强化两级共 12 金 2 凝胶，分解只返 1 凝胶，无法循环增殖。未估算自然通关耗时。',
    '### 旧档衣装、饰品、靴子和遗物（无衣裤加成）',
    '旧冒险装按持有加 10 生命，换回现代冲锋衣保留，双标记只加一次。生命上限 60+15×(等级−1)+持有加成，范围 '+range(passive.hp)+'。星辉护符令基础每秒回蓝从 '+passive.mp.join(' 提高到 ')+'。旅人靴与步法加算，速度为 (24 或 48) × (1 + 0.10×靴 + 0.06×步法) × 攻击中系数，系数为 0.55 或 1，范围 13.2–61.44 像素/秒。满步法穿靴相对增益为 0.10/1.18 ≈ 8.47%。同一支线二选一，独立核算，不假设能同时获得。星辉旅装为预留，王冠为任务凭证。',
    '检查五件遗物的 '+relicMasks+' 种持有标记，不断言所有组合都能自然获得。残墨之刃与临摹残页共享一个延迟槽，延时 0.38 秒，分别按已结算伤害的 36% 与触发反击伤害的 75% 取整、保底 1，冷却 1.6 与 8 秒。刀与笔同时持有时每次直接普攻 +2。回忆指环回溯受可用历史帧限制，触发冷却 90 秒。星辉法杖在弹池足够时每 5 秒可将火球分三发，每发 ⌈0.52×基础火球⌉，范围 '+range(passive.staff)+'，不保证三发都命中。萤火斗篷仅提供夜光，不叠加旧冒险装生命。',
    '### 基础与锻造武器明细',
    '以下每一行均经过存档规范化与装备恢复。命中帧来自贴身无盾，按三段顺序给出。results.json 的 equipment.weapons 另含逐段暴击阈值、距离、刺宽、位移、击退、硬直、顿帧、时长与上下界。',
    table(['武器','攻击加成','攻速','基础暴击','面板范围','跳斩','月牙斩','命中帧','周期帧'],weapons.map(w=>
      [w.name,w.attack,fmt(w.speed),pct(w.critical),range(w.power),range(w.jump),range(w.crescent),w.stages.map(s=>s.frame).join('/'),w.period])),
  ].join('\n\n');
}

export function report(a) {
  const rows = a.reference.filter((r) => r.brush === 0 && r.refine === 2).sort((x, y) => y.dps - x.dps);
  const fang = rows.find((r) => r.key.endsWith('/fang'));
  const bare = a.reference.find((r) => r.key === fang.key && r.brush < 0);
  const iron = rows.find((r) => r.key === 'iron_sword/2');
  const shot = a.fireball.find((f) => f.level === 10 && f.r === 3);
  const fire = data.ACTIVE_SKILL_BY_ID.fire;
  const wolfHP = scenes.find((s) => s.key === 'king').hp;
  const [before, after, restored] = a.boundary;
  const top = a.maxima.king;
  const near = a.closeStrict.filter(([x, y]) => y === fang.key).map(([x]) => title(x));
  const replaced = a.pairs.filter(([x]) => x === fang.key).map(([, y]) => title(y));
  const names = ['哥布林 16', '狼王 16', '狼王 60', '狼王 72', '狼王 90', '哥布林王 48', '背面哥布林 32'];
  const best = (v) => fmt(v.value) + ' · ' + choice(v);
  const jump = (label, d, ttk = false) => {
    const { from: f, to: t, ratio } = d.worst;
    return [
      label,
      d.count,
      fmt(d.p95),
      d.p99.toFixed(4),
      d.outliers.length,
      choice({ ...f, brush: -1 }) + ' → ' + title(t.key) + ' L' + t.level,
      fmt(ttk ? f.ttk : f.dps) + ' → ' + fmt(ttk ? t.ttk : t.dps),
      ratio.toFixed(4),
    ];
  };
  return (
    [
      '# Pixel Balance Engine · 角色与装备验证',
      '在仓库根目录运行 `pnpm balance`。报告与机器可读明细写到 `.verify/balance/report.md` 和 `results.json`。这份基线采用 60 Hz 固定步长，时间单位为秒，距离为世界像素。仅供校准，未修改游戏参数。',
      characterReport(a.equipment),
      equipmentReport(a),
      '## 狼牙对照',
      '以 L10、基础斩击 3、旧攻点 3、强化 +2 为例。贴身对狼王，狼牙持续输出为 ' +
        fmt(fang.dps) +
        '，相当于铁剑的 ' +
        pct(fang.dps / iron.dps) +
        '。在命中距离 60 时，狼牙仍有 ' +
        fmt(fang.scores.outside.dps) +
        '，铁剑为 ' +
        fmt(iron.scores.outside.dps) +
        '。这项优势依赖控距。',
      '同阶段比较假定已取得武器并解锁画笔，用升级提供的 9 点，不计剧情额外点数。表中「持续」取无盾重复周期，「爆发」取首秒期望伤害，TTK 取首次击杀时间的期望。哥布林 ' +
        scenes[0].hp +
        ' HP，银鬃狼王 ' +
        wolfHP +
        ' HP，哥布林王 ' +
        scenes.find((s) => s.key === 'boss').hp +
        ' HP。固定正向，目标脚底同高，怪物不行动，击退与前踏都由固定间距抵消。只在哥布林王上启用大体型判定。',
      table(
        [
          '配装',
          '贴身持续',
          '首秒爆发',
          '哥布林 TTK',
          '狼王 TTK',
          '哥布林王 48 TTK',
          '狼王 60 持续',
          '狼王 72 持续',
          '狼王 90 有盾首 5 秒',
        ],
        rows.map((r) => [
          r.name,
          ...[
            r.dps,
            r.scores.king.burst.mean,
            r.scores.close.ttk.mean,
            r.ttk,
            r.scores.boss.ttk.mean,
            r.scores.outside.dps,
            r.scores.far.dps,
            r.scores.long.five.mean,
          ].map(fmt),
        ]),
      ),
      '## 射程与画笔',
      '狼王可以在距离 ≤ ' +
        a.pounce +
        ' 时开始扑击。在此之外逐个检查正前方整数位置，狼牙无盾至少一段能打到 ' +
        fang.plain.any +
        ' 个位置，三段全中 ' +
        fang.plain.all +
        ' 个。持盾后分别为 ' +
        fang.ink.any +
        ' 和 ' +
        fang.ink.all +
        ' 个。这个计数只表示新扑击的起手距离差，不保证安全。已有扑击、追击、侧移、受击破盾和退步成本均会改变结果。',
      '固定命中距离 72，狼牙首 5 秒从 ' +
        fmt(bare.scores.far.five.mean) +
        ' 增至 ' +
        fmt(fang.scores.far.five.mean) +
        '，平均击杀从 ' +
        fmt(bare.scores.far.ttk.mean) +
        ' 秒变为 ' +
        fmt(fang.scores.far.ttk.mean) +
        ' 秒。固定 90 时单次预开 均衡画法的击杀概率为 ' +
        pct(fang.scores.long.ttk.killChance) +
        '，若未打死，盾消失后无法继续命中，故无条件平均击杀时间无穷大。',
      '下面改用真实前踏与自动锁定。每一段开始前恢复指定距离，不计重整时间。命中与起手的距离不同。60 起手时，第一刺就会进入扑击范围。',
      table(
        ['狼牙起手', '画笔', '三段实际距离', '命中段', '命中且在起扑范围外', '首 5 秒期望', '狼王 TTK'],
        a.approach
          .filter((r) => r.key === fang.key)
          .map((r) => [
            r.x,
            r.brush < 0 ? '无' : '均衡',
            r.distances.map(fmt).join(' / '),
            r.hits.map((h, i) => (h ? i + 1 : '–')).join(' / '),
            r.safe,
            fmt(r.five.mean),
            fmt(r.ttk.mean),
          ]),
      ),
      '画笔只预开一次，假定有足够魔力且未被打破。均衡、护身、控场的屏障时间 / 冷却为 ' +
        a.brush.map((v) => v.map(fmt).join('/')).join('、') +
        '。勾线仅延长前两刺。双刃泼彩改变第三段覆盖，固定朝前对背后 32 的次要目标，持盾双刃首 5 秒期望伤害 ' +
        fmt(rows.find((r) => r.key === 'gale_dualblade/2').scores.rear.five.mean) +
        '。不把覆盖增益虚算成伤害倍率。',
      '## 远程独立对照',
      '同为 L10，火球 3 级发射后在 90 像素处第 ' +
        shot.hit.frame +
        ' 帧命中。普通和带暴击标记的弹道分别传入 ' +
        shot.hit.amount +
        ' 和 ' +
        shot.critical.amount +
        ' 伤害。按冷却 ' +
        fmt(shot.cooldown) +
        ' 秒、每次 ' +
        fire.mp +
        ' MP、每发命中且不断蓝估算，理论连续输出 ' +
        fmt(shot.hit.amount / shot.cooldown) +
        '，首发前摇 ' +
        fmt(fire.windup) +
        ' 秒。击杀狼王需 ' +
        Math.ceil(wolfHP / shot.hit.amount) +
        ' 发，理想耗时 ' +
        fmt(fire.windup + shot.hit.frame / 60 + (Math.ceil(wolfHP / shot.hit.amount) - 1) * shot.cooldown) +
        ' 秒。实战的蓝量、跟踪、地形、前后摇衔接与分裂弹未纳入该估算。暴击标记没有带来额外弹伤，设计意图未知。',
      '## 有限穷举',
      '枚举存档规范化等级 1–' +
        a.levels +
        '、' +
        a.groups.length +
        ' 种武器变体、斩击与旧攻点 0–' +
        a.rank +
        '、无盾或已达等级的三种画法' +
        '。再铸名称后的三项依次是额外攻击、攻速倍率的百分之一、暴击百分点。每把枪至多一个词条，学徒短剑不可强化。只使用等级减一的技能点预算，排除未解锁前的取得过程。共 ' +
        a.loadouts +
        ' 组，乘以 7 个场景共 ' +
        a.evaluations +
        ' 次评估。相同武器与面板攻击复用结果。主表不含遗物、其他技能连招、地形与敌方干扰。',
      '全部直接普攻命中在 ' +
        a.minHit +
        '–' +
        a.maxHit +
        ' 之间。贴身持续最高 ' +
        best(top.dps) +
        '，首秒最高 ' +
        best(top.burst) +
        '。下表仅列并列第一中的首个，0 表示全部无法持续命中。无盾与单次预开盾的长期输出相同。',
      table(
        ['场景', '最大持续', '首秒最高', '首 5 秒最高', '最快平均击杀'],
        scenes.map(({ key }, i) => [
          names[i],
          ...['dps', 'burst', 'five', 'fast'].map((k) => (a.maxima[key][k]?.value ? best(a.maxima[key][k]) : '—')),
        ]),
      ),
      '## 跳变、劣势与复现',
      '以下 P95、P99 取有序样本最近秩。候选提示线为当前 P99，仅标记超出者，不作为失败门禁。比较时保持其余属性不变，按相邻一级或一级强化配对。DPS 用新值除旧值，击杀提速用旧 TTK 除新 TTK。等级和强化未重复计算画笔副本。',
      table(
        ['比较', '配对数', 'P95', 'P99', '超线', '最大跳变复现', '前后值', '倍率'],
        [jump('升级 DPS', a.changes), jump('强化 DPS', a.refines), jump('升级狼王击杀提速', a.ttkChanges, true)],
      ),
      '同武器升级或强化导致贴身持续输出下降 ' +
        a.regressions +
        ' 次。观察到的最大跳变须结合伤害取整、少打一段与怪物血量复核。零输出跨到可命中的变化单列于距离表，避免除零。所有超线样本见 JSON 的 changes、refines、ttkChanges。',
      '同为 L10、斩 3 旧攻 3 笔 3，按同强化有序配对。只比较狼王贴身持续、首秒、首 5 秒、平均击杀这四项，严格胜过狼牙 +2 的有 ' +
        near.length + ' 种，含 ' + near.slice(0,3).join('、') +
        '。扩展到七个场景的四项和有无盾的四个射程计数后，全部严格更好的配对 ' +
        a.strict.length +
        ' 对，所有项不差且至少一项更好的配对 ' +
        a.pairs.length +
        ' 对。狼牙 +2 在此口径下支配 ' +
        replaced.length + ' 种，含 ' + replaced.slice(0,3).join('、') +
        '。不含掉率、成本、控制或多目标收益。完整配对在 JSON 的 closeStrict、strict、pairs。',
      '边界反例可用 gainExperience 从 L1、0 经验、升级阈值 40 增加 100000 经验。成长结果 L' +
        before +
        '，经过 normalizeSave 为 L' +
        after +
        '，再由 progression.restore 恢复为 L' +
        restored +
        '。该输入是边界探针，尚未证实正常流程能一次取得这么多经验。运行时全局最高等级未知。',
      '## 数学界限与模型条件',
      '每段先用游戏规则对基础攻击 × 段倍率 × 武器倍率取整并保底 1，再对暴击乘 1.5 取整。固定动作序列下，暴击不改变判定、停顿和节奏，故逐击普通伤害之和与逐击暴击伤害之和夹住任意暴击序列的累计伤害。两端首次达到 HP 的时间分别给出最晚和最早击杀。若永远不够，记为 ∞。以下结论不外推到动态战斗。',
      '例如狼牙 +2 的普通 / 暴击 / 暴击率依次为 ' +
        fang.rolls.map((v) => v.lo + ' / ' + v.hi + ' / ' + pct(v.p)).join('、') +
        '。首秒伤害在 [' +
        fang.scores.king.burst.lo +
        ', ' +
        fang.scores.king.burst.hi +
        ']，贴身狼王 TTK 的精确帧界为 [' +
        Math.round(fang.scores.king.ttk.min * 60) +
        ', ' +
        Math.round(fang.scores.king.ttk.max * 60) +
        ']。',
      '取每击独立均匀暴击样本的模型。逐次以普通和暴击概率向剩余 HP 分布转移，首次到零的概率乘命中时间再求和。只要有正概率永远存活，均值即为 ∞。循环有命中时每轮至少扣 1 HP，最多 HP 轮终止。持续输出为重复三段的期望伤害除以实测周期。首秒与首 5 秒采用不截断伤害的木桩，计入轻击命中取消、未命中收招、攻速与顿帧。固定种子的实际暴击序列不保证等于模型均值。',
      '## 狼王追扑与星辉余韵',
      `独立防御矩阵共 ${a.wardTrials.length} 条。按每级一点、无额外点数，通过真实升级规则遍历 L1–${a.levels} 可投的 ward 等级。每组分别站定、只躲第一扑、两扑都躲。使用真实 AI、击退、伤害与无敌计时，空旷直线从相距 32 像素开始，闪避用锁定后横移 21 像素代替连续移动。未带减伤、盾或遗物。第 0 帧为首次锁定。以下列出代表行。完整逐次接触与实际扣血见 JSON 的 wardTrials。`,
      table(['等级','ward','躲开次数','首次收势剩余保护/s','锁定帧','落地帧','各扑实际扣血','进入休息帧'],
        a.wardTrials.filter(t => (t.level === 1 || t.level === 2 || t.level === 8) &&
          (!t.dodge || (t.level === 8 && t.ward === 2))).map(t=>[
          t.level,t.ward,t.dodge,fmt(t.decision.remaining),t.locks.join(' / '),
          t.impacts.map(i=>i.frame).join(' / '),t.impacts.map(i=>i.loss).join(' / '),t.rest,
        ])),
      '规则推导限定在首扑受伤存活、未离开 58 像素、路径畅通且无打断的 60 Hz 序列。首扑命中后 6 帧才检查追扑，剩余无敌时间必须严格小于 1.5 秒。L2 起受击保护为 1.25 + 0.25 × ward 秒，减去 0.10 秒，故 ward 0、1 会再锁，2、3 直接休息。两次落地相隔 73 帧，约 1.217 秒，短于 1.25 秒。因此 L2 起即使二扑接触也不会重复扣血。L1 保护仅 0.95 秒，站定会扣两次。首扑躲开则没有这份保护。',
      '在该模型中，L8、ward 2 站定和只闪首扑都失去 16 HP，站定却提前 73 帧进入破绽。两次都闪才无损。实际走位、治疗消耗与反击收益未定。当前规则可复现，设计意图未确认。建议保留受击保护，单独评审追扑是否应由该计时决定。未更改平衡。',
      '用 `pnpm build && node tests/e2e/ward.mjs` 交叉核验。Chrome 在三种视口各抽取 9 个等级与技能组合、3 种走位，逐帧调用真实会话计时和怪物更新，比较锁点时刻、扣血帧、休息起点与冷却。结果写入 `.verify/balance/ward-chrome.json`。这是固定步长抽样，不代表真机手动走位。',
      '## 回归与交叉验证',
      '离线执行 `node --test tests/integration/balance.test.mjs`。安装 Chrome 的机器可运行 `pnpm build && node tests/e2e/balance.mjs`，查看 `.verify/balance/chrome.json`。Chrome 对照使用独立上下文，按真实会话方法推进每一帧，以高血量目标保留整套连击，按实际暴击标签核对伤害。每档覆盖贴身、边界、超距、开盾、大小体型和火球。该测试验证固定输入的模型一致性，不测自然操作下的胜率。',
      '## 遗物对照与未覆盖项',
      '下表只跑 L10 斩击与旧攻满级、贴身、预开画笔的 10 秒木桩。每格分别是全普通与全暴击脚本的每秒输出，调用真实掉血结算和遗物延迟队列，未模拟反击。这两条轨迹不代表玩家平均输出。',
      table(
        ['配装', '无遗物', '残墨之刃', '残墨之刃与临摹残页'],
        rows.map((r) => [r.name, ...r.stack.map((v) => v.map(fmt).join(' / '))]),
      ),
      '未知项包括完整敌方 AI 下的有效输出、吸收攻击后画笔联动的覆盖率、反复开盾与回蓝、剧情额外技能点、全部遗物和跨技能取消组合。',
    ].join('\n\n') + '\n'
  );
}
