type HitTimers = Readonly<{ hurtT: number; flashT: number }>;
export type PlayerTimers = HitTimers & Readonly<{
  barrierT: number;
  attackT: number;
  attackHitDone: boolean;
  castT: number;
  recoverT: number;
  comboT: number;
  comboNext: number;
  starlightT: number;
  starlightCharges: number;
}>;

export function remaining(time: number, dt: number) {
  return Math.max(0, time - dt);
}

export function hitTimers(actor: HitTimers, dt: number) {
  return { hurtT: remaining(actor.hurtT, dt), flashT: remaining(actor.flashT, dt) };
}

export function playerTimers(p: PlayerTimers, dt: number): PlayerTimers | null {
  if (!Number.isFinite(dt) || dt < 0) return null;
  return {
    ...hitTimers(p, dt),
    barrierT: remaining(p.barrierT, dt),
    attackT: p.attackT > 0 ? remaining(p.attackT, dt) : p.attackT,
    attackHitDone: (p.attackT > 0 && p.attackT <= dt) || p.attackHitDone,
    castT: remaining(p.castT, dt),
    recoverT: remaining(p.recoverT, dt),
    comboT: p.comboT > 0 ? remaining(p.comboT, dt) : p.comboT,
    comboNext: p.comboT > 0 && p.comboT <= dt ? 0 : p.comboNext,
    starlightT: p.starlightT > 0 ? remaining(p.starlightT, dt) : p.starlightT,
    starlightCharges: p.starlightT > 0 && p.starlightT <= dt ? 0 : p.starlightCharges,
  };
}
