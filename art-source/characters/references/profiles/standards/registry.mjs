import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
export const directory = fileURLToPath(new URL('.', import.meta.url));
export const directions = ['down', 'se', 'right', 'ne', 'up'];
export const ground = 980,
  axis = 303;
const positive = (v) => Number.isFinite(v) && v > 0;
export function validate(types) {
  const ids = new Set();
  const unique = (k) => {
    assert(
      typeof k === 'string' && /^[a-zA-Z][a-zA-Z0-9_-]*$/.test(k) && !ids.has(k),
      'Invalid or duplicate id ' + k,
    );
    ids.add(k);
  };
  for (const p of types) {
    unique(p.id);
    unique(p.reference);
    proportionStatus(p);
    if (p.reference === 'F0')
      assert(
        p.face === 'mira' && p.widths.faceWidth === 272 && p.comparison === 'mira' && p.base === 'female',
        'F0 requires Mira v1',
      );
    assert(
      typeof p.runtime === 'boolean' &&
        p.base &&
        p.face &&
        p.comparison &&
        p.focus &&
        Array.isArray(p.variants),
    );
    for (const v of p.variants) {
      unique(v.id);
      assert(v.role && v.role !== 'standard' && v.focus);
    }
    assert(Number.isInteger(p.height) && Number.isInteger(p.head));
    assert(positive(p.head) && p.head < p.height && p.height <= ground);
    for (const k of [
      'faceWidth',
      'neck',
      'shoulders',
      'chest',
      'waist',
      'hips',
      'hipSpan',
      'arm',
      'leg',
      'depth',
    ])
      assert(positive(p.widths[k]), 'Invalid width ' + k);
    const l = p.levels;
    for (const seq of [
      [l.shoulder, l.elbow, l.wrist, l.knee],
      [l.shoulder, l.belt, l.hip, l.knee, l.ankle, p.height - p.head],
    ]) {
      assert(
        seq.every((v, i) => positive(v) && (!i || seq[i - 1] < v)),
        'Invalid joint order ' + p.id,
      );
    }
    assert([p.skin, p.accent].every((c) => /^#[a-f0-9]{6}$/i.test(c)));
  }
  assert(types.length);
  return types;
}
export function registry(folder = join(directory, 'types')) {
  return validate(
    readdirSync(folder)
      .filter((f) => f.endsWith('.json'))
      .sort()
      .map((f) => JSON.parse(readFileSync(join(folder, f)))),
  );
}
export const runtimeProfiles = () => registry().filter((p) => p.runtime);
export function skeleton(p, dir) {
  const index = directions.indexOf(dir);
  assert(index >= 0);
  const rad = (index * Math.PI) / 4,
    c = Math.cos(rad),
    s = Math.sin(rad);
  const w = p.widths,
    l = p.levels,
    top = ground - p.height,
    chin = top + p.head;
  const bones = {},
    round = (v) => +v.toFixed(2) || 0;
  function add(id, parent, x, y, z = 0) {
    const xy = [round(axis + c * x + s * z), round(chin + y)];
    const anchor = parent ? bones[parent].xy : [0, 0];
    bones[id] = { parent, xy, local: xy.map((v, i) => round(v - anchor[i])), depth: round(c * z - s * x) };
  }
  add('root', null, 0, l.hip);
  add('waist', 'root', 0, l.belt);
  add('chest', 'waist', 0, l.shoulder);
  add('neck', 'chest', 0, 0);
  add('crown', 'neck', 0, -p.head);
  for (const [side, sign] of [
    ['far', 1],
    ['near', -1],
  ]) {
    const reach = Math.max(w.shoulders / 2 + w.arm * 0.52, w.hips / 2 + w.arm * 0.48);
    const h = w.hipSpan / 2;
    add(side + 'Shoulder', 'chest', (sign * w.shoulders) / 2, l.shoulder);
    add(side + 'Elbow', side + 'Shoulder', sign * reach, l.elbow, -w.arm * 0.14);
    add(side + 'Wrist', side + 'Elbow', sign * (reach + w.arm * 0.55), l.wrist, w.arm * 0.22);
    add(side + 'Grip', side + 'Wrist', sign * (reach + w.arm * 0.64), l.wrist + w.arm * 0.55, w.arm * 0.28);
    add(side + 'Hip', 'root', sign * h, l.hip);
    add(side + 'Knee', side + 'Hip', sign * h, l.knee, w.leg * 0.07);
    add(side + 'Ankle', side + 'Knee', sign * h * 1.08, l.ankle);
    add(side + 'Sole', side + 'Ankle', sign * h * 1.08, p.height - p.head, w.leg * 0.43);
  }
  return { bones, c, s, top, chin };
}

// Only the historical Mira assembly has approval. No anatomy inherits it.
export function targets(types = registry()) {
  const rows = ['profile,base,reference,role,reference_status,heads_target,comparison,fit_focus'];
  for (const p of validate(types)) {
    const mira = p.id === 'female' && p.reference === 'F0' && p.comparison === 'mira' && p.base === 'female';
    rows.push(
      [
        p.id,
        p.base,
        p.reference,
        'standard',
        mira ? 'front-assembly-only' : 'proposed',
        mira ? 3.5 : '',
        p.comparison,
        p.focus,
      ].join(','),
    );
    for (const v of p.variants)
      rows.push([p.id, p.base, v.id, v.role, 'proposed', '', p.reference, v.focus].join(','));
  }
  return rows.join('\n') + '\n';
}

const approved = JSON.parse(readFileSync(join(directory, 'proportions.json')));
export function proportionStatus(p) {
  const record = Object.hasOwn(approved, p.reference) ? approved[p.reference] : null;
  if (!record) return 'review';
  const { status = 'confirmed', ...dimensions } = record;
  assert.deepEqual(
    { id: p.id, height: p.height, head: p.head, heads: p.height / p.head },
    dimensions,
    'Approved proportions changed: ' + p.reference,
  );
  return status;
}
