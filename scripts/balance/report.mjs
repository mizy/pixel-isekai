import { scenes, builds, data } from './runtime.mjs';

const fmt = (x) => (x === null ? '∞' : x.toFixed(2));
const pct = (x) => fmt(100 * x) + '%';
const title = (key) => builds.find((b) => b.key === key).stats.name;
const line = (cells) => '| ' + cells.join(' | ') + ' |';
function table(labels, rows) {
  return [line(labels), line(labels.map(() => '---')), ...rows.map(line)].join('\n');
}
function choice(v) {
  return (
    title(v.key) + ' · L' + v.level + ' 斩' + v.slash + ' 力' + v.power + (v.brush < 0 ? ' 无盾' : ' 笔' + v.brush)
  );
}
export function report(a) {
  const rows = a.reference.filter((r) => r.brush === 3 && r.refine === 2).sort((x, y) => y.dps - x.dps);
  const fang = rows.find((r) => r.key.endsWith('/fang'));
  const bare = a.reference.find((r) => r.key === fang.key && r.brush < 0);
  const iron = rows.find((r) => r.key.startsWith('iron'));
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
      '# Pixel Balance Engine · 首轮离线基线',
      '在仓库根目录运行 `pnpm balance`。报告与机器可读明细写到 `.verify/balance/report.md` 和 `results.json`。这份基线采用 60 Hz 固定步长，时间单位为秒，距离为世界像素。仅供校准，未修改游戏参数。',
      '## 先看狼牙',
      '以 L10、基础斩击 3、力量 3、强化 +2 为例。贴身对狼王，狼牙持续输出为 ' +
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
        ' 秒。固定 90 时单次预开 3 级画笔的击杀概率为 ' +
        pct(fang.scores.long.ttk.killChance) +
        '，若未打死，盾消失后无法继续命中，故无条件平均击杀时间无穷大。',
      '下面改用真实前踏与自动锁定。每一段开始前恢复指定距离，不计重整时间。命中与起手的距离不同。60 起手时，第一刺就会进入扑击范围。',
      table(
        ['狼牙起手', '画笔', '三段实际距离', '命中段', '命中且在起扑范围外', '首 5 秒期望', '狼王 TTK'],
        a.approach
          .filter((r) => r.key === fang.key)
          .map((r) => [
            r.x,
            r.brush < 0 ? '无' : '3',
            r.distances.map(fmt).join(' / '),
            r.hits.map((h, i) => (h ? i + 1 : '–')).join(' / '),
            r.safe,
            fmt(r.five.mean),
            fmt(r.ttk.mean),
          ]),
      ),
      '画笔只预开一次，假定有足够魔力且未被打破。等级 0 至 3 的屏障时间 / 冷却为 ' +
        a.brush.map((v) => v.map(fmt).join('/')).join('、') +
        '。勾线仅延长前两刺。双刃泼彩改变第三段覆盖，固定朝前对背后 32 的次要目标，持盾双刃首 5 秒期望伤害 ' +
        fmt(rows.find((r) => r.key.startsWith('gale')).scores.rear.five.mean) +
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
        ' 种武器变体、斩击与力量 0–' +
        a.rank +
        '、无盾或画笔 0–' +
        a.rank +
        '。每把枪至多一个词条，学徒短剑不可强化。只使用等级减一的技能点预算，排除未解锁前的取得过程。共 ' +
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
      '同为 L10、斩 3 力 3 笔 3，按同强化有序配对。只比较狼王贴身持续、首秒、首 5 秒、平均击杀这四项，严格胜过狼牙 +2 的有 ' +
        near.join('、') +
        '。扩展到七个场景的四项和有无盾的四个射程计数后，全部严格更好的配对 ' +
        a.strict.length +
        ' 对，所有项不差且至少一项更好的配对 ' +
        a.pairs.length +
        ' 对。狼牙 +2 在此口径下支配 ' +
        replaced.join('、') +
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
      '下表只跑 L10 满三项、贴身、预开画笔的 10 秒木桩。每格分别是全普通与全暴击脚本的每秒输出，调用真实掉血结算和遗物延迟队列，未模拟反击。这两条轨迹不代表玩家平均输出。',
      table(
        ['配装', '无遗物', '残墨之刃', '残墨之刃与破损画笔'],
        rows.map((r) => [r.name, ...r.stack.map((v) => v.map(fmt).join(' / '))]),
      ),
      '未知项包括完整敌方 AI 下的有效输出、吸收攻击后画笔联动的覆盖率、反复开盾与回蓝、剧情额外技能点、全部遗物和跨技能取消组合。建议下轮先测狼王实际追击下的控距成本，再决定是否调数值。',
    ].join('\n\n') + '\n'
  );
}
