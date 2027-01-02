import profiles from '../../../../art-source/actor-parts/bodies/profiles.json' with { type: 'json' };
import { deflateSync, inflateSync } from 'node:zlib';
function silhouette(look) {
  const bits = Buffer.alloc(Math.ceil(look.owner.length / 8));
  look.owner.forEach((id, i) => {
    if (id) bits[i >> 3] |= 1 << (i % 8);
  });
  return deflateSync(bits).toString('base64');
}
function iou(a, b) {
  const x = inflateSync(Buffer.from(a, 'base64')),
    y = inflateSync(Buffer.from(b, 'base64'));
  if (x.length !== y.length) return 0;
  let overlap = 0,
    total = 0;
  for (let i = 0; i < x.length; i++)
    for (let bit = 1; bit <= 128; bit *= 2) {
      if ((x[i] | y[i]) & bit) total++;
      if (x[i] & y[i] & bit) overlap++;
    }
  return total ? overlap / total : 0;
}
import { bounds, union, diagnostic, rasterizer } from './atom-layers.mjs';
import { armReview } from './atom-arms.mjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { targetHeads } from '../../pixel-character-factory/scripts/proportions.mjs';

export function compareReference(views, ref) {
  if (ref.status !== 'approved' || ref.views?.length !== 8 || views.length !== 8)
    return ['unapproved-or-incomplete'];
  const errors = [];
  for (const [i, v] of views.entries()) {
    const golden = ref.views[i];
    if (!v || !golden) {
      errors.push(i + '/missing');
      continue;
    }
    if (!golden.mask || !v.mask || iou(v.mask, golden.mask) < 0.97) errors.push(i + '/silhouette');
    for (const k of ['skull', 'body', 'hair', 'hat', 'top']) {
      const a = v[k],
        b = golden[k];
      if (!a && !b) continue;
      if (
        !a ||
        !b ||
        Math.abs(a.w - b.w) > Math.max(1, b.w * 0.08) ||
        Math.abs(a.h - b.h) > Math.max(1, b.h * 0.05)
      )
        errors.push(i + '/' + k);
    }
    for (const [joint, [x, y]] of Object.entries(golden.joints)) {
      const point = v.joints[joint];
      if (!point || Math.hypot(point[0] - x, point[1] - y) > 2) errors.push(i + '/' + joint);
    }
  }
  return errors;
}
const rules = JSON.parse(readFileSync(new URL('./atom-references.json', import.meta.url)));
const round = (x) => +x.toFixed(3);
const span = (a) => round((Math.max(...a) - Math.min(...a)) / Math.max(...a));
const box = (f, ...names) => bounds(union(f, ...names));
export function proportions(base, look) {
  const skull = box(base, 'head'),
    head = box(look, 'head'),
    hair = box(look, 'hair'),
    hat = box(look, 'hat');
  const top = box(look, 'head', 'hair', 'hat'),
    body = box(base, 'body');
  const feet = box(
    base,
    'near',
    'far',
    'nearBoot',
    'farBoot',
    'nearShoe',
    'farShoe',
    'nearBootShoe',
    'farBootShoe',
  );
  if (!skull || !feet || !top || !body) return null;
  const height = feet.bottom - skull.y;
  const joints = Object.fromEntries(base.layers.map(({ layer: l }) => [l.name, [round(l.x), round(l.y)]]));
  const shoulder = Math.abs(joints.nearArm[0] - joints.farArm[0]);
  const lengths = {};
  for (const side of ['near', 'far']) {
    const arm = joints[side + 'Arm'],
      elbow = joints[side + 'Hand'];
    const hand = box(base, side + 'Hand'),
      leg = box(base, side, side + 'Boot');
    lengths[side] = {
      upper: round(Math.hypot(arm[0] - elbow[0], arm[1] - elbow[1])),
      forearm: hand?.h,
      leg: leg?.h,
      handWidth: hand?.w,
    };
  }
  return {
    mask: silhouette(look),
    lengths,
    skull,
    head,
    hair,
    hat,
    body,
    feet,
    top,
    height,
    joints,
    ratio: round(height / skull.h),
    visualRatio: round((feet.bottom - top.y) / top.h),
    shoulderRatio: round(shoulder / skull.w),
    neckOffset: round(Math.abs(skull.x + skull.w / 2 - joints.body[0]) / height),
    waist: round((joints.near[1] + joints.far[1]) / 2),
    floor: feet.bottom,
  };
}
export function reviewBody(views, target) {
  if (views.length !== 8 || views.some((v) => !v)) return ['missing-view'];
  const faults = [];
  if (Math.abs(views[0].ratio - target) > 0.08) faults.push('head-ratio');
  if (views[0].neckOffset > 0.02) faults.push('neck-centre');
  if (span(views.map((v) => v.height)) > 0.03) faults.push('height-turn');
  if (span(views.map((v) => v.skull.h)) > 0.03) faults.push('skull-turn');
  const floors = views.map((v) => v.floor);
  if (Math.max(...floors) - Math.min(...floors) > 2) faults.push('foot-drift');
  for (const key of ['waist', 'shoulder']) {
    const vals = views.map((v) =>
      key === 'waist' ? v.waist : (v.joints.farArm[1] + v.joints.nearArm[1]) / 2,
    );
    if (Math.max(...vals) - Math.min(...vals) > views[0].height * 0.03) faults.push(key + '-turn');
  }
  const limbs = views[0].lengths;
  for (const k of ['upper', 'forearm', 'leg', 'handWidth']) {
    const pair = [limbs.near[k], limbs.far[k]];
    if (
      pair.some((n) => !n) ||
      Math.abs(pair[0] - pair[1]) > Math.max(1, Math.max(...pair) * (k === 'handWidth' ? 0.08 : 0.03))
    )
      faults.push('asymmetry-' + k);
  }
  for (const [a, b] of [
    [1, 7],
    [2, 6],
    [3, 5],
  ])
    if (['head', 'hair', 'hat'].some((k) => Math.abs((views[a][k]?.h ?? 0) - (views[b][k]?.h ?? 0)) > 2))
      faults.push('mirror-height');
  return faults;
}
export function bodyBench({ drawSkin, check, out, directions, sample }) {
  const raster = rasterizer(drawSkin);
  const candidates = {};
  mkdirSync(out + 'diagnostics', { recursive: true });
  function actor(cell, recipe) {
    const views = [],
      frames = [],
      saved = new Set(),
      dirBases = [];
    const id = recipe.id;
    function inspect(rig, i, stride) {
      const frame = raster(rig),
        dir = directions[i],
        running = stride !== null;
      const result = armReview(frame, dir, running);
      const marks = result.problems.map((p) => p.bone);
      const evidence =
        'diagnostics/' + id + '-' + dir + '-' + (running ? Math.round(10000 * stride) : 'idle');
      const row = { dir, stride, ...result };
      const key = dir + ':' + result.problems.map((p) => p.reason).join(',');
      if (!running || (marks.length && !saved.has(key))) {
        saved.add(key);
        diagnostic(
          drawSkin,
          frame,
          running ? raster(sample(cell, {}, i, stride)) : dirBases[i],
          marks,
          out + evidence + '.png',
        );
        row.evidence = evidence + '.png';
        const layers = frame.layers.map(({ id, group, mask, visible, layer: l }) => ({
          id,
          group,
          name: l.name,
          uv: [l.part.x, l.part.y, l.part.width, l.part.height],
          pivot: [l.x, l.y],
          area: mask.size,
          visible,
          bounds: bounds(mask),
        }));
        writeFileSync(out + evidence + '.json', JSON.stringify(layers, null, 2));
      }
      frames.push(row);
      return frame;
    }
    for (let i = 0; i < 8; i++) {
      const base = raster(sample(cell, {}, i, null));
      dirBases.push(base);
      const look = inspect(sample(cell, recipe.slots, i, null), i, null);
      views.push(proportions(base, look));
    }
    const target = profiles[recipe.body]?.displayHeads ?? targetHeads(recipe.body);
    const accepted = rules.approved[id];
    if (accepted)
      check('ATM-008', id, compareReference(views, accepted).length === 0, {
        issues: compareReference(views, accepted),
      });

    const reasons = reviewBody(views, target);
    check('ATM-005', id, !reasons.length, { body: recipe.body, target, views, reasons });
    if (!accepted && rules.candidates.includes(id)) {
      candidates[id] = { status: 'pending', body: recipe.body, views };
      check('ATM-008', id, null, { reason: 'awaiting-approval' });
    }
    return {
      inspect,
      finish() {
        const offenders = frames.filter((r) => r.problems.length);
        const errors = offenders.filter((f) => f.problems.some((p) => p.severity === 'error'));
        check('ATM-007', id, !errors.length, {
          frames: errors.map((f) => [
            f.dir,
            f.stride,
            f.problems.filter((p) => p.severity === 'error').map((p) => p.reason),
          ]),
        });
        check('ATM-006', id, !offenders.some((f) => f.problems.some((p) => p.severity === 'review')), {
          count: frames.length,
          offenders,
        });
      },
    };
  }
  return {
    actor,
    finish() {
      writeFileSync(out + 'candidates.json', JSON.stringify(candidates, null, 2));
    },
  };
}
