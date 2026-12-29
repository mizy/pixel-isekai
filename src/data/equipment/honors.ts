import { MAX_REFINE, isWeaponDeed, type WeaponId, type WeaponDeed, type WeaponOrigin } from './weapons';

/** Life identifies one physical item even if a dismantled item's number is later reused. Never persisted. */
export type Wielded = Readonly<{
  id: WeaponId;
  serial: number;
  life: symbol;
  rank: number;
  deed?: WeaponDeed;
}>;

const finishers = Object.freeze({
  iron_sword: Object.freeze(['断锋', '#ffc26c'] as const),
  gale_dualblade: Object.freeze(['逐风', '#6ef7db'] as const),
  boxing_gloves: Object.freeze(['惊雷', '#d6a1ff'] as const),
  oak_staff: Object.freeze(['回澜', '#77cdff'] as const),
  hunting_bow: Object.freeze(['落星', '#ffe98b'] as const),
} as const);

export function weaponTitle(id: WeaponId, deed: unknown) {
  if (!isWeaponDeed(id, deed)) return;
  if (deed === 'pierce') return Object.freeze({ name: '贯月', color: '#b3eeff', trigger: '穿透两敌时留下银光' });
  if (deed === 'riposte') return Object.freeze({ name: '回牙', color: '#76fadd', trigger: '盾反后追刺时留下双牙' });
  if (id === 'apprentice_sword' || id === 'traveler_spear') return;
  const [name, color] = finishers[id];
  return Object.freeze({ name, color, trigger: '第三击命中时留下锋光' });
}

export function honorPreview(id: WeaponId, rank: number, deed?: WeaponDeed, origin?: WeaponOrigin) {
  const title = weaponTitle(id, deed);
  const hint = id === 'traveler_spear'
    ? '一刺穿二斩精英 / 盾反追刺斩首领'
    : '第三击击败精英或首领';
  const source = origin === 'boss' ? '首领' : origin === 'elite' ? '精英'
    : origin === 'forge' || id === 'iron_sword' || id === 'gale_dualblade' ? '铁砧' : '旧藏';
  return Object.freeze({ rank, title, source, hint: title?.trigger ?? (rank < MAX_REFINE ? '+' + MAX_REFINE + ' 后 · ' : '') + hint });
}
