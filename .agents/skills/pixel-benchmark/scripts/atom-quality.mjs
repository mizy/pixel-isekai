// V2 score aggregation. No rendering or asset mutation: consumes measured source/native-frame facts.
// A missing measurement is not zero, not PASS, and never an approved reference.
import assert from 'node:assert/strict';
export const qualityVersion = 'atom-quality-v2.0-draft.1';
export const dimensions = Object.freeze({ T: 15, G: 25, A: 25, D: 15, M: 15, V: 5 });
export const metricSpecs = Object.freeze({
  'texture.integrity': { dimension: 'T', unit: 'boolean', required: true },
  'texture.isolated': { dimension: 'T', unit: 'percent', required: true, lower: [0.1, 0.5, 2] },
  'texture.holes': { dimension: 'T', unit: 'percent', required: true, lower: [0.2, 1, 4] },
  'texture.fringe': { dimension: 'T', unit: 'percent', required: true, lower: [1, 5, 20] },
  'texture.density': { dimension: 'T', unit: 'native/logical pixel ratio', required: true },
  'geometry.rect': { dimension: 'G', unit: 'boolean', required: true },
  'geometry.anchor': { dimension: 'G', unit: 'logical px', required: true, lower: [1, 2, 4] },
  'geometry.interface': { dimension: 'G', unit: 'percent/px', required: true },
  'assembly.contribution': { dimension: 'A', unit: 'boolean', required: true },
  'assembly.requiredVisibility': { dimension: 'A', unit: 'percent occlusion', required: true },
  'assembly.requiredCoverage': { dimension: 'A', unit: 'percent missing', required: true },
  'assembly.connection': { dimension: 'A', unit: 'logical px', required: true },
  'assembly.compatibility': { dimension: 'A', unit: 'percent', required: true },
  'direction.source': { dimension: 'D', unit: 'boolean', required: true },
  'direction.native': { dimension: 'D', unit: 'boolean', required: true },
  'direction.consistency': { dimension: 'D', unit: 'ratio', required: true },
  'motion.continuity': { dimension: 'M', unit: 'logical px', required: true },
  'motion.binding': { dimension: 'M', unit: 'logical px', required: true },
  'motion.coverage': { dimension: 'M', unit: 'percent', required: true },
  'visual.readability': { dimension: 'V', unit: 'normalized', required: true },
});
const round = (n) => Math.round(n * 100) / 100;
export function lowerScore(value, [ideal, warning, fail]) {
  assert(Number.isFinite(value) && value >= 0 && ideal >= 0 && ideal < warning && warning < fail);
  if (value <= ideal) return 100;
  if (value <= warning) return round(100 - (value - ideal) / (warning - ideal) * 20);
  if (value < fail) return round(80 - (value - warning) / (fail - warning) * 80);
  return 0;
}
export function robustScore(values) {
  assert(values.length && values.every((v) => Number.isFinite(v) && v >= 0 && v <= 100));
  const a = [...values].sort((x, y) => x - y);
  const median = (a[Math.floor((a.length - 1) / 2)] + a[Math.ceil((a.length - 1) / 2)]) / 2;
  const low = a.slice(0, Math.max(1, Math.ceil(a.length / 10)));
  return round(median * .5 + low.reduce((x, y) => x + y, 0) / low.length * .3 + a[0] * .2);
}
export function grade(score) {
  if (score === null) return null;
  return score >= 95 ? 'S' : score >= 90 ? 'A' : score >= 80 ? 'B' : 'C';
}
export function measure(id, value, sample, { score, hard = false, reason, unit } = {}) {
  const spec = metricSpecs[id];
  assert(spec && Number.isFinite(value) && typeof sample === 'string' && sample);
  const numeric = score ?? (spec.lower ? lowerScore(value, spec.lower) : undefined);
  assert(Number.isFinite(numeric) && numeric >= 0 && numeric <= 100, id);
  return { id, value, score: round(numeric), unit: unit ?? spec.unit, sample, hard, reason: reason ?? null };
}
/** Calculate a single independent asset. N/A must be justified by an explicit approved contract. */
export function scoreAtom({ id, slot, measurements, exclusions = {}, reference = null, legacyHard = [], durationMs = null }) {
  assert(typeof id === 'string' && id && typeof slot === 'string' && slot);
  const approved = reference?.status === 'approved';
  if (approved) {
    assert(typeof reference.id==='string'&&reference.id&&reference.version!==undefined&&reference.expectedSamples,
      'approved reference requires an independent explicit sample contract');
  }
  for (const id of Object.keys(exclusions)) assert(Object.hasOwn(metricSpecs,id),'unknown exclusion '+id);
  const groups = Object.fromEntries(Object.keys(dimensions).map((d) => [d, []]));
  const byMetric = new Map();
  const hardFailures = [...legacyHard];
  const seen = new Set();
  for (const row of measurements) {
    const spec = metricSpecs[row.id];
    const key = row.id + ':' + row.sample;
    assert(spec && Number.isFinite(row.value) && Number.isFinite(row.score) && row.score >= 0 && row.score <= 100 && !seen.has(key), key);
    seen.add(key);
    if (row.hard) hardFailures.push({ metric: row.id, sample: row.sample, reason: row.reason ?? 'hard failure' });
    if (!byMetric.has(row.id)) byMetric.set(row.id, []);
    byMetric.get(row.id).push(row);
  }
  for (const [id, spec] of Object.entries(metricSpecs)) {
    const rows = byMetric.get(id);
    const exclusion = exclusions[id];
    if (exclusion) assert((approved || reference?.status==='candidate'&&reference.exclusions?.[id]===exclusion) && typeof exclusion === 'string' && exclusion.trim() && !rows, 'unapproved N/A ' + id);
    const expected = reference?.expectedSamples?.[id];
    if (approved && !exclusion)
      assert(Array.isArray(expected)&&expected.length&&new Set(expected).size===expected.length&&expected.every(x=>typeof x==='string'&&x),
        'approved contract missing sample plan '+id);
    const missingSamples=expected?.filter(sample=>!rows?.some(row=>row.sample===sample))??[];
    const result = rows ? {
      id, status: missingSamples.length || expected?.length===0&&!exclusion ? 'PARTIAL' : 'MEASURED', score: robustScore(rows.map((r) => r.score)),
      samples: rows.length, expectedSamples:expected?.length??null,missingSamples,
      coverage:expected?.length ? (expected.length-missingSamples.length)/expected.length : expected?.length===0?0:1,
      worst: [...rows].sort((a, b) => a.score - b.score)[0],
      measurements: rows,
    } : { id, status: exclusion ? 'N/A' : 'PENDING', reason: exclusion ?? 'not measured',missingSamples,coverage:0 };
    groups[spec.dimension].push(result);
  }
  const summary = {};
  let weightedScore = 0, possible = 0, completedWeight = 0, provisionalWeight = 0;
  for (const [dim, metrics] of Object.entries(groups)) {
    const applicable = metrics.filter((m) => m.status !== 'N/A');
    const measured = applicable.filter((m) => m.status === 'MEASURED'||m.status==='PARTIAL');
    const complete = applicable.length > 0 && applicable.every(m=>m.status==='MEASURED');
    const measuredCoverage=measured.reduce((n,m)=>n+m.coverage,0);
    const observed = measuredCoverage ? round(measured.reduce((n,m) => n + m.score*m.coverage, 0) / measuredCoverage) : null;
    const coverage = applicable.length ? measuredCoverage / applicable.length : 1;
    summary[dim] = { weight: dimensions[dim], score: complete ? observed : null, observed, coverage: round(coverage * 100), metrics };
    if (applicable.length === 0) continue;
    possible += dimensions[dim];
    if (complete) completedWeight += dimensions[dim];
    // Partial dimensions contribute only by measured metric coverage, not full dimension weight.
    if (measured.length) {
      weightedScore += observed * dimensions[dim] * coverage;
      provisionalWeight += dimensions[dim] * coverage;
    }
  }
  const observedScore = provisionalWeight ? round(weightedScore / provisionalWeight) : null;
  const candidateScore = possible > 0 && completedWeight === possible ? observedScore : null;
  const score = approved ? candidateScore : null;
  const level = grade(score);
  const belowFloor=Object.entries(summary).filter(([k,v])=>v.score!==null&&v.score<80).map(([k,v])=>({dimension:k,score:v.score,required:80}));
  const candidateEligible=candidateScore!==null&&candidateScore>=90&&!hardFailures.length&&!belowFloor.length;
  const status = hardFailures.length ? 'FAIL' : score === null ? 'PENDING' : score >= 90 && !belowFloor.length ? 'PASS' : score >= 80 ? 'REVIEW' : 'FAIL';
  return { id, slot, reference, status, grade: level, score, candidateScore, candidateGrade:grade(candidateScore),candidateEligible,belowFloor, observedScore,
    coverage: possible ? round(provisionalWeight / possible * 100) : 0,
    durationMs, hardFailures, dimensions: summary };
}
