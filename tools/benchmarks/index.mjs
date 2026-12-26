// These browser functions stay inert offline. Their inputs use deterministic
// index sequences (no RNG seed parameter). Keep the workload checks beside them.
import { benchmarkCandidates } from '../../tests/performance/candidates.mjs';
import { benchmarkResident } from '../../tests/performance/resident.mjs';
import { verifyForecast } from '../../tests/performance/forecast.mjs';

export const workloads = Object.freeze({
  candidates: benchmarkCandidates,
  resident: benchmarkResident,
  forecast: verifyForecast,
});

export function matchesWorkload(report) {
  const same = (actual, expected) =>
    actual.length === expected.length && expected.every((v, i) => v === actual[i]);
  if (Array.isArray(report.results)) {
    return same(report.results.map(r => r.count), [65, 1025, 8193]) &&
      report.results.every(r => r.targets === 67);
  }
  if (Array.isArray(report.rows)) {
    const sizes = [44, 4097, 100003];
    return report.rows.length === 6 && ['particles', 'timers'].every(kind =>
      same(report.rows.filter(r => r.kind === kind && r.samples === 24).map(r => r.count), sizes));
  }
  return report.shots === 700 && report.actors === 800;
}
