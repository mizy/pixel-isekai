import { createRowPool, type CpuArena } from '../../memory';
import {
  BASE_HP, CLOAK_HP_BONUS, playerMaxHp, resolvePlayerDamage, restoredVitals, type PlayerProtection,
} from '../health/vitals';

const fields = ['hp', 'maxHp', 'mp', 'maxMp'] as const;
export type PlayerVitals = Readonly<Record<(typeof fields)[number], number>>;

export function createPlayerVitals(arena: CpuArena) {
  const pool = createRowPool<(typeof fields)[number], Record<keyof PlayerVitals, number>>(arena, 1, fields);
  let disposed = false;

  function reset(maxHp = BASE_HP) {
    if (disposed || !Number.isFinite(maxHp) || maxHp < 1) throw new Error('Invalid player reset');
    pool.releaseAll();
    const row = pool.attach({ hp: maxHp, maxHp, mp: 30, maxMp: 30 });
    const active = () => pool.has(row);
    function read(field: keyof PlayerVitals) {
      if (!active() || !fields.includes(field)) throw new Error('Expired player or invalid field');
      return row[field];
    }
    function damage(amount: number, protection: PlayerProtection) {
      if (!active()) return null;
      const result = resolvePlayerDamage(row.hp, amount, protection);
      if (result && !result.blocked) row.hp = result.hp;
      return result;
    }
    function spendMana(amount: number) {
      if (!active() || !Number.isFinite(amount) || amount < 0 || row.mp < amount) return false;
      row.mp -= amount;
      return true;
    }
    function regenerate(dt: number, rate: number) {
      if (!active() || dt < 0 || rate < 0 || !Number.isFinite(dt * rate)) return false;
      row.mp = Math.min(row.maxMp, row.mp + dt * rate);
      return true;
    }
    function heal(amount: number) {
      if (!active() || amount <= 0 || !Number.isFinite(amount)) return false;
      row.hp = Math.min(row.maxHp, row.hp + amount);
      return true;
    }
    function refill(manaOnly = false) {
      if (!active()) return false;
      if (!manaOnly) row.hp = row.maxHp;
      row.mp = row.maxMp;
      return true;
    }
    // Changing gear may clamp current HP. Increasing the cap does not heal. Rollback restores the exact old pair.
    function equipHealth(level:number,outfit:boolean,bonus:number) {
      if (!active() || !Number.isSafeInteger(level) || level<1 || !Number.isSafeInteger(bonus) || bonus<0) return;
      const {hp,maxHp}=row;
      const next=playerMaxHp(level,outfit,bonus);
      if (next===maxHp) return;
      row.maxHp=next;
      row.hp=Math.min(hp,row.maxHp);
      return () => {
        if (active() && row.maxHp===next && row.hp===Math.min(hp,row.maxHp)) {
          row.maxHp=maxHp;
          row.hp=hp;
        }
      };
    }
    function equipCloak(level: number, equipmentHp=0) {
      if (!active() || !Number.isSafeInteger(level) || level < 1) return false;
      row.maxHp = playerMaxHp(level, true, equipmentHp);
      return heal(CLOAK_HP_BONUS);
    }
    function levelUp(levels: number) {
      if (!active() || !Number.isSafeInteger(levels) || levels < 1) return false;
      row.maxHp += levels * 15;
      row.maxMp += levels * 5;
      return refill();
    }
    function restore(level: number, outfit: boolean, hp: number, mp: number, equipmentHp=0) {
      if (!active() || !Number.isSafeInteger(level) || level < 1 || !Number.isFinite(hp) || !Number.isFinite(mp))
        return false;
      Object.assign(row, restoredVitals(level, outfit, hp, mp, equipmentHp));
      return true;
    }
    function debugSet(field: keyof PlayerVitals, value: number) {
      if (!active() || !fields.includes(field) || !Number.isFinite(value) || value < 0) return false;
      if (field === 'maxHp' && value < 1) return false;
      row[field] = value;
      return true;
    }
    function debugHealth(hp: number, mp?: number) {
      if (!active() || !Number.isFinite(hp) || (mp !== undefined && !Number.isFinite(mp))) return false;
      row.hp = Math.max(1, Math.min(row.maxHp, hp));
      if (mp !== undefined) row.mp = Math.max(0, Math.min(row.maxMp, mp));
      return true;
    }
    return Object.freeze({
      active, read, damage, spendMana, regenerate, heal, refill, equipHealth, equipCloak, levelUp, restore, debugSet, debugHealth,
    });
  }
  function dispose() {
    disposed = true;
    pool.releaseAll();
  }
  return Object.freeze({ reset, dispose });
}
