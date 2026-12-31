import {
  ACTIVE_SKILL_BY_ID,
  WEAPON_BY_ID,
  fitsSkillWeapon,
  isWeaponId,
  isActiveSkillId,
  type WeaponId,
  type WeaponFamily,
  type ActiveSkillId,
} from '../../data';

export type CompanionProfile = Readonly<{
  families: readonly WeaponFamily[];
  preferred: WeaponFamily;
  learned: readonly ActiveSkillId[];
  level: number;
  mana: number;
}>;
type Possession = Readonly<{ id: string; weapon: WeaponId }>;

// Inventory ownership and transfers stay outside the decision. IDs identify individual copies.
export function companionKit(profile: CompanionProfile, owned: readonly Possession[], current?: string) {
  if (
    !Number.isInteger(profile.level) ||
    profile.level < 1 ||
    !Number.isFinite(profile.mana) ||
    profile.mana < 0 ||
    new Set(owned.map((i) => i.id)).size !== owned.length
  )
    throw Error('Invalid companion equipment');
  const options = owned
    .map((item) => {
      if (!isWeaponId(item.weapon)) throw Error('Unknown weapon');
      const w = WEAPON_BY_ID[item.weapon];
      const reason = profile.families.includes(w.family) ? '' : '无法使用该武器';
      const score =
        w.atkBonus * w.speed +
        4 * w.reach +
        (w.family === profile.preferred ? 16 : 0) +
        (item.id === current ? 3 : 0);
      return Object.freeze({ ...item, score, reason });
    })
    .sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
  const selected = options.find((o) => !o.reason);
  const family = selected && WEAPON_BY_ID[selected.weapon].family;
  let remaining = profile.mana;
  const skills: ActiveSkillId[] = [];
  for (const id of new Set(profile.learned)) {
    if (!isActiveSkillId(id) || id === 'rewrite' || !fitsSkillWeapon(id, family)) continue;
    const def = ACTIVE_SKILL_BY_ID[id];
    if ((def.level ?? 1) > profile.level || def.mp > remaining) continue;
    skills.push(id);
    remaining -= def.mp;
    if (skills.length === 3) break;
  }
  return Object.freeze({ options: Object.freeze(options), selected, skills: Object.freeze(skills) });
}
