import { runnerImport } from 'vite';
import { resolve } from 'node:path';
import { data as D } from './rules.mjs';
const load = async (name) =>
  (await runnerImport(resolve('src', name, 'index.ts'), { configFile: false })).module;
const { parseSaveJson } = await load('saves');
const { createEquipment } = await load('equipment');
const { skillUnlocked } = await load('progression');
const relics = ['blade', 'staff', 'cloak', 'brush', 'ring'];

export function readSave(text) {
  const parsed = parseSaveJson(text);
  if (!parsed.ok) throw Error(parsed.error);
  return parsed.data;
}

// Keep the arena reproducible without publishing the player's exploration, garden or dialogue history.
export function combatSave(s) {
  const { version, skills, practice, skillSlots, skillCooldowns, pageCooldowns, levels, ownedWeapons } = s;
  const { hp, mp, dir, level, exp } = s.player;
  const { loadouts, ...equipment } = s.equipment;
  const { fireLearned, rewriteUnlocked, outfitBought } = s.flags;
  return structuredClone({
    version,
    player: { hp, mp, dir, level, exp },
    equipment,
    levels,
    ownedWeapons,
    flags: { fireLearned, rewriteUnlocked, outfitBought },
    skills,
    practice,
    lessons: s.lessons,
    skillSlots,
    skillCooldowns,
    pageCooldowns,
    pages: s.pages?.filter((id) => relics.includes(id)),
  });
}
export function savedBuild(saved) {
  const s = readSave(JSON.stringify(saved));
  const { equipment: e, player: p, flags, skillSlots } = s;
  if (!e.sword || e.sheathed || !e.weapon) throw Error('Equip a weapon before entering a duel');
  const gear = createEquipment();
  gear.restore({ equipment: e, ownedWeapons: s.ownedWeapons, levels: s.levels });
  const copy = e.copies?.items.find((it) => it.serial === e.copies.selected);
  const weapon = D.resolveWeaponStats(e.weapon, s.levels, e.finds?.selected, copy);
  const selected = gear.wielded();
  const access = {
    sword: true,
    level: p.level,
    family: weapon.family,
    lessons: s.lessons,
    hasFireball: flags.fireLearned,
    rewriteUnlocked: flags.rewriteUnlocked,
  };
  const locked = skillSlots.filter((id) => !skillUnlocked(D.ACTIVE_SKILL_RANK_KEY[id], access));
  const { kit, boots, amulet, crown } = e;
  return {
    weapon,
    level: p.level,
    practice: s.practice,
    lessons: s.lessons,
    skillSlots,
    locked,
    brush: flags.rewriteUnlocked,
    ranks: s.skills,
    gear: {
      kit,
      boots,
      amulet,
      crown,
      cloak: e.cloak || flags.outfitBought,
      relics: s.pages?.filter((id) => relics.includes(id)),
      tone: D.brushAvailable(p.level, e.tone) ? e.tone : 'neutral',
    },
    weaponRecord: selected && { serial: selected.serial, rank: selected.rank, deed: selected.deed },
    initial: {
      hp: p.hp,
      mp: p.mp,
      dir: p.dir,
      exp: p.exp,
      lessons: s.lessons,
      fireLearned: flags.fireLearned,
      cooldowns: s.skillCooldowns,
      pages: s.pageCooldowns,
    },
  };
}
