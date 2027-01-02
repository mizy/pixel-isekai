import assert from 'node:assert/strict';

import {
  proportionStatus,
  registry,
  runtimeProfiles,
  targets,
  directions,
} from '../../../../art-source/characters/references/profiles/standards/registry.mjs';
export const bodies = runtimeProfiles()
  .map((p) => p.id)
  .sort((a, b) => ['female', 'male'].indexOf(b) - ['female', 'male'].indexOf(a));
export const views = directions;
export function options([batch, profile = 'quick', ...args]) {
  assert(/^[a-z0-9_-]{1,80}$/i.test(batch ?? ''), 'Expected a named batch');
  assert(['refs', 'quick', 'batch', 'full'].includes(profile), 'Unknown profile');
  const result = { batch, profile };
  for (const arg of args) {
    const match = /^--(face|body|layer)=(.+)$/.exec(arg);
    assert(match && !Object.hasOwn(result, match[1]), 'Invalid or duplicate option ' + arg);
    result[match[1]] = match[2];
  }
  if (result.layer) assert(/^[a-zA-Z0-9_-]+=.+$/.test(result.layer), 'Expected --layer=id=path');
  return result;
}

// The plan is a restricted CSV with identifiers only, no embedded commas.
export function plan(csv, rows, types = registry()) {
  assert.deepEqual(
    csv.trim().split(/\r?\n/).sort(),
    targets(types).trim().split('\n').sort(),
    'Reference plan differs from registry',
  );
  const [header, ...lines] = csv.trim().split(/\r?\n/);
  assert.equal(header, 'profile,base,reference,role,reference_status,heads_target,comparison,fit_focus');
  const seen = new Set(),
    tasks = [];
  assert.deepEqual(
    rows.map((r) => r.body).sort(),
    types
      .filter((p) => p.runtime)
      .map((p) => p.id)
      .sort(),
  );
  for (const line of lines) {
    const fields = line.split(',');
    assert.equal(fields.length, 8);
    const [profile, base, id, role, state, heads, comparison, focus] = fields;
    const host = rows.find((r) => r.body === profile);
    const spec = types.find((p) => p.id === profile);
    assert(spec && (!spec.runtime || host?.profile.base === base), 'Unknown host or base ' + id);
    assert(id && !seen.has(id), 'Duplicate or empty reference ' + id);
    seen.add(id);
    assert(['front-assembly-only', 'proposed'].includes(state), 'Unknown reference state');
    if (state === 'front-assembly-only') assert(id === 'F0' && profile === 'female' && Number(heads) === 3.5);
    else assert.equal(heads, '', 'Unapproved target must remain blank');
    for (const view of views) {
      const ready = state === 'front-assembly-only' && view === 'down';
      tasks.push({
        id,
        profile,
        base,
        role,
        view,
        comparison,
        focus,
        heads: ready ? Number(heads) : null,
        assembly: ready ? 'reference' : 'missing',
        anatomy: role === 'standard' ? 'review' : 'missing',
        candidate:
          role === 'standard'
            ? {
                proportions: proportionStatus(spec),
                ratio: spec.height / spec.head,
                rig: id + '/rig.json',
                atlas: id + '/' + view + '.png',
              }
            : null,
        motion: 'pending',
        next: ready
          ? '复核五官和关节点位'
          : role === 'standard'
            ? '复核五向关节和遮挡'
            : '标准样本确认后补边界样本',
      });
    }
  }
  for (const { id: profile, variants } of types) {
    const group = tasks.filter((t) => t.profile === profile && t.view === 'down');
    const standards = group.filter((t) => t.role === 'standard');
    assert.equal(standards.length, 1, profile);
    assert(
      group.length === variants.length + 1 &&
        group.every((t) => t.role === 'standard' || t.comparison === standards[0].id),
      'Missing or mismatched variant ' + profile,
    );
  }
  return tasks;
}

export function diagnostics(audit) {
  const work = audit.failed.map((f) => ({
    priority: 'P0',
    test: f.id,
    subject: f.target,
    first: f.first,
    action: f.id === 'ATM-007' ? '复查首个异常相位和相邻帧的手臂层序，不移动整人' : '复查原始失败证据',
  }));
  const byAsset = new Map();
  for (const s of audit.zeroReadability) {
    const key = s.body + '/' + s.id;
    if (!byAsset.has(key))
      byAsset.set(key, {
        priority: 'P1',
        test: 'visual.readability',
        subject: s.id,
        host: s.body,
        samples: [],
        action: '核对声明范围，比较 64 与 192 像素贡献、邻接遮挡及绑定',
      });
    byAsset.get(key).samples.push({ sample: s.sample, reason: s.reason });
  }
  return [...work, ...byAsset.values()];
}

export function status(audit, missing, failed) {
  if (!audit) return 'REFERENCE_ONLY';
  if (failed || missing.length || audit.checks.FAIL || audit.pairHardFailures || audit.assetStatuses.FAIL)
    return 'FAIL';
  return 'PENDING'; // The reference set still lacks approved multi-view anatomy and motion.
}

// Directional comparisons only. No invented cutoffs for unapproved body targets.
export function lineup(rows) {
  const front = Object.fromEntries(rows.map((r) => [r.body, r.views.find((v) => v.direction === 'down')]));
  const checks = [];
  for (const [a, b, metric] of [
    ['male', 'female', 'height'],
    ['sturdy', 'male', 'shoulderSpan'],
    ...['female', 'male', 'sturdy'].map((id) => [id, 'child', 'height']),
  ]) {
    const gap = front[a][metric] - front[b][metric];
    assert(Number.isFinite(gap), 'Invalid front measurement');
    checks.push({ a, b, metric, gapPx: +gap.toFixed(3), ordered: gap > 0 });
  }
  return checks;
}

export function pointChanges(kind, delta) {
  if (!delta) return [];
  return Object.entries(delta.points)
    .map(([name, p]) => ({
      kind,
      name,
      dx: p[0],
      dy: p[1],
      distance: +Math.hypot(p[0], p[1]).toFixed(3),
    }))
    .filter((p) => p.distance > 0)
    .sort((a, b) => b.distance - a.distance);
}
