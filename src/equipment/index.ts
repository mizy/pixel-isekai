import {
  DEFAULT_OUTFIT_ID,
  DEFAULT_WEAPON_ID,
  MAX_REFINE,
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

export function nextWeaponId(current: WeaponId | '', alternate: boolean): WeaponId {
  const index = WEAPONS.findIndex((weapon) => weapon.id === current);
  return WEAPONS[(index + (alternate ? 2 : 1)) % WEAPONS.length]!.id;
}

export type WeaponChangePlan =
  | Readonly<{ kind: 'needsSword' }>
  | Readonly<{ kind: 'unchanged'; id: 'apprentice_sword' }>
  | Readonly<{ kind: 'equip'; id: WeaponId }>
  | Readonly<{ kind: 'buy'; id: Exclude<WeaponId, 'apprentice_sword'> }>;

export function planWeaponChange(input: Readonly<{
  sword: boolean;
  current: WeaponId | '';
  alternate: boolean;
  owned: readonly WeaponId[];
}>): WeaponChangePlan {
  if (!input.sword) return { kind: 'needsSword' };
  const next = nextWeaponId(input.current, input.alternate);
  if (input.owned.includes(next)) return { kind: 'equip', id: next };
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
    sheathed?: boolean;
    cloak: boolean;
    amulet: boolean;
    boots: boolean;
    crown: boolean;
    weapon: WeaponId | '';
    outfit: OutfitId;
  }>;
  ownedWeapons: readonly WeaponId[];
  levels: Readonly<Record<Exclude<WeaponId, 'apprentice_sword'>, number>>;
}>;

type WeaponTrade = Pick<EquipmentSnapshot, 'ownedWeapons' | 'levels'> & Readonly<{ equip?: WeaponId }>;

function snapshot({ equipment, ownedWeapons, levels }: EquipmentSnapshot): EquipmentSnapshot {
  return Object.freeze({
    equipment: Object.freeze({ ...equipment }),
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
    levels: { iron_sword: 0, gale_dualblade: 0 },
  });
}

export function createEquipment() {
  let state = startingGear();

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

  function cycleWeapon(alternate: boolean) {
    const { sword, weapon } = state.equipment;
    const plan = planWeaponChange({ sword, current: weapon, alternate, owned: state.ownedWeapons });
    if (plan.kind === 'equip') equip({ weapon: plan.id, sheathed: false });
    return plan;
  }

  function cycleOutfit(ownsAdventurer: boolean) {
    const owns = state.equipment.cloak || ownsAdventurer;
    const outfit = planOutfitChange(resolveOutfit(state.equipment.outfit, owns), owns);
    if (outfit) equip({ outfit });
    return outfit;
  }

  function prepare({ ownedWeapons, levels, equip: selected }: WeaponTrade) {
    const before = state;
    const after = snapshot({
      equipment: selected ? { ...before.equipment, weapon: selected } : before.equipment,
      ownedWeapons,
      levels,
    });
    const owned = new Set(after.ownedWeapons);
    const allowed =
      owned.size === after.ownedWeapons.length &&
      after.ownedWeapons.every(isWeaponId) &&
      before.ownedWeapons.every((id) => owned.has(id)) &&
      (selected === undefined || owned.has(selected)) &&
      WEAPONS.every(({ id }) => {
        if (id === 'apprentice_sword') return true;
        const rank = after.levels[id];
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
    reset() { state = startingGear(); },
    restore(value: EquipmentSnapshot) { state = snapshot(value); },
    grantWeapon,
    grantCloak() { equip({ cloak: true, outfit: 'adventurer' }); },
    grantAccessory(id: 'amulet' | 'boots') {
      if (id === 'amulet') equip({ amulet: true });
      if (id === 'boots') equip({ boots: true });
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
