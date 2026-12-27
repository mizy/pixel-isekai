import { ACTIVE_SKILL_BY_ID, SKILL_SLOT_LABELS } from '../../data';
import type { DungeonHudView } from '../../ui';

type Skill = keyof typeof ACTIVE_SKILL_BY_ID;
export type DungeonHudFacts = Readonly<{
  player: Readonly<{
    hp: number;
    maxHp: number;
    mp: number;
    maxMp: number;
    exp: number;
    expNext: number;
    level: number;
    attackT: number;
    attackStage: number;
    comboT: number;
    comboNext: number;
    skillCd: Readonly<Partial<Record<Skill, number>>>;
  }>;
  enemy: Readonly<{
    dead: boolean;
    bossActive?: boolean;
    hp: number;
    maxHp: number;
    bossPhase?: number;
  }> | null;
  potions: number;
  roomName: string;
  playing: boolean;
  touch: boolean;
  undoReady?: boolean;
  dungeonExitPrompt: () => boolean;
  hintBarT: number;
  skillSlots: readonly Skill[];
  skillCooldown: (id: Skill) => number;
  activeSkillUnlocked: (id: Skill) => boolean;
  weaponName: () => string | undefined;
}>;

export function dungeonHud(facts: DungeonHudFacts): DungeonHudView {
  const { player, enemy, roomName, playing, touch, dungeonExitPrompt, hintBarT,
    skillSlots, skillCooldown, activeSkillUnlocked, weaponName } = facts;
  const boss = enemy && !enemy.dead && enemy.bossActive ? enemy : null;
  return {
    hp: Math.ceil(player.hp),
    potions: facts.potions,
    maxHp: player.maxHp,
    mp: Math.floor(player.mp),
    maxMp: player.maxMp,
    exp: player.exp,
    expNext: player.expNext,
    level: player.level,
    regionName: '腐朽地牢',
    roomName,
    prompt:
      playing && facts.undoReady ? '交互 · 撤销伤势 1 墨' :
      playing && dungeonExitPrompt()
        ? touch
          ? '点击「交互」离开地牢'
          : '[E] 离开地牢'
        : null,
    showKeybar: playing && !touch,
    keybarAlpha: Math.min(1, hintBarT / 0.5),
    boss: boss ? { name: '哥布林王', hp: boss.hp, maxHp: boss.maxHp, phase: boss.bossPhase ?? 1 } : null,
    touch,
    skillSlots: skillSlots.slice(0, 3).map((id, i) => {
      const def = ACTIVE_SKILL_BY_ID[id];
      return {
        id,
        key: SKILL_SLOT_LABELS[i] ?? String(i + 1),
        name: def.name,
        short: def.short,
        icon: def.icon,
        mp: def.mp,
        cd: player.skillCd[id] ?? 0,
        cdMax: skillCooldown(id),
        locked: !activeSkillUnlocked(id),
        color: def.color,
      };
    }),
    weaponName: weaponName() ?? '未持武器',
    comboStage:
      player.attackT > 0
        ? player.attackStage
        : player.comboT > 0
          ? (player.comboNext + 2) % 3
          : -1,
    comboActive: player.attackT > 0 || player.comboT > 0,
  };
}
