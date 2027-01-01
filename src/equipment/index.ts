import { weaponBase, canEquipShield,readOffhand,isBrushTone,type BrushTone,readLoadouts, type ActiveSkillId } from '../data';
import { bossKit, work, reforgeChoices } from './workshop';
import {
  clothingBenefits, clothingName, HUNT_START, HUNT_CAPACITY, isHuntWeapon, rollHuntWeapon, type HuntWeapon,
  EMPTY_KIT, forgeQuality, type KitAction, type KitStyle, readKit, DEFAULT_OUTFIT_ID,
  DEFAULT_WEAPON_ID,
  defaultWeaponLevels, isForgeWeapon, type WeaponLevels,
  MAX_REFINE, isWeaponDeed, honorPreview, type Wielded, type WeaponDeed, type WeaponOrigin,
  SPEAR_ROLLS, SPEAR_CAPACITY, weaponFinds, resolveWeaponStats,
  weaponCopies, COPY_START, COPY_CAPACITY, type ForgeTraits, type WeaponCopies, type Kit, type CopyId,
  type WeaponFinds, type SpearRoll,
  WEAPONS,
  isOutfitId,
  isWeaponId,
  type OutfitId,
  type WeaponId,
} from '../data';

export function resolveOutfit(id: unknown, ownsAdventurer: boolean): OutfitId {
  if (id === 'starlight' || (id === 'adventurer' && !ownsAdventurer)) return DEFAULT_OUTFIT_ID;
  return isOutfitId(id) ? id : DEFAULT_OUTFIT_ID;
}

/** Preserve the local family rotation, then expose every other weapon family. */
export function weaponCandidates(current: WeaponId | ''): readonly WeaponId[] {
  const index = WEAPONS.findIndex(w => w.id === current);
  if (index < 0) return WEAPONS.map(w => w.id);
  const family = WEAPONS[index]!.family;
  const rest = [...WEAPONS.slice(index + 1), ...WEAPONS.slice(0, index)];
  // Keep legacy quick-swap order even when new shop weapons are appended.
  const shop = (w:typeof WEAPONS[number]) => w.id!==DEFAULT_WEAPON_ID && !isForgeWeapon(w.id);
  rest.sort((a,b)=>Number(shop(a))-Number(shop(b)));
  return [...rest.filter(w => w.family === family), ...rest.filter(w => w.family !== family)].filter(w=>weaponBase(w.id)===w.id).map(w => w.id);
}
export function nextWeaponId(current: WeaponId | '', option: number): WeaponId {
  const candidates = weaponCandidates(current);
  return candidates[Number.isInteger(option) && option >= 0 ? option % candidates.length : 0] ?? DEFAULT_WEAPON_ID;
}

export type WeaponChangePlan =
  | Readonly<{ kind: 'needsSword' }>
  | Readonly<{ kind: 'unchanged'; id: 'apprentice_sword' }>
  | Readonly<{ kind: 'equip'; id: WeaponId }>
  | Readonly<{ kind: 'buy'; id: Exclude<WeaponId, 'apprentice_sword'> }>;

export function planWeaponChange(input: Readonly<{
  sword: boolean;
  current: WeaponId | '';
  option: number;
  owned: readonly WeaponId[];
}>): WeaponChangePlan {
  return changeTo(input.sword, nextWeaponId(input.current, input.option), input.owned);
}
function changeTo(sword: boolean, next: WeaponId, owned: readonly WeaponId[]): WeaponChangePlan {
  if (!sword) return { kind: 'needsSword' };
  if (owned.includes(next)) return { kind: 'equip', id: next };
  // 初始短剑只经铁匠铺解锁，轮换时不重复购买。
  if (next === 'apprentice_sword') return { kind: 'unchanged', id: next };
  return { kind: 'buy', id: next };
}

export function planOutfitChange(current: OutfitId, ownsAdventurer: boolean): OutfitId | null {
  if (!ownsAdventurer) return null;
  return current === 'civil' ? 'adventurer' : 'civil';
}

export type EquipmentSnapshot = Readonly<{
  equipment: Readonly<{
    sword: boolean;
    offhand?: import('../data').Offhand;
    sheathed?: boolean;
    finds?: WeaponFinds;
    copies?: WeaponCopies;
    kit?: Kit;
    tone?: BrushTone;
    loadouts?: import('../data').Loadouts;
    cloak: boolean;
    amulet: boolean;
    boots: boolean;
    crown: boolean;
    weapon: WeaponId | '';
    outfit: OutfitId;
  }>;
  ownedWeapons: readonly WeaponId[];
  levels: Readonly<WeaponLevels>;
}>;

type WeaponTrade = Pick<EquipmentSnapshot, 'ownedWeapons' | 'levels'> & Readonly<{ equip?: WeaponId; duplicate?: CopyId; traits?: ForgeTraits }>;

// The existing combat and quote APIs consume the equipped rank (plain spear when unequipped).
function spearRank(finds: WeaponFinds, serial?: number) {
  return serial === undefined ? finds.baseRank ?? 0 : finds.instances?.find(i => i.serial === serial)?.rank ?? 0;
}

function snapshot({ equipment, ownedWeapons, levels }: EquipmentSnapshot): EquipmentSnapshot {
  const { finds: raw, copies: saved, kit: rawKit, loadouts:rawSets, tone, offhand, ...base } = equipment;
  const kit = readKit(rawKit);
  const copies = weaponCopies(saved, ownedWeapons, base.weapon);
  if (copies) {
    const selected = copies.items.find(i => i.serial === copies.selected);
    levels = { ...levels, ...copies.base, ...(selected && !isHuntWeapon(selected.id) ? { [selected.id]: selected.rank } : {}) };
  }
  let finds = ownedWeapons.includes('traveler_spear') ? weaponFinds(raw, base.weapon) : undefined;
  if (finds && !finds.instances) {
    let serial = 0;
    const instances = finds.rolls.map(roll => ({ roll, serial: roll === 'fang' ? SPEAR_CAPACITY + 1 : ++serial }));
    const selectedSerial = instances.find(i => i.roll === finds?.selected)?.serial;
    finds = weaponFinds({ instances, selectedSerial }, base.weapon);
  }
  if (finds?.instances && finds.baseRank === undefined) {
    const rank = levels.traveler_spear;
    finds = weaponFinds({ ...finds, baseRank: rank, instances: finds.instances.map(i => ({ ...i, rank })) }, base.weapon);
  }
  if (finds) levels = { ...levels, traveler_spear: spearRank(finds, finds.selectedSerial) };
  const loadouts=readLoadouts(rawSets,ownedWeapons,{kit,copies,finds});
  const sets=loadouts?{loadouts}:{};
  return Object.freeze({
    equipment: Object.freeze({ ...base, ...readOffhand(base.weapon,offhand), ...(isBrushTone(tone)?{tone}:{}), ...sets, ...(kit ? {kit} : {}), ...(copies ? {copies} : {}), ...(finds ? { finds } : {}) }),
    ownedWeapons: Object.freeze([...ownedWeapons]),
    levels: Object.freeze({ ...levels }),
  });
}

function startingGear(): EquipmentSnapshot {
  return snapshot({
    equipment: {
      sword: false, cloak: false, amulet: false, boots: false, crown: false,
      weapon: '', outfit: DEFAULT_OUTFIT_ID,
    },
    ownedWeapons: [],
    levels: defaultWeaponLevels(),
  });
}

export function createEquipment() {
  let state = startingGear();
  const lives = new Map<number, symbol>();
  function weaponItem(serial: number) {
    const { copies, finds } = state.equipment;
    return copies?.items.find(i => i.serial === serial) ?? finds?.instances?.find(i => i.serial === serial);
  }
  function wielded(): Wielded | undefined {
    const { weapon: id, sheathed, copies, finds } = state.equipment;
    const serial = copies?.selected ?? finds?.selectedSerial;
    if (!id || sheathed || !serial) return;
    const item = weaponItem(serial);
    if (!item) return;
    const life = lives.get(serial) ?? Symbol();
    lives.set(serial, life);
    return Object.freeze({ id, serial, life, rank: item.rank ?? 0, deed: item.deed });
  }
  function awardWeapon(origin: Wielded, deed: WeaponDeed) {
    const current = wielded();
    if (!current || current.life !== origin.life || current.rank !== MAX_REFINE || origin.rank !== MAX_REFINE ||
        current.deed || !isWeaponDeed(current.id, deed)) return false;
    const { copies, finds } = state.equipment;
    const mark = <T extends { serial: number }>(item: T) => item.serial === current.serial ? { ...item, deed } : item;
    if (copies?.selected === current.serial) equip({ copies: { ...copies, items: copies.items.map(mark) } });
    else if (finds?.instances) equip({ finds: { ...finds, instances: finds.instances.map(mark) } });
    else return false;
    state = snapshot(state);
    return true;
  }
  let selected=0;
  let pending:{before:EquipmentSnapshot; action:KitAction}|undefined;
  const pendingWork=()=>pending?.before===state?pending.action:undefined;
  function setLoadout(key:'A'|'B',skills:readonly ActiveSkillId[]){
    const e=state.equipment;
    if(!e.weapon||e.sheathed)return false;
    const serial=e.copies?.selected??e.finds?.selectedSerial;
    const base=serial===undefined&&isHuntWeapon(e.weapon);
    const item={offhand:e.offhand,tone:e.tone??'neutral',weapon:e.weapon,...(base?{base:true as const}:{}),serial,skills,armor:e.kit?.armor,ring:e.kit?.ring};
    const loadouts=readLoadouts({...e.loadouts,[key]:item},state.ownedWeapons,e);
    if(!loadouts?.[key])return false;
    equip({loadouts});return true;
  }
  function useLoadout(key:'A'|'B'){
    const e=state.equipment,plan=e.loadouts?.[key];
    if(!plan)return false;
    const {weapon,serial,armor,ring}=plan;
    const selected=weapon==='traveler_spear'?serial:undefined;
    const finds=e.finds&&{...e.finds,selectedSerial:selected,selected:e.finds.instances?.find(i=>i.serial===selected)?.roll};
    const copies=e.copies&&{...e.copies,selected:weapon==='traveler_spear'?undefined:serial};
    const kit=e.kit&&{...e.kit,armor,ring};
    state=snapshot({...state,equipment:{...e,offhand:plan.offhand,tone:plan.tone??'neutral',weapon,sheathed:false,kit,finds,copies}});
    return true;
  }
  function workOnKit(action:KitAction|import('../data').ClothingPattern,draw:()=>number){
    const before=state,slot=selected;
    const update=work(before.equipment,slot,action,draw);
    if(typeof update==='string')return update;
    if(state!==before||selected!==slot)return '装备状态已变化';
    const {copies,finds}=before.equipment;
    state=snapshot({...before,equipment:{...before.equipment,kit:update.bag,
      copies:update.copies??copies,finds:update.finds??finds}});
    if(update.select!==undefined)selected=update.select;
    pending=undefined;
    return '';
  }
  function collectKit(style:KitStyle,draw:()=>number){
    const {bag,item,gain}=bossKit(state.equipment.kit,style,draw);
    state=snapshot({...state,equipment:{...state.equipment,kit:bag}});
    return (item?forgeQuality(item.traits)+clothingName(style):'衣裤栏已满')+' · 印记+'+gain;
  }

  function equip(fields: Partial<EquipmentSnapshot['equipment']>) {
    state = Object.freeze({ ...state, equipment: Object.freeze({ ...state.equipment, ...fields }) });
  }

  function grantWeapon(id: WeaponId = DEFAULT_WEAPON_ID, select = true) {
    if (!isWeaponId(id)) return false;
    const { equipment, ownedWeapons } = state;
    state = snapshot({
      ...state,
      equipment: { ...equipment, sword: true, weapon: select ? id : equipment.weapon },
      ownedWeapons: ownedWeapons.includes(id) ? ownedWeapons : [...ownedWeapons, id],
    });
    return true;
  }

  // Preview belongs to this gear snapshot. A load, pickup or swap invalidates it.
  let removal: { before: EquipmentSnapshot; serial: number } | undefined;
  function pendingRemoval() {
    return removal?.before === state ? removal.serial : undefined;
  }
  function isLocked(serial?: number) {
    const { copies, finds } = state.equipment;
    return !!(copies?.items.find(i => i.serial === serial)?.locked ||
      finds?.instances?.find(i => i.serial === serial)?.locked);
  }
  function setLocked(serial: number, locked: boolean) {
    const equipment = state.equipment;
    const { copies, finds } = equipment;
    if (isLocked(serial) === locked) return false;
    const change = <T extends { serial: number }>(item: T) =>
      item.serial === serial ? { ...item, locked: locked ? true as const : undefined } : item;
    if (copies?.items.some(i => i.serial === serial)) {
      state = snapshot({ ...state, equipment: { ...equipment, copies: { ...copies, items: copies.items.map(change) } } });
    } else if (finds?.instances?.some(i => i.serial === serial && i.roll !== 'fang')) {
      state = snapshot({ ...state, equipment: { ...equipment, finds: { ...finds, instances: finds.instances.map(change) } } });
    } else return false;
    removal = undefined;
    return true;
  }
  function requestRemoval(serial: number) {
    if (isLocked(serial)) return false;
    removal = undefined;
    const { finds, sheathed, copies } = state.equipment;
    if (!sheathed && copies?.selected !== serial && copies?.items.some(i => i.serial === serial)) {
      removal = { before: state, serial };
      return true;
    }
    if (sheathed || !finds || finds.selectedSerial === serial ||
        !finds.instances?.some(i => i.serial === serial && i.roll !== 'fang')) return false;
    removal = { before: state, serial };
    return true;
  }
  function confirmRemoval(serial: number) {
    const target = pendingRemoval();
    removal = undefined;
    const { finds } = state.equipment;
    if (target === undefined || target !== serial) return false;
    lives.delete(serial);
    const { copies } = state.equipment;
    if (copies?.items.some(i => i.serial === serial)) {
      const items = copies.items.filter(i => i.serial !== serial);
      state = snapshot({ ...state, equipment: { ...state.equipment, copies: { ...copies, items } } });
      return true;
    }
    if (!finds?.instances) return false;
    const instances = finds.instances.filter(i => i.serial !== serial);
    state = snapshot({ ...state, equipment: { ...state.equipment, finds: { ...finds, instances } } });
    return true;
  }

  function freeCopySlot() {
    const items = state.equipment.copies?.items ?? [];
    for (let i = COPY_START; i < COPY_START + COPY_CAPACITY; i++)
      if (!items.some(item => item.serial === i)) return i;
    return undefined;
  }

  // Six hunting slots and one extra boss-only slot. Do not consume a roll on overflow.
  function collectHunt(id:HuntWeapon,source:'boss'|'elite',draw:()=>number) {
    const before=state;
    if(!isHuntWeapon(id)||!before.ownedWeapons.includes(DEFAULT_WEAPON_ID))return;
    const {copies}=before.equipment;
    const items=copies?.items??[];
    const limit=HUNT_START+HUNT_CAPACITY+Number(source==='boss');
    let serial=HUNT_START;
    while(serial<limit && items.some(item=>item.serial===serial))serial++;
    if(serial===limit)return;
    const hunt=rollHuntWeapon(source,draw,clothingBenefits(before.equipment.kit).luck);
    if(state!==before)return;
    const {iron_sword,gale_dualblade}=before.levels;
    const ownedWeapons=before.ownedWeapons.includes(id)?before.ownedWeapons:[...before.ownedWeapons,id];
    state=snapshot({...before,ownedWeapons,equipment:{...before.equipment,copies:{
      base:copies?.base??{iron_sword,gale_dualblade},selected:copies?.selected,
      items:[{id,serial,hunt,origin:source,rank:0},...items],
    }}});
    return state.equipment.copies?.items.find(item=>item.serial===serial);
  }

  function freeSpearSlot() {
    const items = state.equipment.finds?.instances ?? [];
    for (let i = 1; i <= SPEAR_CAPACITY; i++) if (!items.some(item => item.serial === i)) return i;
    return undefined;
  }

  // A wind/edge pool can come from the forge or an encounter. Only the caller knows the origin.
  function collectSpear(random: () => number,
    source: 'elite' | 'wind' | 'edge' | 'wolfKing' | 'collection' = 'collection', origin?: WeaponOrigin,
  ) {
    if (!state.ownedWeapons.includes(DEFAULT_WEAPON_ID)) return;
    const { equipment, ownedWeapons } = state;
    const rolls = equipment.finds?.rolls ?? [];
    const firstFang = source === 'wolfKing' && !rolls.includes('fang');
    const instances = equipment.finds?.instances ?? [];
    const serial = firstFang ? SPEAR_CAPACITY + 1 : freeSpearSlot();
    if (!serial) return;
    // Targeted drops keep duplicates and use one roll, like regular elites.
    const pool = SPEAR_ROLLS.filter(r => {
      if ((r.id === 'fang') !== firstFang) return false;
      if (source === 'wind' || source === 'edge') return r.id.startsWith(source);
      return source === 'elite' || !rolls.includes(r.id);
    });
    if (!pool.length) return;
    const hit = pool[Math.floor(random() * pool.length)];
    if (!hit) return;
    state = snapshot({
      ...state,
      ownedWeapons: ownedWeapons.includes('traveler_spear') ? ownedWeapons : [...ownedWeapons, 'traveler_spear'],
      equipment: { ...equipment, finds: { baseRank: state.levels.traveler_spear, ...equipment.finds, rolls: [hit.id, ...rolls], instances: [{ serial, roll: hit.id, ...(origin && { origin }) }, ...instances] } },
    });
    return resolveWeaponStats('traveler_spear', { ...state.levels, traveler_spear: 0 }, hit.id);
  }

  function options() {
    const { weapon, finds } = state.equipment;
    const list: { id: WeaponId; roll?: SpearRoll; serial?: number }[] = [];
    for (const { roll, serial } of finds?.instances ?? []) {
      if (serial !== finds?.selectedSerial) list.push({ id: 'traveler_spear', roll, serial });
    }
    if (finds?.selected) list.push({ id: 'traveler_spear' });
    const copies = state.equipment.copies;
    for (const { id, serial } of copies?.items ?? []) {
      if (serial !== copies?.selected) list.push({ id, serial });
      else list.push({ id });
    }
    for (const id of weaponCandidates(weapon)) list.push({ id });
    if(weapon)for(const {id} of WEAPONS)if(id!==weapon&&weaponBase(id)!==id)list.push({id});
    return list;
  }

  function choice(option: number) {
    const list = options();
    return list[Number.isInteger(option) && option >= 0 ? option % list.length : 0]!;
  }

  function cycleWeapon(option: number) {
    const { sword, finds } = state.equipment;
    const { id, serial } = choice(option);
    const plan = changeTo(sword, id, state.ownedWeapons);
    if (plan.kind === 'equip') state = snapshot({
      ...state, equipment: { ...state.equipment, weapon: plan.id, sheathed: false,
        ...(finds ? { finds: { ...finds, selectedSerial: serial } } : {}),
        ...(state.equipment.copies ? {copies: {...state.equipment.copies, selected: serial}} : {}) },
    });
    return plan;
  }

  function cycleOutfit(ownsAdventurer: boolean) {
    const owns = state.equipment.cloak || ownsAdventurer;
    const outfit = planOutfitChange(resolveOutfit(state.equipment.outfit, owns), owns);
    if (outfit) equip({ outfit });
    return outfit;
  }

  function prepare({ ownedWeapons, levels, equip: selected, duplicate, traits }: WeaponTrade) {
    const before = state;
    const { finds } = before.equipment;
    const rank = levels.traveler_spear;
    let equipment = before.equipment;
    if (finds?.instances && rank !== before.levels.traveler_spear) {
      const serial = finds.selectedSerial;
      equipment = { ...equipment, finds: serial === undefined ? { ...finds, baseRank: rank } : {
        ...finds, instances: finds.instances.map(i => i.serial === serial ? { ...i, rank } : i),
      } };
    }
    const slot = freeCopySlot();
    const copies = before.equipment.copies;
    if (duplicate && slot) {
      const { iron_sword, gale_dualblade } = before.levels;
      equipment = { ...equipment, copies: {
        base: copies?.base ?? {iron_sword, gale_dualblade},
        items: [{id:duplicate, serial:slot, rank:0, traits}, ...(copies?.items ?? [])], selected:slot,
      }};
    } else if (copies && (selected === 'iron_sword' || selected === 'gale_dualblade')) {
      const rank = levels[selected];
      const active = copies.items.find(i => i.serial === copies.selected && i.id === selected);
      equipment = { ...equipment, copies: active
        ? {...copies, items:copies.items.map(i => i === active ? {...i, rank} : i)}
        : {...copies, base:{...copies.base, [selected]:rank}} };
    }
    const after = snapshot({
      equipment: selected ? { ...equipment, weapon: selected } : equipment,
      ownedWeapons,
      levels,
    });
    const owned = new Set(after.ownedWeapons);
    const allowed =
      (!duplicate || (!!slot && duplicate === selected && before.ownedWeapons.includes(duplicate) &&
        (duplicate === 'iron_sword' || duplicate === 'gale_dualblade'))) &&
      owned.size === after.ownedWeapons.length &&
      after.ownedWeapons.every(isWeaponId) &&
      before.ownedWeapons.every((id) => owned.has(id)) &&
      (selected === undefined || owned.has(selected)) &&
      WEAPONS.every(({ id }) => {
        if (!isForgeWeapon(id)) return true;
        const rank = levels[id];
        return Number.isInteger(rank) && rank >= 0 && rank <= MAX_REFINE && (!rank || owned.has(id));
      });
    const valid = () => state === before && allowed;
    return Object.freeze({
      valid,
      apply() {
        if (!valid()) throw new Error('Invalid weapon trade');
        state = after;
      },
      rollback() {
        if (state === after) state = before;
      },
    });
  }

  return Object.freeze({
    read: () => state,
    wielded, awardWeapon,
    honor(serial?: number) {
      const item = serial && weaponItem(serial);
      if (item) return honorPreview('id' in item ? item.id : 'traveler_spear', item.rank ?? 0, item.deed, item.origin);
    },
    reset() { lives.clear(); state = startingGear(); selected=0; pending=undefined; },
    collectKit, workOnKit,
    setLoadout,useLoadout,
    setBrushTone(tone:BrushTone){
      if(!isBrushTone(tone))return false;
      equip({tone});return true;
    },
    kitView: (gel:number)=>({reforge:reforgeChoices(state.equipment,selected),tone:state.equipment.tone,loadouts:state.equipment.loadouts,bag:state.equipment.kit??EMPTY_KIT,selected,gel,pending:pendingWork()}),
    selectKit(slot:number){selected=slot;pending=undefined;},
    previewWork(action:KitAction){ pending={before:state,action}; },
    pendingWork,
    cancelWork(){pending=undefined;},
    restore(value: EquipmentSnapshot) { lives.clear(); state = snapshot(value); selected=0; pending=undefined; },
    grantWeapon,
    collectSpear, collectHunt,
    isLocked, setLocked, requestRemoval, pendingRemoval, confirmRemoval,
    cancelRemoval() { removal = undefined; },
    copySlot: freeCopySlot,
    spearFull: () => !freeSpearSlot(),
    optionSerial: (option: number) => choice(option).serial,
    optionCount: () => options().length,
    preview(option: number) {
      const { id, roll, serial } = choice(option);
      const finds = state.equipment.finds;
      const copies = state.equipment.copies;
      if (copies && isHuntWeapon(id))
        return resolveWeaponStats(id,state.levels,undefined,copies.items.find(i=>i.serial===serial));
      if (copies && (id === 'iron_sword' || id === 'gale_dualblade')) {
        const copy = copies.items.find(i => i.serial === serial);
        return resolveWeaponStats(id, {...state.levels, [id]:copy?.rank ?? copies.base[id]}, undefined, copy);
      }
      const levels = id === 'traveler_spear' && finds
        ? { ...state.levels, traveler_spear: spearRank(finds, serial) } : state.levels;
      return resolveWeaponStats(id, levels, roll);
    },
    grantCloak() { equip({ cloak: true, outfit: 'adventurer' }); },
    grantAccessory(id: 'amulet' | 'boots') {
      if (id === 'amulet') equip({ amulet: true });
      if (id === 'boots') equip({ boots: true });
    },
    toggleShield() {
      const {weapon,sheathed,offhand}=state.equipment;
      if(sheathed || !canEquipShield(weapon) || !weapon || !state.ownedWeapons.includes(weapon))return false;
      state=snapshot({...state,equipment:{...state.equipment,offhand:offhand?undefined:'wood_shield'}});
      return true;
    },
    toggleWeapon() {
      if (!state.equipment.weapon || !state.ownedWeapons.includes(state.equipment.weapon)) return false;
      equip({ sheathed: !state.equipment.sheathed });
      return true;
    },
    cycleWeapon,
    cycleOutfit,
    prepare,
  });
}
