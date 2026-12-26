import { SKILL_MAX_RANK } from '../../progression';
import { STRONGHOLDS } from '../../data';
import type { HudData, InventoryView } from '../../ui';
import { inventorySkillRow, playerHud, playerInventory, playerPrompt } from '../../ui';
import { RECAPTURE_STAGE, REGION_NAMES, SkillKey } from './rules';
import type { PlayState } from './state';

export function createPlayerPanels(
  session: Pick<
    PlayState,
    | 'player'
    | 'questView'
    | 'questTargetPos'
    | 'world'
    | 'strongholds'
    | 'tide'
    | 'cam'
    | 'poiFound'
    | 'side'
    | 'waitingForPond'
    | 'interactables'
    | 'mode'
    | 'currentPrompt'
    | 'capturedStrongholds'
    | 'nextTideAbs'
    | 'absTime'
    | 'clockLabel'
    | 'regionName'
    | 'sideGoal'
    | 'items'
    | 'input'
    | 'hintBarT'
    | 'bannerT'
    | 'buildGuide'
    | 'flags'
    | 'exploredRows'
    | 'foundPoiCount'
    | 'seenRegions'
    | 'skillSlots'
    | 'skillCooldown'
    | 'activeSkillUnlocked'
    | 'weaponDef'
    | 'lockTarget'
    | 'findInteractable'
    | 'quest'
    | 'monsters'
    | 'skills'
    | 'skillUnlocked'
    | 'skillPoints'
    | 'currentOutfit'
    | 'hasAdventurerOutfit'
    | 'skillRank'
    | 'equipment'
    | 'swordDamage'
    | 'fireballDamage'
    | 'rewriteBarrierDur'
    | 'rewriteStunDur'
    | 'nextWeapon'
    | 'panelTab'
    | 'ownedWeapons'
    | 'mpRegenRate'
    | 'skillSel'
    | 'panelMsg'
    | 'heroCell'
    | 'heroPortrait'
  >,
) {
  function buildHud(): HudData {
    return playerHud({
      portraitIndex: session.heroPortrait(),
      player: session.player,
      quest: session.questView(),
      target: session.questTargetPos(),
      portal: session.world.portal,
      cam: session.cam,
      strongholds: session.strongholds,
      attack: session.tide.active ? session.tide.strongholdId : null,
      timeLeft: session.tide.timeLeft,
      waveLeft: session.tide.waveLeft,
      poiFound: session.poiFound,
      side: session.side,
      waitingForPond: () => session.waitingForPond(),
      point: (goal) => session.interactables.find((it) => it.id === goal),
      playing: session.mode === 'play',
      currentPrompt: () => session.currentPrompt(),
      captured: session.capturedStrongholds(),
      nextTideAbs: session.nextTideAbs,
      now: session.absTime(),
      clockLabel: session.clockLabel(),
      regionName: session.regionName(),
      sideGoal: () => session.sideGoal(),
      herb: session.items.herb,
      ink: session.items.ink,
      minimap: session.world.miniCanvas,
      touch: session.input.touchMode,
      hintBarT: session.hintBarT,
      bannerT: session.bannerT,
      buildGuide: () => session.buildGuide(),
      tidesDefended: session.flags.tidesDefended,
      exploredRows: session.exploredRows,
      found: session.foundPoiCount(),
      seen: session.seenRegions.length,
      regionTotal: REGION_NAMES.length,
      skillSlots: session.skillSlots,
      skillCooldown: (id) => session.skillCooldown(id),
      activeSkillUnlocked: (id) => session.activeSkillUnlocked(id),
      weaponName: session.weaponDef()?.name,
      lockTarget: session.lockTarget,
    });
  }

  function currentPrompt(): string | null {
    const point = session.findInteractable();
    if (!point) return null;
    const strongholdId = point.kind === 'anchor'
      ? STRONGHOLDS.find(({ id }) => id === point.strongholdId)?.id
      : undefined;
    return playerPrompt({
      point: { id: point.id, kind: point.kind, label: point.label, strongholdId },
      touch: session.input.touchMode,
      side: session.side,
      recapture: session.quest.stage >= RECAPTURE_STAGE,
      captured: !!strongholdId && session.strongholds[strongholdId].captured,
      guards: (id) => session.monsters.filter(
        (m) => !m.dead && m.role === 'guard' && m.strongholdId === id,
      ).length,
      ink: session.items.ink,
    });
  }

  function skill(key: SkillKey) {
    return {
      rank: session.skills[key],
      locked: !session.skillUnlocked(key),
      points: session.skillPoints,
      maxRank: SKILL_MAX_RANK,
    };
  }

  function skillRow(
    key: SkillKey,
    name: string,
    icon: number,
    cost: string,
    desc: string,
    extra: { id?: string; kind?: 'basic' | 'active' | 'passive'; equippedSlot?: number } = {},
  ): InventoryView['skills'][number] {
    return inventorySkillRow(skill(key), name, icon, cost, desc, extra);
  }

  function buildInventory(): InventoryView {
    const nextWeapon = session.nextWeapon();
    return playerInventory({
      player: session.player,
      outfit: session.currentOutfit(),
      hasOutfit: session.hasAdventurerOutfit(),
      weapon: session.weaponDef(),
      nextWeapon,
      nextOwned: session.ownedWeapons.includes(nextWeapon.id),
      items: session.items,
      equipment: session.equipment,
      skillSlots: session.skillSlots,
      skill,
      skillRank: (id) => session.skillRank(id),
      skillCooldown: (id) => session.skillCooldown(id),
      swordDamage: session.swordDamage(),
      fireLearned: session.flags.fireLearned satisfies boolean,
      fireballDamage: session.fireballDamage(),
      rewriteUnlocked: session.flags.rewriteUnlocked,
      rewriteBarrierDur: session.rewriteBarrierDur(),
      rewriteStunDur: session.rewriteStunDur(),
      panelTab: session.panelTab,
      touch: session.input.touchMode,
      mpRegenRate: session.mpRegenRate(),
      side: session.side,
      kills: session.quest.totalKills,
      skillPoints: session.skillPoints,
      skillSel: session.skillSel,
      panelMsg: session.panelMsg,
      heroCell: session.heroCell(),
      captured: session.capturedStrongholds().length,
    });
  }
  return { buildHud, currentPrompt, skillRow, buildInventory };
}
