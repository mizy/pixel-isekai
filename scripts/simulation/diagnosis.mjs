// Observes completed simulation steps only. Neither timeouts nor deadlock hints decide the winner.
export function monitor(hz) {
  const samples = new Map(),
    refusals = [],
    deaths = [],
    stalls = [];
  let lastDamage = null;
  function event(tick, kind, actor, target, value) {
    if (kind === 'rejected') refusals.push({ tick, actor, ...value });
    if (kind === 'hit' || kind === 'crit') lastDamage = { tick, actor, target, damage: value };
    if (kind === 'death') deaths.push({ tick, actor, target });
  }
  function step(g) {
    for (const a of g.units) {
      if (a.dead || a.echo) continue;
      const prior = samples.get(a.id);
      const cmd = a.command;
      const wanted = a.human
        ? Math.hypot(cmd?.x ?? 0, cmd?.y ?? 0) > 0
        : a.policy !== 'dummy' && a.meta.target != null && a.attackCd <= 0;
      const blocked =
        prior &&
        wanted &&
        !a.attackT &&
        !a.castT &&
        !a.hurtT &&
        !a.stunT &&
        !a.shield &&
        !a.eliteWindup &&
        !a.bossTelegraph &&
        !a.pending &&
        !a.recoverT &&
        a.hp === prior.hp &&
        a.x === prior.x &&
        a.y === prior.y;
      const count = blocked ? prior.count + 1 : 0;
      if (count === 2 * hz) stalls.push({ actor: a.id, from: prior.start, detected: g.tick, x: a.x, y: a.y });
      samples.set(a.id, { x: a.x, y: a.y, hp: a.hp, count, start: blocked ? prior.start : g.tick + 1 });
    }
  }
  function report(result) {
    const stopped = stalls.filter(
      (s) => samples.get(s.actor).start === s.from && result.units[s.actor].hp > 0,
    );
    const cause =
      result.reason !== 'timeout'
        ? result.reason
        : stopped.length
          ? 'stuck'
          : !lastDamage && refusals.length
            ? 'commands-rejected'
            : !lastDamage
              ? 'no-contact'
              : 'time-limit';
    return { cause, stalls, refusals, lastDamage, deaths };
  }
  return { event, step, report };
}
