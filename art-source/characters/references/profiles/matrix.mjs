// Summarize V2 samples without promoting a probe to a compatibility approval.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
const batch = process.argv[2];
assert(/^[a-zA-Z0-9_-]+$/.test(batch ?? ''), 'Expected a local benchmark batch name');
const read = (file) => readFileSync(resolve('.verify/atoms', batch, file));
const json = (file) => JSON.parse(read(file));
const dir = process.argv[3];
const path = (file) => (dir ? resolve(dir, file) : new URL(file, import.meta.url));
const save = (file, data) => writeFileSync(path(file), data);
const { rows, catalog } = JSON.parse(readFileSync(path('snapshot.json')));
const hosts = rows.map((r) => r.body);
const report = json('report.json'),
  quality = json('quality.json'),
  pairs = json('compatibility-quality.json').pairs;
assert.equal(report.scope, 'full');
assert(['quick', 'batch', 'full'].includes(report.profile));
const directions =
  report.profile === 'quick'
    ? ['down', 'se', 'up']
    : ['down', 'se', 'right', 'ne', 'up', 'nw', 'left', 'sw'].sort();
assert(quality.assets.length > 0 && quality.assets.length === quality.assetCount);
assert.deepEqual([...report.bodyScope].sort(), [...hosts].sort());
const cast = JSON.parse(readFileSync('art-source/characters/cast.json'));
const keys = new Set();
const table = [
  ['slot', 'id', 'body', 'base', 'directCast', 'directions', 'minReadability', 'worstSample', 'approval'],
];
const issues = [],
  slots = {};
for (const a of quality.assets) {
  const id = a.slot + '/' + a.id;
  assert(!keys.has(id));
  keys.add(id);
  slots[a.slot] = (slots[a.slot] ?? 0) + 1;
  const detail = JSON.parse(gunzipSync(read(a.detail)));
  assert.equal(detail.id, a.id);
  assert.equal(detail.slot, a.slot);
  const samples = detail.dimensions.V.metrics.find((m) => m.id === 'visual.readability').measurements;
  for (const { body, profile } of rows) {
    const list = samples.filter((m) => m.sample.startsWith(body + '/'));
    assert.deepEqual(
      list.map((m) => m.sample).sort(),
      directions.map((d) => body + '/' + d + '/run:.25').sort(),
    );
    assert(list.every((m) => Number.isFinite(m.score)));
    const worst = list.reduce((x, y) => (x.score <= y.score ? x : y));
    const ids = Object.values(cast)
      .filter((r) => r.body === body && r.slots[a.slot] === a.id)
      .map((r) => r.id);
    table.push([
      a.slot,
      a.id,
      body,
      profile.base,
      ids.join('|'),
      list.length,
      worst.score,
      worst.sample,
      'unreviewed',
    ]);
    for (const m of list) if (m.score === 0) issues.push({ id, body, sample: m.sample, reason: m.reason });
  }
}
if (catalog) {
  assert.deepEqual(
    keys,
    new Set(Object.entries(catalog).flatMap(([s, ids]) => ids.map((id) => s + '/' + id))),
  );
  const { pairMatrix } =
    await import('../../../../.agents/skills/pixel-benchmark/scripts/atom-compatibility.mjs');
  const expected = pairMatrix(
    Object.fromEntries(
      Object.entries(catalog).map(([s, ids]) => [s, Object.fromEntries(ids.map((id) => [id, true]))]),
    ),
    report.profile,
  );
  assert.deepEqual(pairs.map((p) => p.key).sort(), expected.map((p) => p.key).sort());
}
const expectedSamples = hosts.flatMap((body) => directions.map((d) => body + '/' + d)).sort();
for (const pair of pairs)
  assert.deepEqual(pair.records.map((m) => m.host + '/' + m.direction).sort(), expectedSamples, pair.key);
const records = pairs.flatMap((p) => p.records);
const proportions = report.rows.filter(r => r.id === 'CAST-001');
assert.deepEqual(proportions.map(r => r.target).sort(), Object.values(cast)
  .filter(r => !['child', 'quadruped'].includes(r.body)).map(r => r.id).sort(), '成年角色评分缺失');
const summary = {
  proportions: proportions.map(({ target, metrics }) => ({ target, ...metrics })),
  batch,
  revision: report.revision,
  profile: report.profile,
  hosts,
  slots,
  assets: quality.assets.length,
  rows: table.length - 1,
  assetStatuses: quality.counts,
  candidateEligible: quality.assets.filter((a) => a.candidateEligible).length,
  pairs: pairs.length,
  pairSamples: records.length,
  pairHardFailures: records.filter((r) => r.measurement?.hard).length,
  ...(dir ? { pairUnmeasured: records.filter((r) => !r.measurement).length } : {}),
  checks: Object.fromEntries(
    ['PASS', 'REVIEW', 'PENDING', 'FAIL'].map((s) => [s, report.rows.filter((r) => r.status === s).length]),
  ),
  failed: report.rows
    .filter((r) => r.status === 'FAIL')
    .map(({ target, id, metrics }) => ({ target, id, first: metrics.frames?.[0] })),
  zeroReadability: issues,
};
assert.equal(table.length - 1, keys.size * hosts.length);
save(
  'matrix.csv',
  table.map((r) => r.map((x) => '"' + String(x).replaceAll('"', '""') + '"').join(',')).join('\n') + '\n',
);
save('audit.json', JSON.stringify(summary, null, 2) + '\n');
console.log({ ...summary, zeroReadability: issues.length });
