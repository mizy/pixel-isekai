import {blades} from './chapter-one';
import { HUNT_CAPACITY, readHuntRoll, type HuntRoll } from './hunt';
import { freezeData } from '../schemas/catalog';
/**
 * 武器表（v1.6）：玩家已装备/持有的武器决定普攻 3 段连击的数值、速度、范围、击退与特效颜色。
 * 只描述数据，不持有状态；持有/装备状态存于 Game（并进入存档 v5 的 ownedWeapons / equipment.weapon）。
 */
export type WeaponFamily = 'sword' | 'spear' | 'fist' | 'staff' | 'bow';
export type WeaponStage = Readonly<{
  dur: number; hitAt: number; reach: number; dmg: number; kb: number; heavy: boolean;
  dot: number; sweep: number; lunge: number; thrustWidth?: number;
}>;
const swordStages: readonly WeaponStage[] = Object.freeze([
  Object.freeze({ dur: 0.34, hitAt: 0.1, reach: 1.0, dmg: 1.0, kb: 5, heavy: false, dot: 0.05, sweep: 1.9, lunge: 4 }),
  Object.freeze({ dur: 0.36, hitAt: 0.11, reach: 1.06, dmg: 1.15, kb: 6, heavy: false, dot: -0.15, sweep: 2.5, lunge: 6 }),
  Object.freeze({ dur: 0.52, hitAt: 0.17, reach: 1.24, dmg: 1.7, kb: 15, heavy: true, dot: -0.5, sweep: 3.6, lunge: 10 }),
]);
const spearStages: readonly WeaponStage[] = Object.freeze([
  Object.freeze({ dur: 0.42, hitAt: 0.14, reach: 1.90, dmg: 0.92, kb: 3, heavy: false, dot: 0, sweep: 0.30, lunge: 3, thrustWidth: 8 }),
  Object.freeze({ dur: 0.45, hitAt: 0.16, reach: 2.00, dmg: 1.06, kb: 4, heavy: false, dot: 0, sweep: 0.34, lunge: 4, thrustWidth: 9 }),
  Object.freeze({ dur: 0.64, hitAt: 0.24, reach: 1.18, dmg: 1.42, kb: 13, heavy: true, dot: -0.32, sweep: 2.7, lunge: 5 }),
]);
const fists = freezeData(swordStages.map((s,i)=>({...s, reach: i===2 ? .78 : .72, kb:i===2?5:0,
  dot:.18, sweep:1.6, lunge:3, hitAt:i===2?.13:.07, dur:i===2?.54:.27})));
const staff = freezeData(swordStages.map(s=>({...s, reach:1.58, dot:-.52, sweep:4.24, lunge:2})));
const bow = freezeData(swordStages.map(s=>({...s,lunge:0,kb:0,hitAt:.18})));
export function weaponStage(weapon: Pick<WeaponDef, 'family'> | null | undefined, index: number): WeaponStage {
  const stages = weapon?.family === 'spear' ? spearStages : weapon?.family === 'fist' ? fists :
    weapon?.family === 'staff' ? staff : weapon?.family === 'bow' ? bow : swordStages;
  return stages[index] ?? stages[0]!;
}

export type BrushStroke = Readonly<{
  name: string;
  hint: string;
  color: string;
} & ({ kind: 'line'; extension: number } | { kind: 'circle' } | { kind: 'lift' } | {kind:'sweep';extension:number} | {kind:'feather';speed:number})>;

interface WeaponSpec {
  readonly honor?:readonly [string,string];
  readonly traits?: ForgeTraits;
  readonly hunt?: HuntRoll;
  readonly huntRank?: number;
  readonly stroke?: BrushStroke;
  readonly id: string;
  readonly family: WeaponFamily;
  readonly grip?: 'single'|'paired';
  readonly swordStyle?: 'crescent';
  readonly name: string;
  /** 行囊/图标表索引（assets/ui/icons.png，16×16/格） */
  readonly icon: number;
  /** 购置价（金币）；学徒短剑由格伦的铁匠铺剧情购置 */
  readonly price: number;
  /** 基础攻击加成（计入普攻基础伤害） */
  readonly atkBonus: number;
  /** 攻击速度倍率：>1 更快（缩短每段前摇/后摇与连段输入间隔） */
  readonly speed: number;
  /** 3 段连击的伤害倍率（每段乘普攻基础伤害） */
  readonly comboScale: readonly [number, number, number];
  /** 每段攻击范围倍率（前两段基准 36px，收招 44px） */
  readonly reach: number;
  /** 武器族实际扇形阈值的兼容投影，长枪前两段使用刺宽 */
  readonly arcDot: readonly [number, number, number];
  /** 每段击退倍率 */
  readonly knockback: number;
  /** 每段额外顿帧（秒）；负值为更轻快 */
  readonly stagger: number;
  /** 基础暴击率（0..1） */
  readonly crit: number;
  /** 剑光/特效主色与高光色 */
  readonly color: string;
  readonly accent: string;
  readonly desc: string;
}

function arcDots(stages: readonly WeaponStage[]): WeaponSpec['arcDot'] {
  return Object.freeze([stages[0]!.dot, stages[1]!.dot, stages[2]!.dot] as const);
}

const huntFamilies = freezeData({
  fist: { effect:'follow', label:'追拳 · 第二击追加 4 伤害', honor:['惊雷','#d6a1ff'] },
  staff: { effect:'spin', label:'旋风 · 第三击环扫四周', honor:['回澜','#77cdff'] },
  bow: { effect:'split', label:'分羽 · 第三击两侧各加半伤箭', honor:['落星','#ffe98b'] },
} as const);
type HuntFamily = keyof typeof huntFamilies;
type CatalogRow = WeaponSpec & (
  | {readonly family:HuntFamily}
  | {readonly family:Exclude<WeaponFamily,HuntFamily>;readonly honor?:never}
);

const catalog = freezeData([
  {
    id: 'apprentice_sword', grip:'single',
    family: 'sword',
    name: '学徒短剑',
    icon: 4,
    price: 12,
    atkBonus: 2,
    speed: 1,
    comboScale: [1, 1.15, 1.65],
    reach: 1,
    arcDot: arcDots(swordStages),
    knockback: 1,
    stagger: 0,
    crit: 0.1,
    color: '#dffcff',
    accent: '#7fe7ff',
    desc: '裂痕短剑 · 均衡 3 段连击，第 3 段收招重击',
  },
  {
    id: 'iron_sword', grip:'single', swordStyle:'crescent',
    family: 'sword',
    name: '铁剑',
    icon: 4,
    price: 30,
    atkBonus: 5,
    speed: 0.86,
    comboScale: [1.1, 1.25, 1.9],
    reach: 1.08,
    arcDot: arcDots(swordStages),
    knockback: 1.4,
    stagger: 0.012,
    crit: 0.12,
    color: '#ffe7b0',
    accent: '#ff9d4a',
    desc: '重刃 · 攻速较慢，攻击 +5，第 3 段击退与顿帧更重',
  },
  {
    id: 'gale_dualblade', grip:'paired',
    family: 'sword',
    name: '疾风双刃',
    stroke: { kind: 'circle', name: '泼彩', hint: '第三击环斩四周', color: '#ff99dd' },
    icon: 4,
    price: 24,
    atkBonus: 3,
    speed: 1.28,
    comboScale: [0.92, 1.08, 1.45],
    reach: 0.95,
    arcDot: arcDots(swordStages),
    knockback: 0.75,
    stagger: -0.006,
    crit: 0.22,
    color: '#dcffd4',
    accent: '#9af0a0',
    desc: '双持短剑 · 攻速快、暴击高，适合快速接连段',
  },
  {
    id: 'traveler_spear',
    family: 'spear',
    name: '旅者长枪',
    stroke: { kind: 'line', name: '勾线', hint: '前两刺延长 18 像素', extension: 18, color: '#83f6ff' },
    icon: 4,
    price: 18,
    atkBonus: 2,
    speed: 1,
    comboScale: [1, 1, 1.35],
    reach: 1,
    arcDot: arcDots(spearStages),
    knockback: 1,
    stagger: 0,
    crit: 0.1,
    color: '#d7efb0',
    accent: '#8ee5d2',
    desc: '双手长枪 · 两次远距窄刺，第三段横扫；贴身侧面不如剑灵活',
  },
  {
    id:'boxing_gloves', family:'fist', name:'破空拳套', icon:4, price:16, atkBonus:1, speed:1.15,
    stroke:{kind:'lift',name:'浮墨',hint:'第二拳提前挑飞普通敌人',color:'#ffab7e'},
    comboScale:[.76,.76,.87], reach:1, arcDot:arcDots(fists), knockback:1, stagger:0, crit:.08,
    color:'#ff9164',accent:'#ffe2a3',desc:'两拳硬直，第三拳挑飞普通敌人，可接技能',
  },
  {
    id:'oak_staff', family:'staff', name:'青橡长棍',icon:4,price:18,atkBonus:2,speed:.87,
    stroke:{kind:'sweep',name:'长锋',hint:'第三扫延长 12 像素',extension:12,color:'#abffd5'},
    comboScale:[.9,.9,.9],reach:1,arcDot:arcDots(staff),knockback:1,stagger:0,crit:.07,
    color:'#8ae4ac',accent:'#fff7ad',desc:'双手长棍 · 大范围横扫，适合同时击退多名敌人',
  },
  {
    id:'hunting_bow',family:'bow',name:'林猎弓',icon:4,price:20,atkBonus:1,speed:.89,
    stroke:{kind:'feather',name:'疾羽',hint:'箭速与射程提高 25%',speed:350,color:'#ffef91'},
    comboScale:[.94,.94,.89],reach:1,arcDot:arcDots(bow),knockback:0,stagger:0,crit:.12,
    color:'#ffc980',accent:'#fff2b4',desc:'直射 168 像素，首个目标或墙壁挡箭',
  },
  {
    id:'reed_shortbow',family:'bow',name:'芦羽短弓',icon:25,price:20,atkBonus:1,speed:1.02,
    stroke:{kind:'feather',name:'疾羽',hint:'箭速与射程提高 25%',speed:350,color:'#aaf4d6'},
    comboScale:[.86,.86,.80],reach:1,arcDot:arcDots(bow),knockback:0,stagger:0,crit:.10,
    honor:['归羽','#aaf4d6'],
    color:'#debc85',accent:'#aaf4d6',desc:'短收势 · 出箭更快、单发和终段伤害较低；购装或普通精英猎装掉落',
  },
] as const satisfies readonly CatalogRow[]);
type OriginalWeapon=typeof catalog[number]['id'];
export type WeaponId = OriginalWeapon | typeof blades[number]['id'];
export function weaponBase(id:WeaponId):OriginalWeapon {
  return blades.find(w=>w.id===id)?.base??id as OriginalWeapon;
}
export interface WeaponDef extends WeaponSpec { readonly id: WeaponId }
export const WEAPONS: readonly WeaponDef[] = freezeData([...catalog,...blades.map(({id,name,base})=>{
  const source=catalog.find(w=>w.id===base)!;
  return {...source,id,name};
})]);
if (new Set(WEAPONS.map(w=>w.id)).size !== WEAPONS.length) throw new Error('Duplicate weapon ID');

export const WEAPON_BY_ID: Readonly<Record<WeaponId, WeaponDef>> = Object.freeze(Object.fromEntries(
  WEAPONS.map((w) => [w.id, w]),
) as Record<WeaponId, WeaponDef>);

export const DEFAULT_WEAPON_ID: WeaponId = 'apprentice_sword';

export function isWeaponId(v: unknown): v is WeaponId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(WEAPON_BY_ID, v);
}

// Only these grips leave the other hand free. Dual blades also use the sword family.
export type Offhand = 'wood_shield';
export function canEquipShield(id: unknown) {
  return isWeaponId(id) && WEAPON_BY_ID[id].grip==='single';
}
export function readOffhand(id: unknown, raw: unknown): { offhand?: Offhand } {
  return canEquipShield(id) && raw === 'wood_shield' ? { offhand: raw } : {};
}

export function weaponFamily(id:unknown) {
  return isWeaponId(id) ? WEAPON_BY_ID[id].family : undefined;
}

type Hunter = Extract<typeof catalog[number],{family:HuntFamily}>;
export type HuntWeapon = Hunter['id'];
const hunters = catalog.filter((w):w is Hunter=>Object.hasOwn(huntFamilies,w.family));
export const HUNT_WEAPONS = Object.freeze(hunters.map(w=>w.id));
export function isHuntWeapon(id:unknown):id is HuntWeapon {
  return HUNT_WEAPONS.some(key=>key===id);
}
const profiles = Object.freeze(Object.fromEntries(
  hunters.map(w=>[w.id,huntFamilies[w.family]]),
) as Record<HuntWeapon,typeof huntFamilies[HuntFamily]>);
export const HUNT_PERK = Object.freeze(Object.fromEntries(hunters.map(w=>[w.id,profiles[w.id].label])) as Record<HuntWeapon,string>);
export function huntEffect(id:unknown) {
  return isHuntWeapon(id) ? profiles[id].effect : undefined;
}
export function huntHonor(id:HuntWeapon) {
  return WEAPON_BY_ID[id].honor ?? profiles[id].honor;
}

// Keep the original fist/staff/bow thirds and RNG stream. Only subdivide the chosen third.
const pools = freezeData(Object.keys(huntFamilies).map(family=>hunters.filter(w=>w.family===family).map(w=>w.id)));
export function pickHuntWeapon(roll:number):HuntWeapon {
  if (!(roll>=0 && roll<1)) throw new RangeError('Invalid hunt draw');
  const scaled=roll*pools.length, bucket=Math.floor(scaled);
  const pool=pools[bucket]!;
  return pool[Math.floor((scaled-bucket)*pool.length)]!;
}

export type ForgeWeapon = 'iron_sword' | 'gale_dualblade' | 'traveler_spear';
export function isForgeWeapon(id:WeaponId):id is ForgeWeapon {
  return id==='iron_sword'||id==='gale_dualblade'||id==='traveler_spear';
}
export type WeaponLevels = Record<ForgeWeapon, number>;
export const MAX_REFINE = 2;
export const FORGE_WEAPON_IDS = Object.freeze(WEAPONS.map(w => w.id).filter(isForgeWeapon));
export function defaultWeaponLevels(): WeaponLevels {
  return Object.fromEntries(FORGE_WEAPON_IDS.map(id => [id, 0])) as WeaponLevels;
}

// Affixes describe stats. Slot identity is independent of the affix.
export const SPEAR_ROLLS = freezeData([
  { id: 'edge1', label: '锋锐Ⅰ', attack: 1, speed: 0 },
  { id: 'edge2', label: '锋锐Ⅱ', attack: 2, speed: 0 },
  { id: 'edge3', label: '锋锐Ⅲ', attack: 3, speed: 0 },
  { id: 'wind1', label: '疾风Ⅰ', attack: 0, speed: 6 },
  { id: 'wind2', label: '疾风Ⅱ', attack: 0, speed: 12 },
  { id: 'fang', label: '狼牙', attack: 2, speed: 0 },
  { id: 'wind3', label: '疾风Ⅲ', attack: 0, speed: 18 },
] as const);
export type SpearRoll = typeof SPEAR_ROLLS[number]['id'];
export const SPEAR_CAPACITY = 6;
// Save one bounded fact. Names, requirements and visual styles are derived locally.
export type WeaponDeed = 'pierce' | 'riposte' | 'finish';
export function isWeaponDeed(id: WeaponId, deed: unknown): deed is WeaponDeed {
  if (id === 'traveler_spear') return deed === 'pierce' || deed === 'riposte';
  return (id === 'iron_sword' || id === 'gale_dualblade' || isHuntWeapon(id)) && deed === 'finish';
}
function readDeed(id: WeaponId, rank: number, deed: unknown) {
  return rank === MAX_REFINE && isWeaponDeed(id, deed) ? { deed } : {};
}
export type WeaponOrigin = 'elite' | 'boss' | 'forge';
function readOrigin(origin: unknown, spear = false): { origin?: WeaponOrigin } {
  return origin === 'elite' || origin === 'boss' || (spear && origin === 'forge') ? { origin } : {};
}
export type SpearInstance = Readonly<{ origin?: WeaponOrigin; deed?: WeaponDeed; serial: number; locked?: true; roll: SpearRoll; rank?: number }>;
export type WeaponFinds = Readonly<{
  rolls: readonly SpearRoll[]; selected?: SpearRoll;
  /** Absent in legacy saves where the family shared one level. */
  baseRank?: number;
  instances?: readonly SpearInstance[]; selectedSerial?: number;
}>;

function validRoll(id: unknown): id is SpearRoll {
  return SPEAR_ROLLS.some(r => r.id === id);
}

export function weaponFinds(raw: unknown, current: WeaponId | ''): WeaponFinds | undefined {
  if (!raw || typeof raw !== 'object') return;
  const { rolls, selected, instances, selectedSerial, baseRank } = raw as Partial<WeaponFinds>;
  if (instances !== undefined) {
    if (!Array.isArray(instances)) return;
    const rankOf = (n: unknown) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= MAX_REFINE ? n : 0;
    const items: SpearInstance[] = [];
    for (const item of instances.slice(0, SPEAR_CAPACITY + 1)) {
      if (!item || !validRoll(item.roll) || !Number.isInteger(item.serial)) continue;
      const { serial, roll } = item;
      if (roll === 'fang' ? serial !== SPEAR_CAPACITY + 1 : serial < 1 || serial > SPEAR_CAPACITY) continue;
      const rank = baseRank === undefined ? 0 : rankOf(item.rank);
      if (!items.some(i => i.serial === serial)) items.push(Object.freeze({ serial, roll, ...readOrigin(item.origin, true), ...readDeed('traveler_spear', rank, item.deed), ...(item.locked === true ? {locked:true as const} : {}), ...(rank ? { rank } : {}) }));
    }
    if (!items.length) return;
    const worn = current === 'traveler_spear' && items.find(i => i.serial === selectedSerial);
    return Object.freeze({
      ...(baseRank === undefined ? {} : { baseRank: rankOf(baseRank) }),
      instances: Object.freeze(items), rolls: Object.freeze(items.map(i => i.roll)),
      ...(worn ? { selectedSerial: worn.serial, selected: worn.roll } : {}),
    });
  }
  // Legacy saves stored a unique set. Duplicated legacy strings are not extra loot.
  if (!Array.isArray(rolls)) return;
  const valid = [...new Set<SpearRoll>(rolls.slice(0, SPEAR_ROLLS.length).filter(validRoll))];
  if (!valid.length) return;
  return Object.freeze({
    rolls: Object.freeze(valid),
    ...(current === 'traveler_spear' && selected && valid.includes(selected) ? { selected } : {}),
  });
}

export function resolveWeaponStats(id: WeaponId, levels: WeaponLevels, roll?: SpearRoll, copy?: WeaponCopy): WeaponDef {
  if (copy?.hunt && id===copy.id && isHuntWeapon(id)) {
    const base=WEAPON_BY_ID[id], hunt=copy.hunt;
    const huntRank=Number.isInteger(copy.rank)&&copy.rank>=0&&copy.rank<=MAX_REFINE?copy.rank:0;
    return {...base,hunt,huntRank,atkBonus:base.atkBonus+hunt.attack+huntRank,
      crit:(Math.round(base.crit*100)+hunt.critical)/100,
      speed:(Math.round(base.speed*100)+hunt.haste)/100};
  }
  if (copy?.traits && id === copy.id) {
    const plain = resolveWeaponStats(id, levels);
    const {attack, haste, critical} = copy.traits;
    return { ...plain, traits: copy.traits, atkBonus: plain.atkBonus + attack,
      speed: (Math.round(plain.speed * 100) + haste) / 100,
      crit: (Math.round(plain.crit * 100) + critical) / 100 };
  }
  if (id === 'traveler_spear' && roll) {
    const mod = SPEAR_ROLLS.find(r => r.id === roll);
    if (mod) {
      const plain = resolveWeaponStats(id, levels);
      if (mod.id === 'fang') return { ...plain, name: '狼牙·' + plain.name,
        atkBonus: plain.atkBonus + mod.attack, reach: 1.25, color: '#b1eaff',
        desc: '狼王遗珍 · 攻击 +2，攻击距离 +25%' };
      return { ...plain, name: mod.label + '·' + plain.name,
        atkBonus: plain.atkBonus + mod.attack, speed: (100 + mod.speed) / 100 };
    }
  }
  const base = WEAPON_BY_ID[id];
  if (!isForgeWeapon(id) || !levels[id]) return base;
  const level = levels[id];
  return {
    ...base,
    name: `${base.name} +${level}`,
    atkBonus: base.atkBonus + (id === 'iron_sword' ? 2 * level : id === 'traveler_spear' ? level : 0),
    crit: base.crit + (id === 'gale_dualblade' ? 0.08 * level : 0),
  };
}

// Keep old spear slot numbers and the unique fang slot stable in saves and confirmations.
export const COPY_CAPACITY = 6;
export const COPY_START = SPEAR_CAPACITY + 2;
export type CopyId = Exclude<ForgeWeapon, 'traveler_spear'>;
// Save concrete bonuses, never a roll index: changing future odds cannot reroll an old weapon.
export type ForgeTraits = Readonly<{ attack: number; haste: number; critical: number }>;
export const FORGE_ODDS = Object.freeze({普通:10, 精良:50, 稀有:30, 史诗:9, 传奇:1});
const ordinary = Object.freeze({attack:0, haste:0, critical:0});
const legendary = Object.freeze({attack:2, haste:10, critical:6});

export function readTraits(raw: unknown): ForgeTraits | undefined {
  if (!raw || typeof raw !== 'object') return;
  const {attack, haste, critical} = raw as ForgeTraits;
  if (attack === legendary.attack && haste === legendary.haste && critical === legendary.critical) return legendary;
  if (![0,1,2].includes(attack) || ![0,4,8].includes(haste) ||
      ![0,3,6].includes(critical)) return;
  return Object.freeze({attack, haste, critical});
}

// 24 buckets per percentage point keeps all 6, 12 and 8 combinations equiprobable within a tier.
export function forgeTraits(sample: number): ForgeTraits {
  if (!(sample >= 0 && sample < 1)) throw new RangeError('Invalid forge roll');
  const bucket = Math.floor(sample * 2400);
  if (bucket < FORGE_ODDS.普通 * 24) return ordinary;
  if (bucket >= (100 - FORGE_ODDS.传奇) * 24) return legendary;
  const single = bucket < (FORGE_ODDS.普通 + FORGE_ODDS.精良) * 24;
  const triple = bucket >= (100 - FORGE_ODDS.传奇 - FORGE_ODDS.史诗) * 24;
  const mask = triple ? 7 : [1,2,4][bucket % 3]!;
  const active = single || triple ? mask : 7 ^ mask;
  let values = triple ? bucket % 8 : Math.floor(bucket / 3);
  const pick = (bit: number, step: number) => {
    if (!(active & bit)) return 0;
    const value = step * (1 + values % 2);
    values >>= 1;
    return value;
  };
  return Object.freeze({attack:pick(1,1), haste:pick(2,4), critical:pick(4,3)});
}

export function forgeQuality({attack, haste, critical}: ForgeTraits) {
  const count = Number(!!attack) + Number(!!haste) + Number(!!critical);
  if (haste === legendary.haste && attack === legendary.attack && critical === legendary.critical) return '传奇';
  return count === 3 ? '史诗' : count === 2 ? '稀有' : count === 1 ? '精良' : '普通';
}

export const HUNT_START = COPY_START + COPY_CAPACITY;
export type WeaponCopy = Readonly<{ origin?: WeaponOrigin; deed?: WeaponDeed; id: CopyId | HuntWeapon; hunt?:HuntRoll; serial: number; locked?: true; rank: number; traits?: ForgeTraits }>;
export type WeaponCopies = Readonly<{
  items: readonly WeaponCopy[];
  base: Readonly<Record<CopyId, number>>;
  selected?: number;
}>;

export function weaponCopies(raw: unknown, owned: readonly WeaponId[], current: WeaponId | ''): WeaponCopies | undefined {
  if (!raw || typeof raw !== 'object') return;
  const {items, base, selected} = raw as Partial<WeaponCopies>;
  if (!Array.isArray(items) || !base) return;
  const rank = (n: number) => Number.isInteger(n) && n >= 0 && n <= MAX_REFINE ? n : 0;
  const valid: WeaponCopy[] = [];
  for (const entry of items.slice(0, COPY_CAPACITY + HUNT_CAPACITY + 1)) {
    if (!entry) continue;
    const {id, serial} = entry;
    if (isHuntWeapon(id)) {
      const hunt=readHuntRoll(entry.hunt);
      if(!hunt||!owned.includes(id)||!Number.isInteger(serial)||serial<HUNT_START||
        serial>HUNT_START+HUNT_CAPACITY||valid.some(item=>item.serial===serial))continue;
      valid.push(Object.freeze({id,serial,hunt,rank:rank(entry.rank),...readOrigin(entry.origin),...readDeed(id, rank(entry.rank), entry.deed),...(entry.locked===true?{locked:true as const}:{})}));
      continue;
    }
    if ((id !== 'iron_sword' && id !== 'gale_dualblade') || !owned.includes(id) ||
        !Number.isInteger(serial) || serial < COPY_START || serial >= COPY_START + COPY_CAPACITY ||
        valid.some(item => item.serial === serial)) continue;
    const traits = readTraits(entry.traits);
    valid.push(Object.freeze({id, serial, rank: rank(entry.rank), ...readDeed(id, rank(entry.rank), entry.deed), ...(entry.locked === true ? {locked:true as const} : {}), ...(traits ? {traits} : {})}));
  }
  if (!valid.length) return;
  return Object.freeze({
    items: Object.freeze(valid),
    base: Object.freeze({iron_sword: owned.includes('iron_sword') ? rank(base.iron_sword) : 0,
      gale_dualblade: owned.includes('gale_dualblade') ? rank(base.gale_dualblade) : 0}),
    ...(valid.some(i => i.serial === selected && i.id === current) ? {selected} : {}),
  });
}

// Equipping another model of a weapon never changes its pose contract.
export function weaponPose(id:unknown) {
  const def=isWeaponId(id)?WEAPON_BY_ID[id]:undefined;
  return {grip:def?.grip??def?.family,style:def?.swordStyle};
}
