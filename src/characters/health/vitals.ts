export const BASE_HP = 60;
export const CLOAK_HP_BONUS = 10;
export const BASE_MP_REGEN = 1.6;
export const AMULET_MP_REGEN = 0.4;

export function playerMaxHp(level: number, outfit: boolean, equipmentHp = 0) {
  return BASE_HP + equipmentHp + (outfit ? CLOAK_HP_BONUS : 0) + Math.max(0, level - 1) * 15;
}

export function playerManaRate(amulet: boolean) {
  return BASE_MP_REGEN + (amulet ? AMULET_MP_REGEN : 0);
}

export function restoredVitals(level: number, outfit: boolean, hp: number, mp: number, equipmentHp = 0) {
  const maxHp = playerMaxHp(level, outfit, equipmentHp);
  const maxMp = 30 + (level - 1) * 5;
  return { maxHp, maxMp, hp: Math.max(1, Math.min(maxHp, hp)), mp: Math.max(0, Math.min(maxMp, mp)) };
}

export type PlayerProtection = Readonly<{
  invulnerable: boolean;
  barrier: boolean;
  starlight: boolean;
}>;

export function resolvePlayerDamage(hp: number, amount: number, protection: PlayerProtection) {
  if (hp <= 0 || amount <= 0 || !Number.isFinite(amount) || protection.invulnerable) return null;
  const blocked = protection.barrier ? 'barrier' : protection.starlight ? 'starlight' : null;
  const remaining = blocked ? hp : Math.max(0, hp - amount);
  return Object.freeze({ blocked, hp: remaining, damage: hp - remaining, lethal: remaining === 0 });
}
