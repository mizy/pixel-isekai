import { wardMatrix } from './ward.mjs';
import assert from 'node:assert/strict';
import {
  builds,
  scenes,
  levels,
  rank,
  range,
  powerOf,
  barrier,
  fire,
  replay,
  checkSave,
  combat,
  levelBoundary,
  data,
} from '../../../../scripts/balance/runtime.mjs';
import { profiles, rolls, coverage, measure } from './metrics.mjs';

export function percentile(sorted, p) {
  return sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)];
}
export function compare(a, b) {
  assert.equal(a.length, b.length);
  const delta = a.map((x, i) => x - b[i]);
  return {
    strict: delta.every((d) => d > 1e-9),
    pareto: delta.every((d) => d >= -1e-9) && delta.some((d) => d > 1e-9),
  };
}
function vector(row) {
  return [
    ...Object.values(row.scores).flatMap((s) => [
      s.dps,
      s.burst.mean,
      s.five.mean,
      s.ttk.mean === null ? 0 : 1 / s.ttk.mean,
    ]),
    row.plain.all,
    row.plain.any,
    row.ink.all,
    row.ink.any,
  ];
}
function stack(build) {
  const sets = [[], ['blade'], ['blade', 'brush']];
  return sets.map((relics) => {
    const runs = [0.99, 0].map((roll) =>
      replay(build, scenes[1], { seconds: 10, relics, level: 10, slash: 3, power: 3, brush: 0, roll }),
    );
    return runs.map((hits) => hits.reduce((sum, h) => sum + h.amount, 0) / 10);
  });
}
export function scan() {
  const reference = [],
    groups = [],
    changes = [],
    refines = [],
    ttkChanges = [],
    maxima = {},
    minima = {};
  let loadouts = 0,
    evaluations = 0,
    regressions = 0,
    maxHit = 0,
    minHit = Infinity;
  const prior = new Map(),
    ranks = range(rank);
  for (const build of builds) {
    checkSave(build);
    const { key, stats } = build;
    const plain = coverage(build, false),
      ink = coverage(build, true);
    const models = scenes.map((s) => profiles(build, s));
    const cache = new Map(),
      last = new Map();
    for (let level = 1; level <= levels; level++)
      for (const slash of ranks)
        for (const power of ranks) {
          if (slash + power > level - 1) continue;
          const atk = powerOf(build, level, slash, power);
          if (!cache.has(atk)) {
            const values = range(2).map((i) => rolls(build, i, atk));
            minHit = Math.min(minHit, ...values.map((v) => v.lo));
            maxHit = Math.max(maxHit, ...values.map((v) => v.hi));
            cache.set(atk, { values, scores: models.map((m) => m(values)) });
          }
          const result = cache.get(atk),
            close = result.scores[0][0],
            king = result.scores[1][0];
          const { dps } = close;
          assert.ok(Number.isFinite(dps) && dps > 0);
          const slot = slash * 10 + power;
          const previous = last.get(slot);
          const here = { key, level, slash, power, atk, dps, ttk: king.ttk.mean };
          if (previous) {
            changes.push({ from: previous, to: here, ratio: dps / previous.dps });
            ttkChanges.push({ from: previous, to: here, ratio: previous.ttk / here.ttk });
            if (previous.dps > dps + 1e-9) regressions++;
          }
          last.set(slot, here);
          const groupKey = [build.id, build.roll, build.affix, level, slash, power].join('/');
          if (build.refine) {
            const prev = prior.get(groupKey);
            refines.push({ from: prev, to: here, ratio: dps / prev.dps });
            if (prev.dps > dps + 1e-9) regressions++;
          }
          prior.set(groupKey, here);
          for (const brush of [-1, ...data.BRUSH_SKILLS.keys()]) {
            if (slash + power > level - 1 || (brush>=0 && !data.brushAvailable(level,data.BRUSH_SKILLS[brush]))) continue;
            loadouts++;
            const isRef = level === 10 && slash === 3 && power === 3 && [0, -1].includes(brush);
            const scores = {};
            for (const [i, scene] of scenes.entries()) {
              const v = result.scores[i][brush + 1];
              evaluations++;
              if (isRef) scores[scene.key] = v;
              const best = (maxima[scene.key] ??= {});
              for (const [metric, val] of [
                ['dps', v.dps],
                ['burst', v.burst.mean],
                ['five', v.five.mean],
                ['fast', v.ttk.mean],
              ]) {
                if (val === null) continue;
                assert.ok(Number.isFinite(val) && val >= 0);
                if (
                  !best[metric] ||
                  (metric === 'fast' ? val < best[metric].value - 1e-9 : val > best[metric].value + 1e-9)
                )
                  best[metric] = { ...here, brush, value: val };
              }
              if (!minima[scene.key] || minima[scene.key].value > v.dps)
                minima[scene.key] = { ...here, brush, value: v.dps };
            }
            if (isRef)
              reference.push({
                ...here,
                brush,
                name: build.label ?? stats.name,
                refine: build.refine,
                plain,
                ink,
                scores,
                rolls: result.values,
                stack: brush < 0 ? undefined : stack(build),
              });
          }
        }
    groups.push({ key, distinct: cache.size });
  }
  const approach = [];
  for (const build of builds.filter((b) => b.refine === 2)) {
    const values = range(2).map((i) => rolls(build, i, powerOf(build, 10, 3, 3)));
    for (const scene of scenes.filter((s) => ['outside', 'far', 'long'].includes(s.key))) {
      for (const brush of [-1, 0]) {
        const trace = replay(build, scene, { approach: true, brush });
        const first = trace.hits.slice(0, 3);
        approach.push({
          key: build.key,
          x: scene.x,
          brush,
          distances: first.map((h) => h.distance),
          hits: first.map((h) => !!h.damage),
          safe: first.filter((h) => h.damage && h.distance > data.WOLF_POUNCE.reach).length,
          ...measure(trace, values, scene.hp),
        });
      }
    }
  }
  const pairs = [],
    strict = [],
    closeStrict = [];
  for (const a of reference.filter((r) => r.brush === 0))
    for (const b of reference.filter((r) => r.brush === 0)) {
      if (a.key === b.key || a.refine !== b.refine) continue;
      const order = compare(vector(a), vector(b));
      if (order.pareto) pairs.push([a.key, b.key]);
      if (order.strict) strict.push([a.key, b.key]);
      const near = (r) => {
        const v = r.scores.king;
        return [v.dps, v.burst.mean, v.five.mean, 1 / v.ttk.mean];
      };
      if (compare(near(a), near(b)).strict) closeStrict.push([a.key, b.key]);
    }
  function distribution(list) {
    list.sort((a, b) => a.ratio - b.ratio);
    return {
      count: list.length,
      p95: percentile(list, 0.95).ratio,
      p99: percentile(list, 0.99).ratio,
      worst: list.at(-1),
      least: list[0],
      outliers: list.filter((r) => r.ratio > percentile(list, 0.99).ratio + 1e-9),
    };
  }
  const fireball = [];
  for (let level = 1; level <= levels; level++)
    for (const r of ranks)
      if (r <= level - 1) {
        const hit = fire(90, level, r, { roll: 0.99 }),
          critical = fire(90, level, r, { roll: 0 });
        assert.ok(hit && critical && critical.critical && !hit.critical);
        fireball.push({ level, r, hit, critical, cooldown: combat.skillCooldownDuration('fire', r) });
      }
  return {
    levels,
    rank,
    groups,
    loadouts,
    evaluations,
    maxHit,
    minHit,
    maxima,
    minima,
    reference,
    pairs,
    strict,
    closeStrict,
    approach,
    changes: distribution(changes),
    ttkChanges: distribution(ttkChanges),
    refines: distribution(refines),
    regressions,
    boundary: levelBoundary(),
    fireball,
    brush: data.BRUSH_SKILLS.map(t => [barrier(0,t), combat.skillCooldownDuration('rewrite', 0)]),
    pounce: data.WOLF_POUNCE.reach,
    wardTrials: wardMatrix(),
  };
}
