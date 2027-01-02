import { landmarks, alignment } from './standard-alignment.mjs';
import { layers, read } from '../../pixel-character-factory/scripts/standard/layers.mjs';
import { directory } from '../../../../art-source/characters/references/profiles/standards/registry.mjs';
import { visibilityProbe, previewClear, camera } from './standard-visibility.mjs';
import { trials } from '../../pixel-character-factory/scripts/standard/outfits.mjs';
import { runnerImport } from 'vite';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { silhouette } from './atom-metrics.mjs';
import { bake, variants, baseVariant } from '../../pixel-character-factory/scripts/standard/build.mjs';
import { actions } from '../../pixel-character-factory/scripts/standard/stride.mjs';
const directions = ['down', 'se', 'right', 'ne', 'up', 'nw', 'left', 'sw'];
export function inspect(data, width, ground) {
  const shape = silhouette(data, width);
  let bottom = data.length - 1;
  while (bottom >= 0 && data[bottom] < 128) bottom -= 4;
  const height = ground - 1 - Math.floor(bottom / 4 / width);
  const detached = Math.round(shape.detached * shape.area);
  return { height, detached, pass: shape.pass && detached <= 10 && height >= -1 };
}
export function validHands(peaks, combined) {
  return (
    peaks.length === 2 &&
    peaks.every(({ back, front }) => back >= 12 && front >= 0 && front <= (combined ? back * 0.4 : 6))
  );
}
function rearHands(pack, render) {
  const frames = pack.clips['up-run'];
  return ['near', 'far'].map((side, i) => {
    const layers = frames[(i * frames.length) / 2];
    const snapshot = (rows) => render({ ...pack, clips: { 'up-run': [rows] } }, 'run', 0, 'up');
    const full = snapshot(layers);
    function visible(arm) {
      const hand = ['-palm', 'Glove', 'Hand']
        .map((s) => layers.find(([key]) => key.endsWith(arm + s)))
        .find(Boolean);
      if (!hand) return -1;
      const removed = snapshot(layers.filter((row) => row !== hand));
      let count = 0;
      for (let j = 0; j < full.length; j += 4) {
        let diff = 0;
        for (let k = j; k < j + 4; k++) diff += Math.abs(full[k] - removed[k]);
        if (diff > 45) count++;
      }
      return count;
    }
    return { back: visible(side), front: visible(i ? 'near' : 'far') };
  });
}
// Hair can bridge a gap in the silhouette. Measure the actual mating surfaces separately.
export function neckContact(head, neck, coat) {
  let jaw = 0,
    collar = 0;
  for (let i = 3; i < neck.length; i += 4) {
    if (neck[i] < 128) continue;
    if (head[i] >= 128) jaw++;
    if (coat[i] >= 128) collar++;
  }
  return { jaw, collar, pass: jaw >= 2 && collar >= 2 };
}
function profileContact(pack, render, dir, action, n) {
  const clip = 'right-' + action;
  const parts = ['head', 'neck', 'body'].map((name) => ({
    ...pack,
    clips: {
      [clip]: pack.clips[clip].map((frame) => frame.filter(([id]) => id === 'right-' + name)),
    },
  }));
  return Array.from({ length: n }, (_, i) =>
    neckContact(...parts.map((part) => render(part, action, i / n, dir))),
  );
}
export async function audit(selected = variants) {
  const { drawResident } = (
    await runnerImport(resolve('tools/workbench/live/resident-preview.js'), { configFile: false })
  ).module;
  const g = createCanvas(166, 225).getContext('2d');
  const failures = [],
    rows = [];
  const registration = {};
  let samples = 0;
  for (const [id, , ref, look] of selected) {
    const { pack, texture } = await bake(ref, look, id);
    const atlas = await loadImage(texture);
    const fit = look === 'fit';
    if (fit) {
      const rig = read(resolve(directory, 'candidate', ref, 'rig.json'));
      const target = read(resolve(directory, 'trio/v2/landmarks.json'))[ref];
      const actual = landmarks(await layers(rig, 'down', look));
      registration[ref] = alignment(actual, target, rig.spec.height / rig.spec.head);
      for (const error of registration[ref].errors) failures.push({ id, dir: 'down', ...error });
    }
    const floor = fit ? camera.ground / 2 : 200;
    function render(source, action, t, dir) {
      g.resetTransform();
      g.clearRect(0, 0, 166, 225);
      g.translate(83, floor);
      drawResident(g, source, atlas, action, t, dir, fit ? camera.unit / 2 : 0.15);
      return g.getImageData(0, 0, 166, 225).data;
    }
    for (const action of actions)
      for (const dir of directions) {
        const n = pack.clips['down-' + action].length * 2;
        const heights = [];
        const probe = fit ? visibilityProbe(ref, pack, atlas, dir, action) : null;
        const visibility = {};
        let clippedAt;

        for (let i = 0; i < n; i++) {
          const pixels = render(pack, action, i / n, dir);
          const result = inspect(pixels, 166, floor);
          if (probe) {
            if (!previewClear(pixels, 166, camera.margin / 2)) clippedAt ??= i;
            for (const v of probe(i))
              if (!visibility[v.name] || v.bad > visibility[v.name].bad) visibility[v.name] = v;
          }
          if (!result.pass) failures.push({ id, dir, action, i, ...result });
          heights.push(result.height);
          samples++;
        }
        if (clippedAt !== undefined) failures.push({ id, dir, action, i: clippedAt, issue: 'preview-top' });
        for (const v of Object.values(visibility))
          if (!v.pass)
            failures.push({
              id,
              dir,
              action,
              issue: v.name === 'scalp' ? 'scalp-exposed' : 'iris-obscured',
              ...v,
            });
        const air = heights.map((v) => v > 1);
        const flights = air.filter((f, i) => f && !air[(i + n - 1) % n]).length;
        if (action === 'run' ? flights !== 2 || Math.min(...heights) > 1 : air.some(Boolean))
          failures.push({ id, dir, action, heights, flights });
        const hands = dir === 'up' && action === 'run' ? rearHands(pack, render) : undefined;
        // The F0 base hand layer includes a visible section of forearm.
        if (hands && !validHands(hands, id === 'f0-base')) failures.push({ id, dir, action, hands });
        const contacts =
          (id === 'f0-mira' || look === 'fit') && ['right', 'left'].includes(dir)
            ? profileContact(pack, render, dir, action, n)
            : undefined;
        contacts?.forEach((contact, i) => {
          if (!contact.pass) failures.push({ id, dir, action, i, ...contact });
        });
        rows.push({
          id,
          dir,
          action,
          heights,
          flights,
          hands,
          contacts,
          visibility: fit ? visibility : undefined,
        });
      }
  }
  return { samples, failures, rows, registration };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = await audit(
    process.argv[2] === '--trio'
      ? trials
      : process.argv[2] === '--base'
        ? [baseVariant(process.argv[3])]
        : undefined,
  );
  console.log(JSON.stringify(result));
  if (result.failures.length) process.exitCode = 1;
}
