import type { StrongholdSave } from '../../data';
import { STRONGHOLDS, type StrongholdId } from '../../data';
import { type SaveFlags } from '../../saves';
import { PlayerState } from './rules';

export function playerAt(spawn: { x: number; y: number }, maxHp: number): PlayerState {
  return {
    x: spawn.x,
    y: spawn.y,
    dir: 'down',
    moving: false,
    animT: 0,
    attackT: 0,
    castT: 0,
    hurtT: 0,
    flashT: 0,
    phase: 0,
    hp: maxHp,
    maxHp,
    mp: 30,
    maxMp: 30,
    level: 1,
    exp: 0,
    expNext: 40,
    invulnT: 0,
    attackCd: 0,
    castCd: 0,
    rewriteCd: 0,
    barrierT: 0,
    attackStage: 0,
    attackHitDone: true,
    attackDur: 0,
    attackHitAt: 0,
    attackElapsed: 0,
    comboNext: 0,
    comboT: 0,
    skillCd: { fire: 0, rewrite: 0, jump_slash: 0, starlight: 0, gust: 0, crescent: 0 },
    starlightT: 0,
    starlightCharges: 0,
    recoverT: 0,
  };
}

export function freshStrongholds(): Record<StrongholdId, StrongholdSave> {
  const out = {} as Record<StrongholdId, StrongholdSave>;
  for (const s of STRONGHOLDS) {
    out[s.id] = {
      captured: false,
      stability: 0,
      anchorLevel: 1,
      nextYieldAbs: 0,
      lastTideAbs: -999,
      supplyReadyAbs: 0,
    };
  }
  return out;
}

export function freshFlags(): SaveFlags {
  return {
    firstKill: false,
    firstRespawnSeen: false,
    firstDeathSeen: false,
    rewriteUnlocked: false,
    rewriteTried: false,
    bossDefeated: false,
    firstPageFinalized: false,
    endingSeen: false,
    epilogue: false,
    tidesDefended: 0,
    tidesFailed: 0,
    strongholdsLost: 0,
    swordBought: false,
    outfitBought: false,
    fireLearned: false,
  };
}
