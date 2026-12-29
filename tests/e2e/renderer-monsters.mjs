import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const targets = ['eraser', 'goblin_king'];
const manifest = new URL('../../src/assets/atlases/creatures.json', import.meta.url);

// Observe the actual browser queue. WebGPU may receive the original image or
// the staging canvas that prepareSource creates before the first atlas upload.
async function inspect(page, expected, broken = false) {
  const proof = await page.evaluate(async (files) => {
    const g = window.__pixelIsekai.game;
    const resolve = g.monsterFrame;
    const copy = GPUQueue.prototype.copyExternalImageToTexture;
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    const kinds = new WeakMap();
    const sheets = new WeakMap();
    const uploads = new Set();
    const rigs = new Set();
    const seen = new Map();
    let reused = false;
    function atlas(source) {
      if (source instanceof HTMLImageElement) {
        const src = source.currentSrc || source.src;
        return files.find(([, file]) => src.endsWith('/monsters/rigs/' + file))?.[0];
      }
      return sheets.get(source);
    }
    g.monsterFrame = (selection) => {
      const canvas = resolve(selection);
      if (!canvas) throw Error('Missing frame ' + selection.key);
      if (canvas.width >= 480 || canvas.height >= 270) throw Error('Unexpected full surface upload');
      kinds.set(canvas, selection.kind);
      if (seen.get(selection.key) === canvas) reused = true;
      seen.set(selection.key, canvas);
      return canvas;
    };
    CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
      const result = draw.call(this, image, ...args);
      if (args.length === 2 && args[0] === 0 && args[1] === 0 && image instanceof HTMLImageElement &&
          image.naturalWidth === this.canvas.width && image.naturalHeight === this.canvas.height) {
        const id = atlas(image);
        if (id) sheets.set(this.canvas, id);
      }
      return result;
    };
    GPUQueue.prototype.copyExternalImageToTexture = function (input, ...rest) {
      const result = copy.call(this, input, ...rest);
      const kind = kinds.get(input.source);
      if (kind) uploads.add(kind);
      const id = atlas(input.source);
      if (id) rigs.add(id);
      return result;
    };
    try {
      g.debugSpawnMonster('eraser', -60, 0, 500);
      const king = g.debugSpawnMonster('goblin_king', 70, 0, 500);
      g.entities.monsterActions(king).receiveHit({ flashT: 0.25, hurtT: 0, crit: false });
      for (let i = 0; i < 20; i++) await new Promise((frame) => requestAnimationFrame(frame));
      return { kinds: [...uploads].sort(), rigs: [...rigs].sort(), reused, backend: document.body.dataset.renderer };
    } finally {
      g.monsterFrame = resolve;
      GPUQueue.prototype.copyExternalImageToTexture = copy;
      CanvasRenderingContext2D.prototype.drawImage = draw;
      g.debugNewGame(0, true);
    }
  }, expected);
  const rigs = broken ? [] : expected.map(([id]) => id);
  const kinds = targets.filter(id => !rigs.includes(id));
  assert.deepEqual(proof, { kinds, rigs, reused: kinds.length > 0, backend: 'webgpu' });
  console.log('PASS monster uploads', proof);
}

export async function verifyMonsterUploads(page, registry = JSON.parse(readFileSync(manifest, 'utf8'))) {
  // Set expectations from the checked-in manifest, never from a runtime load
  // result. A silently missing production rig must fail the normal case.
  const expected = targets.filter(id => Object.hasOwn(registry, id)).map(id => [id, registry[id].file]);
  await inspect(page, expected);
  if (!expected.length) return;

  // Keep both original procedural uploads and cache reuse covered after
  // registration. Isolate intentionally broken decodes from the normal page.
  const fallback = await page.context().browser().newPage({ viewport: page.viewportSize(), serviceWorkers: 'block' });
  const blocked = new Set(), errors = [];
  try {
    fallback.on('pageerror', e => errors.push(e.message));
    fallback.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    fallback.on('requestfailed', r => errors.push(r.url()));
    fallback.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
    for (const [kind, file] of expected) {
      await fallback.route('**/monsters/rigs/' + file, route => {
        blocked.add(kind);
        return route.fulfill({ status: 200, contentType: 'image/png', body: 'invalid image' });
      });
    }
    await fallback.goto(page.url());
    await fallback.waitForFunction(() => window.__pixelIsekai);
    await fallback.evaluate(() => window.__pixelIsekai.game.debugNewGame(0, true));
    await fallback.waitForFunction(() => document.body.dataset.renderer === 'webgpu');
    assert.deepEqual([...blocked].sort(), expected.map(([kind]) => kind));
    await inspect(fallback, expected, true);
    assert.deepEqual(errors, []);
  } finally {
    await fallback.close();
  }
}
