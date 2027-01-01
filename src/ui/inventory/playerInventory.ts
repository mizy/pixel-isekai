import { patternMap, patternIds, patterns } from '../../data';
import {
  canEquipShield, equipmentAttributes, frostDuration, strikePower, crescentRadius, starlightCharges, ACTIVE_SKILL_BY_ID,
  ACTIVE_SKILL_RANK_KEY,
  CONTROL_ICONS,
  OUTFIT_BY_ID,
  RECIPE_COSTS,
  SKILL_SLOT_LABELS,
  type ActiveSkillId,
} from '../../data';
import { SELL_PRICES } from '../../economy';
import type { InventoryView, WeaponPurchasePreview } from './view';
import { equipmentSummary, type EquipmentFacts } from '../equipment/summary';

type SkillFacts = Readonly<{ rank: number; locked: boolean; points: number; maxRank: number }>;
type RankKey = 'slash' | 'ward' | 'step' | (typeof ACTIVE_SKILL_RANK_KEY)[ActiveSkillId];

export type InventoryFacts = EquipmentFacts &
  Readonly<{
    ownsShield?: boolean;
    current?: InventoryView['current'];
    choices?: InventoryView['choices'];
    choice?: number;
    cursor?: number;
    filter?: number;
    pending?: string;
    removal?: number;
    power?: number;
    kit?: InventoryView['kit'];
    worn?: InventoryView['worn'];
    swap?: InventoryView['swap'];
    guard?: number;
    player: Readonly<
      Pick<NonNullable<InventoryView['hero']>, 'exp' | 'expNext' | 'level' | 'hp' | 'maxHp' | 'mp' | 'maxMp'>
    >;
    items: Readonly<Record<'potion' | 'coin' | 'ink' | 'herb' | 'gel' | 'ear' | 'scroll' | 'crown', number>>;
    skillSlots: readonly ActiveSkillId[];
    skill: (key: RankKey) => SkillFacts;
    skillRank: (id: ActiveSkillId) => number;
    skillCooldown: (id: ActiveSkillId) => number;
    fireLearned: boolean;
    fireballDamage: number;
    rewriteUnlocked: boolean;
    rewriteBarrierDur: number;
    rewriteStunDur: number;
    panelTab: number;
    nextPurchase: WeaponPurchasePreview | null;
    touch: boolean;
    skillPoints: number;
    skillSel: number;
    panelMsg: string | null;
    heroCell: number;
    captured: number;
  }>;

export function inventorySkillRow(
  skill: SkillFacts,
  name: string,
  icon: number,
  cost: string,
  desc: string,
  extra: { upgradeHint?:string; id?: string; kind?: 'basic' | 'active' | 'passive'; equippedSlot?: number } = {},
): InventoryView['skills'][number] {
  const { rank, locked, maxRank, points } = skill;
  return {
    name,
    icon,
    cost,
    desc,
    locked,
    rank,
    maxRank,
    canUpgrade: extra.id !== 'rewrite' && !locked && points > 0 && rank < maxRank,
    ...extra,
  };
}

function earDescription({ items, side }: InventoryFacts) {
  const stone = ['stone', 'light', 'engraved', 'lit'].includes(side) ? 0 : RECIPE_COSTS.story.stone.ear;
  const lines = ['东林、西北遗迹的哥布林掉落'];
  if (stone) {
    lines.push('刻名碑需 ' + stone + ' 耳');
    lines.push(items.ear < stone ? '还差 ' + (stone-items.ear) + ' 耳' : '所需的耳已备齐');
  }
  lines.push('强化铁剑、长枪、修锚或卖 ' + SELL_PRICES.ear + ' 金');
  return lines.join('\n');
}

export function playerInventory(facts: InventoryFacts): InventoryView {
  const p = facts.player;
  const outfitId = facts.outfit;
  const outfitDef = OUTFIT_BY_ID[outfitId];
  const weapon = facts.weapon;
  const stroke = facts.current?.stroke;
  const allItems = [
    {
      category: 1,
      action: 'potion',
      name: '回复药水',
      icon: CONTROL_ICONS.potion,
      count: facts.items.potion,
      desc: p.hp >= p.maxHp ? '生命已满' : '使用 / H · 回复 40 生命',
    },
    { name: '金币', icon: 3, count: facts.items.coin, desc: '通用货币 · 置办行头 / 行商买药水' },
    { name: '墨', icon: 1, count: facts.items.ink, desc: '落墨 / 加固 / 委托与清怪所得' },
    ...(facts.hasOutfit
      ? [
          outfitId === 'civil'
            ? {
                category: 1,
                action: 'outfit',
                name: '旧冒险装（已收纳）',
                icon: 12,
                count: 1,
                desc: '背包换穿 · 保留已穿衣裤属性',
              }
            : {
                category: 1,
                action: 'outfit',
                name: '现代冲锋衣（已换下）',
                icon: 12,
                count: 1,
                desc: '青黑拼色 · 背包换穿保留衣裤属性',
              },
        ]
      : []),
    {
      name: '月光草',
      icon: 7,
      count: facts.items.herb,
      desc: `药园 · 炼药、强化双刃或卖${SELL_PRICES.herb}金`,
    },
    {
      name: '史莱姆凝胶',
      icon: 8,
      count: facts.items.gel,
      desc: `史莱姆或分解长枪 · 强化、修锚或卖${SELL_PRICES.gel}金`,
    },
    {
      name: '哥布林耳',
      icon: 9,
      count: facts.items.ear,
      desc: earDescription(facts),
    },
    {
      category: 3,
      action: 'read',
      name: '旧卷轴',
      icon: 10,
      count: facts.items.scroll,
      desc: '按 R 阅读 · 第 0 笔的线索',
    },
    { category: 3, name: '哥布林王冠', icon: 14, count: facts.items.crown, desc: '任务凭证 · 不可消耗' },
  ];
  const summary = equipmentSummary(facts, p.level);
  const grid: NonNullable<InventoryView['grid']>[number][] = [];
  const add = (cell: (typeof grid)[number]) => {
    if (cell.count > 0 && (!facts.filter || facts.filter === cell.category)) grid.push(cell);
  };
  for (const gear of [facts.current, ...(facts.choices ?? [])]) {
    if (gear?.owned)
      add({
        ...gear,
        gear,
        category: 1,
        count: 1,
        equipped: gear === facts.current,
        action: gear === facts.current ? undefined : 'weapon',
      });
  }
  if (facts.equipment.sheathed)
    add({
      name: '已卸下的武器',
      icon: 4,
      count: 1,
      category: 1,
      desc: '重新装备后可切换其他武器',
      action: 'toggleWeapon',
    });
  for (const item of summary.equips.slice(1)) {
    if (item.equipped) add({ ...item, category: 1, count: 1 });
  }
  for (const item of allItems) {
    if (item.icon === 1 || item.icon === 3) continue;
    const category =
      item.action === 'outfit' ? 1 : item.action === 'potion' ? 2 : item.category === 3 ? 4 : 3;
    add({ ...item, category, name: item.name.split('（')[0] });
  }
  if (facts.ownsShield) add({
    name:'木盾', icon:5, count:1, category:1, equipped:!!weapon && !!facts.equipment.offhand,
    desc:'单手剑副手。装盾后切换为剑盾动作，双手武器会自动卸盾。格挡与盾反沿用原技能。',
    action:canEquipShield(weapon?.id)?'toggleShield':'shieldUnavailable',
  });
  const wardUnlocked = p.level >= 2;
  const ward = facts.skill('ward');
  const step = facts.skill('step');
  const wardBonus = (0.2 + ward.rank * 0.05).toFixed(2);
  const rankOf = (id: ActiveSkillId): number => facts.skillRank(id);
  // Keep text with the selected skill. Adding or moving a slot must not give
  // another technique's upgrade preview (or an undefined label).
  const hints = {
    ...patternMap(()=>'伤害 +2 · 冷却 −0.2 秒'),
    jump_slash: '落地伤害 +3',
    starlight: rankOf('starlight') === 1 ? '伤害 +3 · 护盾 +1' : '震退伤害 +3',
    gust: '路径伤害 +2', crescent: '伤害 +4 · 范围 +6px',
    parry: '盾反伤害 +4', dodge: '冷却缩短 0.2 秒',
    frost: '伤害 +2 · 冻结 +0.2 秒', stone: '冷却缩短 0.2 秒',
  } satisfies Record<Exclude<ActiveSkillId,'rewrite'|'fire'>,string>;
  const activeRow = (id: Exclude<ActiveSkillId,'rewrite'>, desc: string): InventoryView['skills'][number] => {
    const def = ACTIVE_SKILL_BY_ID[id];
    const slot = facts.skillSlots.indexOf(id);
    const cost = slot >= 0 ? `槽${slot + 1} ${SKILL_SLOT_LABELS[slot]} · ${def.mp} MP` : `未装备 · ${def.mp} MP`;
    return inventorySkillRow(facts.skill(ACTIVE_SKILL_RANK_KEY[id]), def.name, def.icon, cost,
      (id==='jump_slash'||id==='crescent') ? def.unlockHint+' · '+desc : desc, {
      id,
      kind: 'active', upgradeHint:id==='fire' ? `伤害 ${facts.fireballDamage} → ${facts.fireballDamage + 2}` : hints[id],
      equippedSlot: slot,
    });
  };
  const damage = (id: Parameters<typeof strikePower>[0]) => strikePower(id, rankOf(id), p.level, weapon?.atkBonus,facts.growth);
  const skills: InventoryView['skills'] = [
    inventorySkillRow(
      facts.skill('slash'),
      weapon?.family==='bow'?'连射':weapon?.family==='staff'?'横扫':weapon?.family==='fist'?'挑空连拳':weapon?.family === 'spear' ? '基础枪术' : '基础斩击',
      CONTROL_ICONS.attack,
      'J · 3 段连击',
      facts.equipment.sword && weapon
        ? `${weapon.name} · 基础攻击 ${facts.swordDamage} · ${['bow','staff','fist'].includes(weapon.family??'')?weapon.desc:weapon.family === 'spear' ? '两段窄刺，第 3 段横扫' : '第 3 段重击击退'}`
        : facts.equipment.sheathed
          ? '武器已卸下，前往装备页重新装备'
          : '先在格伦处购置学徒短剑（12 金币）',
      { kind: 'basic', equippedSlot: -1, upgradeHint:`攻击 ${facts.swordDamage} → ${facts.swordDamage + 2}` },
    ),
    activeRow(
      'fire',
      facts.fireLearned
        ? `命中 ${facts.fireballDamage} 伤害（每级 +2）· 自动追踪锁定目标 · 冷却 ${facts.skillCooldown('fire').toFixed(1)}s`
        : '未学 · 去星辉魔法塔找露娜（免费）',
    ),
    activeRow(
      'jump_slash',
      `短位移跃斩 · 落地 ${damage('jump_slash')} 伤害 · 击退/踉跄 · 冷却 ${facts.skillCooldown('jump_slash').toFixed(1)}s`,
    ),
    activeRow(
      'starlight',
      `护盾 ${starlightCharges(rankOf('starlight'))} 层挡伤害 · 震退 ${damage('starlight')} 伤害 · 冷却 ${facts.skillCooldown('starlight').toFixed(1)}s`,
    ),
    activeRow(
      'gust',
      `持方向疾冲，静止自动瞄准（无敌）· 路径 ${damage('gust')} 伤害 · 冷却 ${facts.skillCooldown('gust').toFixed(1)}s`,
    ),
    activeRow(
      'crescent',
      `扇形范围 ${crescentRadius(rankOf('crescent'))}px 重斩 · ${damage('crescent')} 伤害 · 冷却 ${facts.skillCooldown('crescent').toFixed(1)}s`,
    ),
    inventorySkillRow(
      ward,
      '星辉余韵',
      5,
      wardUnlocked ? '被动 · 已觉醒' : '觉醒 Lv.2 解锁',
      wardUnlocked ? `防围攻 ${wardBonus}s（每点 +0.05s）` : '觉醒度 Lv.2 解锁（防围攻 0.20s）',
      { kind: 'passive', equippedSlot: -1, upgradeHint:'无敌 +0.25 秒' },
    ),
    inventorySkillRow(
      step,
      '疾风步·轻身',
      11,
      'Shift · 无消耗',
      `移动/疾行 +${Math.round(55 + step.rank * 6)}%（每点 +6%）`,
      { kind: 'passive', equippedSlot: -1, upgradeHint:'疾行 +6%' },
    ),
    activeRow('parry', '短按 0.2 秒挡一次，近身反击 ' + damage('parry') + ' 伤害。长按举盾减伤 65%，松开解除。冷却 2 秒。'),
    activeRow('dodge', '按方向闪避，静止后撤。无敌 0.3 秒，不攻击。冷却 ' + facts.skillCooldown('dodge').toFixed(1) + ' 秒。'),
    activeRow('frost', p.level < 3 ? '角色 Lv.3 解锁 · 冻结周围敌人' :
      `近身群体 ${damage('frost')} 伤害 · 冻结 ${frostDuration(rankOf('frost')).toFixed(1)} 秒 · 首领免冻 · 冷却 ${facts.skillCooldown('frost')} 秒`),
    activeRow('stone', `中距打头 · 落石可踢 · 冷却 ${facts.skillCooldown('stone')}s`),
    ...patternIds.map(id=>activeRow(id,patterns[id].desc+' · '+facts.skillCooldown(id).toFixed(1)+'秒 · '+patterns[id].coat+'+'+patterns[id].legs+'：'+patterns[id].pair)),
  ];
  const readHint =
    facts.panelTab === 0 && facts.items.scroll > 0
      ? facts.touch
        ? '选中旧卷轴后点阅读（无消耗）'
        : '旧卷轴：按 R 展开阅读（第 0 笔的线索 · 无消耗）'
      : facts.panelTab === 0
        ? '行商可买卖药水与素材 · 墨用于落墨定稿与加固墨锚'
        : null;
  return {
    tab: facts.panelTab,
    pending: facts.pending,
    removal: facts.removal,
    power: facts.power,
    kit: facts.kit,
    worn: facts.worn, swap: facts.swap,
    guard: facts.guard,
    attributes:equipmentAttributes(facts.equipment.kit,weapon),
    growth:facts.growth,
    relicSet: facts.relicSet,
    preview: skills[facts.skillSel]?.upgradeHint,
    items: allItems.filter((it) => it.count > 0),
    skills,
    brush:{ learned:facts.rewriteUnlocked, mp:ACTIVE_SKILL_BY_ID.rewrite.mp,
      cooldown:facts.skillCooldown('rewrite'), stroke:stroke && stroke.name+' · '+stroke.hint },
    ...summary,
    grid,
    cursor: Math.min(facts.cursor ?? 0, Math.max(0, grid.length - 1)),
    filter: facts.filter ?? 0,
    current: facts.current,
    choices: facts.choices,
    choice: facts.choice ?? 0,
    offhand: facts.equipment.offhand,
    sheathed: facts.equipment.sheathed,
    weaponBudget: { coin: facts.items.coin, purchase: facts.nextPurchase },
    readHint,
    skillPoints: facts.skillPoints,
    skillSel: facts.skillSel,
    skillMsg: facts.panelMsg,
    touch: facts.touch,
    skillSlots: [...facts.skillSlots],
    hero: {
      exp: p.exp,
      expNext: p.expNext,
      level: p.level,
      hp: Math.ceil(p.hp),
      maxHp: p.maxHp,
      mp: Math.floor(p.mp),
      maxMp: p.maxMp,
      swordDmg: facts.swordDamage,
      fireDmg: facts.fireballDamage satisfies number,
      kills: facts.kills,
      ink: facts.items.ink,
      captured: facts.captured,
      skillPoints: facts.skillPoints,
      outfit: outfitId !== 'civil',
      outfitName: outfitDef.name,
      actor: facts.heroCell,
    },
  };
}
