import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { directions } from './registry.mjs';
const styles = JSON.parse(readFileSync(new URL('fitting.json', import.meta.url)));
export function styleFit(id, slot, dir) {
  const cfg = styles[id]?.[slot];
  const { scaleX = 1, scaleY = 1, offsetX = 0, offsetY = 0 } = { ...cfg, ...cfg?.views?.[dir] };
  assert(
    directions.includes(dir) &&
      [scaleX, scaleY].every((v) => Number.isFinite(v) && v > 0) &&
      [offsetX, offsetY].every(Number.isFinite),
  );
  return { scaleX, scaleY, offsetX, offsetY };
}

// An item is already style-calibrated in the source kit. Apply only the
// host and optional host-specific corrections here, once per binding.
export function bindPart(id, item, source, host, dir, adjust = true) {
  const a = source.views[dir],
    b = host.views[dir];
  const from = source.spec.widths,
    to = host.spec.widths;
  const angle = (directions.indexOf(dir) * Math.PI) / 4;
  const project = (w, d) => Math.hypot(w * Math.cos(angle), d * Math.sin(angle));
  const ratio = (key) => to[key] / from[key];
  const depthRatio = (key) => project(to[key], to.depth) / project(from[key], from.depth);
  const bone = (v, k) => v.bones[k].xy;
  const height = (v, k, l) => bone(v, l)[1] - bone(v, k)[1];
  const span = (k, l) => height(b, k, l) / height(a, k, l);
  const width = (v) => v.layers.find((l) => l.name === 'head').bounds[2];
  const swap =
    (bone(a, 'nearShoulder')[0] - bone(a, 'farShoulder')[0]) *
      (bone(b, 'nearShoulder')[0] - bone(b, 'farShoulder')[0]) <
    0;
  const pivot = swap ? item.pivot.replace(/^(near|far)/, (s) => (s === 'near' ? 'far' : 'near')) : item.pivot;
  let sx = 1,
    sy = 1,
    dx = 0,
    dy = 0,
    turn = item.angle;
  if (adjust) {
    switch (item.slot) {
      case 'face':
      case 'hair':
      case 'hat':
        sx = width(b) / width(a);
        sy = host.spec.head / source.spec.head;
        break;
      case 'glove':
        sx = sy = ratio('arm');
        break;
      case 'coat': {
        if (id.endsWith('-scarf')) {
          // Grade the free tail with stature, while the knot follows the projected shoulder.
          sx = sy = host.spec.height / source.spec.height;
          dx = (sx - depthRatio('shoulders')) * item.localPivot[0];
        } else if (item.pivot.endsWith('Shoulder')) {
          const arm = (v, k) => {
            const [x, y] = bone(v, k),
              [u, t] = bone(v, k.replace('Shoulder', 'Wrist'));
            return { length: Math.hypot(u - x, t - y), rotation: -Math.atan2(u - x, t - y) };
          };
          const old = arm(a, item.pivot),
            next = arm(b, pivot);
          sx = ratio('arm');
          sy = next.length / old.length;
          turn += next.rotation - old.rotation;
        } else if (pivot === 'waist') {
          sx = depthRatio('waist');
          sy = span('waist', 'root');
        } else {
          sx = (depthRatio('chest') + depthRatio('shoulders')) / 2;
          sy = span('neck', 'waist');
          // Keep the collar on the neck and the belt on the waist.
          dy = height(a, 'neck', 'chest') * sy - height(b, 'neck', 'chest');
        }
        break;
      }
      case 'skirt':
      case 'socks':
        sx = depthRatio('hips');
        sy = span('waist', 'nearAnkle');
        break;
      case 'shoes': {
        const sole = pivot.replace('Ankle', 'Sole');
        sx = ratio('leg');
        sy = height(b, pivot, sole) / height(a, item.pivot, item.pivot.replace('Ankle', 'Sole'));
        break;
      }
      default:
        throw Error('Unknown item slot ' + item.slot);
    }
  }
  const tweak = adjust ? host.spec.fittings?.[id] : null;
  const { scaleX = 1, scaleY = 1, offsetX = 0, offsetY = 0 } = { ...tweak, ...tweak?.views?.[dir] };
  const fit = { scaleX: sx * scaleX, scaleY: sy * scaleY, offsetX: offsetX + dx, offsetY: dy + offsetY };
  assert(
    [fit.scaleX, fit.scaleY].every((v) => Number.isFinite(v) && v > 0) &&
      [turn, fit.offsetX, fit.offsetY].every(Number.isFinite),
    'Invalid fit ' + id,
  );
  return { ...item, pivot, angle: turn, ...fit };
}
