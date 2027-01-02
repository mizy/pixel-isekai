import { resolve } from 'node:path';
import { writeFileSync } from 'node:fs';
import { isDeepStrictEqual as same } from 'node:util';
import { createCanvas } from '@napi-rs/canvas';
import { compare, decode, pixels, hash } from './scene-metrics.mjs';
import { reader, spaceProbe } from './scene-probes.mjs';

export function fits(m, p) {
  return (
    !!p &&
    m.acceptedIds.includes(p.id) &&
    ['family', 'support', 'facing'].every((k) => m[k] && m[k] === p[k]) &&
    p.logicalSize.every((n, i) => n > 0 && n <= m.maxSize[i]) &&
    p.footprint.every((n, i) => n >= 0 && n <= m.maxFootprint[i]) &&
    same(p.plug, p.anchor)
  );
}
export function resolveNodes(recipe, parts, variant) {
  const nodes = [];
  for (const layer of recipe.layers) {
    const m = recipe.mounts.find((m) => m.id === layer.mount),
      id = variant.assignments[layer.mount];
    if (!id && m.optional) continue;
    const part = parts.find((p) => p.id === id);
    if (!fits(m, part)) throw Error('invalid socket ' + variant.id + '/' + m.id);
    if (
      m.surface &&
      !recipe.surfaces.some(
        (s) =>
          s.id === m.surface && s.support === part.support && part.footprint.every((n, i) => n <= s.rect[i + 2]),
      )
    )
      throw Error('unsupported load ' + id);
    const box = [...m.point.map((v, i) => v - part.plug[i]), ...part.logicalSize];
    if ([0, 1].some((i) => box[i] < 0 || box[i] + box[i + 2] > recipe.logicalSize[i]))
      throw Error('out of bounds ' + m.id);
    nodes.push({
      box,
      ref: id,
      slot: m.id,
      z: layer.z,
      swap: layer.swap,
      phase: recipe.occlusion.find((o) => o.id === layer.id).phase,
    });
  }
  if (new Set(nodes.map((n) => n.z)).size !== nodes.length) throw Error('duplicate layer order');
  return nodes.sort((a, b) => a.z - b.z);
}
function render(size, nodes, images, d) {
  const c = createCanvas(size[0] * d, size[1] * d);
  for (const { ref, box } of nodes) c.getContext('2d').drawImage(images.get(ref).canvas, ...box.map((v) => v * d));
  return pixels(c);
}
function witness(a, b, front) {
  let count = 0;
  for (let i = 0; i < a.data.length; i += 4)
    if (front.data[i + 3] === 255 && [0, 1, 2].some((k) => a.data[i + k] !== b.data[i + k])) count++;
  return count;
}
async function footprintProbe(r) {
  // Sample local collision at two logical pixels per probe cell, using the production grid and mover.
  const n = 49,
    mid = 24,
    cell = ([x, y]) => [mid + Math.round(x / 2), mid + Math.round(y / 2)];
  const [x, y, w, h] = r.footprint;
  const inside = (a, b, [l, t, w, h]) => a >= l && a < l + w && b >= t && b < t + h;
  const blocked = (i, j) => r.collision.some((rect) => inside((i - mid) * 2, (j - mid) * 2, rect));
  const rows = Array.from({ length: n }, (_, j) =>
    Array.from({ length: n }, (_, i) => (blocked(i, j) ? '#' : '.')).join(''),
  );
  const solid = r.collision.map(([a, b, c, d]) => cell([a + c / 2, b + d / 2]));
  const sortY = cell([0, r.sortPoint[1] - r.anchor[1]])[1];
  const placed = [{ id: 'object', asset: r.id, x: mid - 1, y: sortY - 1, w: 2, h: 1 }];
  const route = r.interactionPoints.map((p) => cell(p.point));
  const space = await spaceProbe({
    asset: r.id,
    plan: { id: 'cart-bench', placed, w: n, h: n, rows, start: [mid, n - 2] },
    route,
    solid,
    sortY,
  });
  const contained = r.collision.every(
    ([a, b, c, d]) => a >= x && b >= y && a + c <= x + w && b + d <= y + h && c > 0 && d > 0,
  );
  return { ok: contained && space.ok, contained, space };
}
export async function assemblyPilot(root, name, out, native, p1) {
  const inputs = {},
    read = reader(resolve(root, 'art-source/scene-kit-v1', name), inputs);
  const { recipe: r, parts, schema } = JSON.parse(read('recipe.json')),
    kit = JSON.parse(read('kit.json')).kit;
  if (schema !== 'scene-assembly-v1' || !r.variants.length) throw Error('assembly v1 required');
  const { images: built } = await native(root, kit);
  const variants = r.variants.map((v) => ({ state: v.id, nodes: resolveNodes(r, parts, v) }));
  const rows = [],
    issues = [],
    replays = [];
  for (const v of variants) {
    const m = kit.modules.find((m) => m.id === r.id + '-' + v.state + '-object');
    if (!m || m.parts.length !== v.nodes.length) throw Error('missing layers ' + v.state);
    for (const k of ['anchor', 'sortPoint', 'logicalSize', 'footprint', 'collision', 'interactionPoints']) {
      if (!same(m.assembly[k], r[k])) issues.push(v.state + ' ' + k);
    }
    for (const [i, node] of v.nodes.entries()) {
      const l = m.parts[i];
      if (
        node.ref !== l.ref ||
        node.slot !== l.mount.id ||
        node.swap !== l.swap ||
        node.phase !== l.phase ||
        node.box.some((n, j) => Math.abs(n - (l.box[j] * r.logicalSize[j % 2]) / (j % 2 ? m.h : m.w)) > 0.01)
      )
        issues.push(v.state + ' layer ' + i);
    }
    const result = compare(
      await decode(read('preview/' + v.state + '-native.png')),
      await decode(built.get('kit-' + m.id)),
    );
    replays.push({ state: v.state, ...result.metrics });
    if (result.metrics.color < 0.9999 || result.metrics.iou < 0.9999) issues.push(v.state + ' factory replay');
  }
  const prefab = kit.prefabs[0];
  const yard = compare(await decode(read('preview/yard-native.png')), await decode(built.get('kit-' + prefab.id)));
  if (yard.metrics.ssim < 0.9999) issues.push('prefab mismatch');
  for (const d of [1, 4]) {
    const images = new Map();
    for (const p of parts) {
      const im = await decode(read('parts/' + p.art + '-' + d + 'x.png'));
      if (
        !same(
          [im.width, im.height],
          p.logicalSize.map((n) => n * d),
        )
      )
        throw Error('wrong density ' + p.id);
      images.set(p.id, im);
    }
    const empty = variants.find((v) => !v.nodes.some((n) => n.slot === 'cargo'));
    if (!empty) throw Error('missing empty control');
    const baseline = render(r.logicalSize, empty.nodes, images, d);
    for (const { state, nodes } of variants) {
      const actual = render(r.logicalSize, nodes, images, d);
      if (!/^[a-z0-9-]+$/.test(state)) throw Error('unsafe variant id');
      writeFileSync(resolve(out, 'pilot-' + state + '-' + d + 'x.png'), actual.canvas.toBuffer('image/png'));
      const golden = await decode(read('preview/' + state + '-' + d + 'x.png'));
      const { metrics, heat } = compare(golden, actual);
      const key = state + '-' + d + 'x';
      if (!/^[a-z0-9-]+$/.test(key)) throw Error('unsafe variant id');
      writeFileSync(resolve(out, key + '-diff.png'), heat);
      const front = render(
        r.logicalSize,
        nodes.filter((n) => n.phase === 'front'),
        images,
        d,
      );
      const cargo = nodes.find((n) => n.slot === 'cargo');
      const damage = witness(actual, baseline, front);
      let negative = null;
      if (cargo) {
        const wrong = render(r.logicalSize, [...nodes.filter((n) => n !== cargo), cargo], images, d);
        negative = witness(wrong, baseline, front);
        const negativeDiff = compare(actual, wrong);
        writeFileSync(resolve(out, key + '-wrong-order.png'), negativeDiff.heat);
        if (!negative) issues.push(key + ' insensitive to z-order');
      }
      if (damage || hash(actual.data) !== hash(golden.data)) issues.push(key + ' replay or occlusion');
      rows.push({ state, d, damage, negative, hash: hash(actual.data), ...metrics });
    }
  }
  const mount = r.mounts.find((m) => m.id === 'cargo');
  const legal = parts.filter((p) => fits(mount, p)).map((p) => p.id);
  const tested = new Set(variants.flatMap((v) => v.nodes.filter((n) => n.slot === 'cargo').map((n) => n.ref)));
  const rejected = parts.filter((p) => !mount.acceptedIds.includes(p.id) && !fits(mount, p));
  const complete =
    legal.length === mount.acceptedIds.length &&
    legal.every((id) => tested.has(id)) &&
    rejected.length > 0 &&
    [1, 4].every((d) => new Set(rows.filter((x) => x.d === d).map((x) => x.hash)).size === variants.length);
  if (!complete) issues.push('incomplete swap coverage');
  const space = p1 ? await footprintProbe(r) : null;
  if (space && !space.ok) issues.push('space');
  return {
    name,
    scope: 'cart v1 pilot, historical replays and probe space only',
    inputs,
    ok: !issues.length,
    issues,
    rows,
    replays,
    legal,
    rejected: rejected.map((p) => p.id),
    yard: yard.metrics,
    space,
  };
}
