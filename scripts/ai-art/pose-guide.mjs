import { createHash } from 'node:crypto';
// Local authoring only. Use the real asset loader and animator, no second skeleton.
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { buildPoseGuide, applyPosePatch } from '../../tools/art/pose-guide.mjs';
import { readRigPng } from '../../tools/assets/rig-png.mjs';
import { writePng, makeBuf, blit, scaleNearest } from '../pixel-buffer.mjs';

const { values } = parseArgs({
  options: Object.fromEntries(
    ['cell', 'dir', 'action', 'phase', 'out', 'weapon', 'patch', 'identity'].map((key) => [
      key,
      { type: 'string' },
    ]),
  ),
});
const {
  cell = '0',
  dir = 'right',
  action = 'strike1',
  phase = '0',
  weapon = 'apprentice_sword',
  patch,
  identity,
} = values;
const spec = { cell: Number(cell), dir, action, phase: Number(phase), weapon };
const strike = /^strike[123]$/.test(action);
if (
  !Number.isInteger(spec.cell) ||
  spec.cell < 0 ||
  !['up', 'down', 'left', 'right'].includes(dir) ||
  !['apprentice_sword', 'iron_sword', 'gale_dualblade'].includes(weapon) ||
  (!strike && !['guard', 'dodge', 'cast', 'walk', 'jump', 'idle', 'dash'].includes(action)) ||
  !Number.isFinite(spec.phase) ||
  spec.phase < (strike ? -1 : 0) ||
  spec.phase > 1
)
  throw Error('Invalid pose');
const frameId = [spec.cell, dir, action, spec.phase, weapon].join('/');
const output = values.out ?? join('.verify/pose-guides', frameId.replaceAll('/', '-'));
if (!!patch !== !!identity) throw Error('Use --patch together with the original --identity JSON');

async function capture(spec) {
  const { loadAssets } = await import('/src/assets/index.ts');
  const { articulateHumanoid, drawSkin } = await import('/src/animation/index.ts');
  const skin = (await loadAssets()).actors.skins[spec.cell];
  if (!skin) throw Error('No body binding for cell ' + spec.cell);
  const { action, phase } = spec;
  const p = {
    dir: spec.dir,
    stride: phase,
    moving: action === 'walk',
    phase: 0,
    time: 0,
    weapon: spec.weapon,
  };
  if (action.startsWith('strike')) {
    p.strike = phase;
    p.stage = Number(action.at(-1)) - 1;
  }
  if (action === 'guard' || action === 'dodge') p.defense = { kind: action, progress: phase };
  if (action === 'dash') p.dash = true;
  if (action === 'jump' || action === 'cast') p[action] = phase;
  const rig = articulateHumanoid(skin, p, { x: 64, y: 103 }, 86);
  function render(keep) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    drawSkin(ctx, { ...rig, echoes: [], trail: 0, layers: rig.layers.filter((layer) => keep(layer.name)) });
    const rgba = ctx.getImageData(0, 0, 128, 128).data;
    let raw = '';
    for (let i = 0; i < rgba.length; i += 4096) raw += String.fromCharCode(...rgba.subarray(i, i + 4096));
    return btoa(raw);
  }
  return {
    joints: rig.joints,
    image: render(() => true),
    protectedHead: render((n) => n === 'head'),
    editable: render((n) => n === 'coat' || n.endsWith('sleeve') || n.endsWith('glove')),
  };
}

const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 0, hmr: false },
  logLevel: 'error',
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ serviceWorkers: 'block' });
  await page.route('**/authoring.html', (route) =>
    route.fulfill({ body: '<!doctype html>', contentType: 'text/html' }),
  );
  await page.goto(server.resolvedUrls.local[0] + 'authoring.html');
  const raw = await page.evaluate(capture, spec);
  const image = (key) => ({ w: 128, h: 128, data: Buffer.from(raw[key], 'base64') });
  const input = {
    frameId,
    joints: raw.joints,
    image: image('image'),
    editable: image('editable'),
    protectedHead: image('protectedHead'),
  };
  const guide = buildPoseGuide(input);
  const revision = createHash('sha256')
    .update(input.image.data)
    .update(guide.mask.data)
    .update(guide.protectedMask.data)
    .digest('hex');
  const layers = { image: input.image, ...guide };
  if (patch) {
    const source = JSON.parse(readFileSync(identity, 'utf8'));
    if (source.revision !== revision) throw Error('Pose or mask changed. Export this pose again.');
    layers.result = applyPosePatch(input, { frameId: source.frameId, image: readRigPng(patch, 128) });
  }
  mkdirSync(output, { recursive: true });
  const preview = makeBuf(128 * Object.keys(layers).length, 128);
  let x = 0;
  for (const [name, layer] of Object.entries(layers)) {
    writePng(join(output, name + '.png'), layer);
    blit(preview, layer, x, 0);
    x += 128;
  }
  writePng(join(output, 'preview.png'), scaleNearest(preview, 2));
  writeFileSync(
    join(output, 'frame.json'),
    JSON.stringify({ frameId, revision, ...spec, joints: input.joints }, null, 2) + '\n',
  );
  console.log(frameId, output);
} finally {
  await browser?.close();
  await server.close();
}
