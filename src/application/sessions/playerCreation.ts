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
import { freshFlags, freshStrongholds, playerAt } from './initialActors';
import { AMULET_MP_REGEN, BASE_HP, BASE_MP_REGEN, CLOAK_HP_BONUS } from './rules';
import type { PlayState } from './state';

export function createPlayerCreation(
  session: Pick<
    PlayState,
    'equipment' | 'flags' | 'hasAdventurerOutfit' | 'heroPortrait' | 'levels' | 'skills' | 'maxHpAt' | 'world'
  >,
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
    const id = session.equipment.weapon;
    return id && isWeaponId(id) ? resolveWeaponStats(id, session.levels) : null;
  }

  function skillRank(id: ActiveSkillId): number {
    return session.skills[ACTIVE_SKILL_RANK_KEY[id]] ?? 0;
  }

  function mpRegenRate(): number {
    return BASE_MP_REGEN + (session.equipment.amulet ? AMULET_MP_REGEN : 0);
  }

  function maxHpAt(level: number): number {
    return BASE_HP + (session.hasAdventurerOutfit() ? CLOAK_HP_BONUS : 0) + Math.max(0, level - 1) * 15;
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
