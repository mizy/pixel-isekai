import { axis } from '../../../../art-source/characters/references/profiles/standards/registry.mjs';

export function landmarks(stack) {
  const find = (k) => stack.find((p) => p.name === k);
  const end = (k) => find(k).y + find(k).tile.height;
  return {
    x: axis,
    top: Math.min(...stack.map((p) => p.y)),
    crown: find('head').y,
    chin: end('head'),
    belt: find('skirt').y,
    hem: end('skirt'),
    boots: find('nearShoe-shaft').y,
    floor: Math.max(end('nearShoe'), end('farShoe')),
  };
}

export function alignment(actual, target, ratio) {
  const errors = [];
  const heads = (a) => (a.floor - a.crown) / (a.chin - a.crown);
  for (const [name, m] of Object.entries({ reference: target, assembly: actual })) {
    const value = heads(m);
    if (!Number.isFinite(value) || Math.abs(value - ratio) > 0.1)
      errors.push({ issue: 'head-ratio', name, value, ratio });
  }
  for (const name of ['crown', 'chin', 'belt', 'hem', 'boots', 'floor']) {
    const delta = actual[name] - target[name];
    if (!Number.isFinite(delta) || Math.abs(delta) > 2) errors.push({ issue: 'landmark-drift', name, delta });
  }
  return { actual, target, ratio, errors };
}
