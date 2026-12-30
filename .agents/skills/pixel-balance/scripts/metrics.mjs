import assert from 'node:assert/strict';
import { combat, data, replay, range } from '../../../../scripts/balance/runtime.mjs';

// Find the first non-critical double around the threshold of the live predicate.
// Avoid a second table of finisher bonuses.
export function rolls(build, stage, power) {
  const def = build.stats,
    base = data.weaponStage(def, stage);
  const at = (r) => combat.swingImpact(stage, base, def, power, r);
  const normal = at(1),
    crit = at(0);
  assert.ok(!normal.options.crit && crit.options.crit);
  let p = 0,
    hi = 1;
  for (let i = 0; i < 60; i++) {
    const mid = (p + hi) / 2;
    if (at(mid).options.crit) p = mid;
    else hi = mid;
  }
  assert.ok(crit.damage >= normal.damage && normal.damage > 0 && Number.isSafeInteger(crit.damage));
  return { lo: normal.damage, hi: crit.damage, p: hi, mean: normal.damage + (crit.damage - normal.damage) * hi };
}

// Each branch removes >=1 HP. Skip misses and loop only the unbuffed suffix.
// E[T] = sum of the probability of first death on hit i times its timestamp.
export function kill(trace, values, hp) {
  const { prefix, hits, hz, period } = trace;
  const tail = hits.slice(prefix).filter((h) => h.damage);
  let mass = new Map([[hp, 1]]),
    expected = 0,
    first = null,
    last = null;
  for (let cycle = 0; cycle <= hp; cycle++) {
    for (const h of cycle ? tail : hits) {
      if (!h.damage) continue;
      const { lo, hi, p } = values[h.stage];
      const time = (h.frame + cycle * period) / hz;
      const next = new Map();
      for (const [life, prob] of mass) {
        for (const [amount, q] of [
          [lo, 1 - p],
          [hi, p],
        ]) {
          if (life <= amount) {
            first ??= time;
            last = time;
            expected += time * prob * q;
          } else next.set(life - amount, (next.get(life - amount) ?? 0) + prob * q);
        }
      }
      mass = next;
      if (!mass.size) return { min: first, mean: expected, max: last, killChance: 1 };
    }
    if (!tail.length)
      return { min: first, mean: null, max: null, killChance: 1 - [...mass.values()].reduce((a, b) => a + b, 0) };
  }
  throw Error('Non-terminating damage sequence');
}

function window(trace, values, seconds) {
  const { hits, prefix, period, hz } = trace;
  const sum = { lo: 0, mean: 0, hi: 0 };
  for (let i = 0; ; i++) {
    for (const h of i ? hits.slice(prefix) : hits) {
      if (h.frame + i * period > hz * seconds) return sum;
      if (h.damage) for (const k of ['lo', 'mean', 'hi']) sum[k] += values[h.stage][k];
    }
  }
}
export function measure(trace, values, hp) {
  const cycle = trace.hits.slice(trace.prefix);
  const dps = (cycle.reduce((d, h) => d + (h.damage ? values[h.stage].mean : 0), 0) * trace.hz) / trace.period;
  return { dps, burst: window(trace, values, 1), five: window(trace, values, 5), ttk: kill(trace, values, hp) };
}

export function profiles(build, scene, hz = 60) {
  const traces = [],
    unique = new Map();
  for (const brush of [-1, ...data.BRUSH_SKILLS.keys()]) {
    const trace = replay(build, scene, { brush, hz });
    // An unchanged mask repeats with identical timing. Keep one shared trace for it.
    const basic = traces[0] ?? trace;
    const equivalent =
      trace.period === basic.period &&
      trace.hits.every(
        (h, i) =>
          h.frame === basic.hits[i % 3].frame + Math.floor(i / 3) * basic.period &&
          Boolean(h.damage) === Boolean(basic.hits[i % 3].damage),
      );
    const key = equivalent ? 'base' : JSON.stringify([trace.prefix, trace.hits.map((h) => [h.frame, !!h.damage])]);
    if (!unique.has(key)) unique.set(key, trace);
    traces.push(unique.get(key));
  }
  return (values) => {
    const cache = new Map();
    return traces.map((t) => {
      if (!cache.has(t)) cache.set(t, measure(t, values, scene.hp));
      return cache.get(t);
    });
  };
}

// Integer ground positions, straight ahead, same foot Y. Test every stage with the
// live hit shape, outside the distance at which a fresh pounce can be initiated.
export function coverage(build, shield) {
  const stats = build.stats;
  const shapes = range(2).map((stage) => {
    const base = data.weaponStage(stats, stage);
    const { range, stroke } = combat.swingImpact(stage, base, stats, 1, 1, shield ? 1 : 0);
    return {
      x: 0,
      y: 0,
      aimX: 1,
      aimY: 0,
      range,
      dot: base.dot,
      thrustWidth: base.thrustWidth,
      fullCircle: stroke?.kind === 'circle',
    };
  });
  const points = range(Math.ceil(Math.max(...shapes.map((s) => s.range)))).filter(
    (x) => x > data.WOLF_POUNCE.reach,
  );
  const masks = points.map((x) =>
    shapes.map((shape) => combat.inSwordArc(shape, { x, centerY: combat.targetCenterY(0, false) })),
  );
  return {
    any: masks.filter((m) => m.some(Boolean)).length,
    all: masks.filter((m) => m.every(Boolean)).length,
    reach: shapes.map((s) => s.range),
  };
}
