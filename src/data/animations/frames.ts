/** Durations in simulation seconds. Only windup, melee and charge drive combat.
 * The other clocks describe a committed event, never another attack. */
export const KING_TIMING = Object.freeze({
  windup: Object.freeze({ slam: 0.62, volley: 0.5, charge: 0.45 }),
  melee: 0.4, charge: 0.42, slam: 0.25,
  cue: Object.freeze({ volley_attack: 0.25, charge_stop: 0.2, summon: 0.4, phase_roar: 0.4 }),
});
export type KingCue = keyof typeof KING_TIMING.cue;
export function isKingCue(name?: string): name is KingCue {
  return !!name && Object.hasOwn(KING_TIMING.cue, name);
}

// 主角普攻侧面在装束图第 4 行，正背面在技能图前两行。
function palms(left: number, right: number, y: number) {
  return Object.freeze({
    farHand: Object.freeze({x:left,y}),
    nearHand: Object.freeze({x:right,y}),
    cast: Object.freeze({x:(left+right)/2,y}),
  });
}

export const ACTOR_ATLAS = Object.freeze({
  cell: 96, foot: 94, chest: Object.freeze({ x: 48, y: 59 }),
  columns: 4, walkColumns: 8, castCells: 16, fallbackCell: 12,
  heroWidth: 45, npcWidth: 42, worldScale: 0.85, zoomFactor: 0.85,
  strikeStart: Object.freeze([0, 4, 12]),
  // dawn-skill 第三行，逐格标注掌心。魔法从两掌之间释放。
  castPalms: Object.freeze([palms(37,59,61),palms(34,63,54),palms(30,66,36),palms(34,64,54)]),
  castStart: 8, jumpStart: 12, dash: 14,
});

export const PLAYER_RUN=Object.freeze({speed:48,boost:1.5});
export const ACTION_SAMPLING = Object.freeze({
  // World distance per full left/right cycle, shared by locomotion and foot planting.
  walkCycle: 26, runCycle: 32,
  walk: Object.freeze([0, 1, 1, 2, 0, 3, 3, 2]),
  windupCut: -0.53, recoveryCut: 0.52,
  castSeconds: 0.34, castWindup: 0.7, castRelease: 0.3, releaseSeconds: 0.26,
  ringSteps: 64, ringWidth: 48, ringHeight: 24,
});

export const MONSTER_FRAMES = Object.freeze({
  eraser: Object.freeze({ width: 44, height: 32, anchorX: 30, anchorY: 28, steps: 8, rate: 5 }),
  king: Object.freeze({ width: 56, height: 76, anchorX: 28, anchorY: 66 }),
  kingTiming: Object.freeze({
    attackDuration: 0.45, castDuration: 0.45, hurtDuration: 0.24, walkRate: 8,
  }),
});


// Four extra downstroke poses inside the king's raised weapon frame.
// The timer is a render sample, never written back to the actor.
export function hammerStep(attackT: number) {
  return attackT > 0.225 && attackT < 0.325 ? Math.min(4, Math.floor((0.325 - attackT) / 0.02)) : 0;
}
