import { kitBonus } from '../../data';
import { sessionPort } from './ports';
import { freshStrongholds } from '../../world';
import { CAST_CELL } from '../../assets';
import {
  ACTIVE_SKILL_RANK_KEY,
  isWeaponId,
  resolveWeaponStats,
  type ActiveSkillId,
  type OutfitId,
  type WeaponDef,
} from '../../data';
import { resolveOutfit } from '../../equipment';
import { freshFlags, playerAt } from './initialActors';
import { playerManaRate, playerMaxHp } from '../../characters';

export function equipmentMana(amulet: boolean, kit?: Parameters<typeof kitBonus>[0]) {
  return Math.round(10 * (playerManaRate(amulet) + kitBonus(kit).mana)) / 10;
}

export const playerCreationPort = sessionPort(
  ['world', 'equipment', 'flags', 'hasAdventurerOutfit', 'heroPortrait', 'levels', 'skills',
    'maxHpAt'],
  [],
);

export function createPlayerCreation(
  session: ReturnType<typeof playerCreationPort>,
) {
  /** 是否已购置旧冒险装（拥有 +10 HP 的旧装备加成；与当前穿哪套时装无关） */
  function hasAdventurerOutfit(): boolean {
    return session.equipment.cloak || session.flags.outfitBought;
  }

  /** 当前时装 id（地图小人 / 头像 / 立绘 / 装备页统一读取） */
  function currentOutfit(): OutfitId {
    return resolveOutfit(session.equipment.outfit, session.hasAdventurerOutfit());
  }

  function heroCell(): number {
    return CAST_CELL[session.heroPortrait()];
  }

  /** 当前装备的武器定义（未持武器时返回 null） */
  function weaponDef(): WeaponDef | null {
    if (session.equipment.sheathed) return null;
    const id = session.equipment.weapon;
    const copies = session.equipment.copies;
    const copy = copies?.items.find(i => i.serial === copies.selected);
    return id && isWeaponId(id) ? resolveWeaponStats(id, session.levels, session.equipment.finds?.selected, copy) : null;
  }

  function skillRank(id: ActiveSkillId): number {
    return session.skills[ACTIVE_SKILL_RANK_KEY[id]] ?? 0;
  }

  function mpRegenRate(): number {
    return equipmentMana(session.equipment.amulet, session.equipment.kit);
  }

  function maxHpAt(level: number): number {
    return playerMaxHp(level, session.hasAdventurerOutfit(), kitBonus(session.equipment.kit).hp);
  }

  function makePlayer() {
    return playerAt(session.world.playerSpawn, session.maxHpAt(1));
  }
  return {
    hasAdventurerOutfit,
    currentOutfit,
    heroCell,
    weaponDef,
    skillRank,
    mpRegenRate,
    maxHpAt,
    makePlayer,
    freshStrongholds,
    freshFlags,
  };
}
