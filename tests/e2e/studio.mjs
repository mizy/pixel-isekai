// Local production pipeline, no hosted model or game save required.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile, mkdir, copyFile, mkdtemp } from 'node:fs/promises';
import { createServer } from 'vite';
import { actorPacks, loadResidents } from './studio-actors.mjs';
import { reviewInstalledRigs } from './studio-rigs.mjs';
import { candidateServer, reviewTown } from './studio-town.mjs';
import { reviewStudioFrames, reviewPreview } from './studio-frames.mjs';
import { chromium } from 'playwright-core';

const studio = 'tools/skeleton/studio/';
await mkdir('.verify/studio', { recursive: true });
const dir = await mkdtemp('.verify/studio/run-');
const read = async (file) => JSON.parse(await readFile(dir + '/' + file, 'utf8'));
const cli = (...args) =>
  JSON.parse(execFileSync(process.execPath, [studio + 'cli.mjs', ...args], { encoding: 'utf8' }));
for (const file of ['parts.png', 'lamp.png']) await copyFile('tools/art/courier/' + file, dir + '/' + file);
cli('new', dir + '/base.json');
cli('kit', dir + '/base.json', dir + '/kit');
cli('bind', dir + '/base.json', 'parts.png', dir + '/skin.json');
cli('apply', dir + '/skin.json', studio + 'courier-ops.json', dir + '/courier.json');
cli('validate', dir + '/courier.json');
const project = await read('courier.json');
const demo = JSON.parse(await readFile(studio + 'courier.json', 'utf8'));
const outline = (p) => ({ ...p, bones: p.bones.map((b) => ({ ...b, image: Boolean(b.image) })) });
assert.deepEqual(outline(project), outline(demo));
assert.equal(project.bones.filter((b) => b.image).length, 13);
const bundle = cli('export', dir + '/courier.json', 'beacon', dir + '/out');
const frames = await read('out/attachments.json');
assert.equal(frames.length, 60);
for (const f of frames) {
  assert.deepEqual(f.warnings, []);
  const lamp = f.bones.find((b) => b.id === 'lamp');
  assert.ok(Math.hypot(lamp.x - f.nearHand.x, lamp.y - f.nearHand.y) < 1e-6);
}
const files = await Promise.all(
  bundle.files.map(async (name) => ({
    name,
    base64: (await readFile(dir + '/out/' + name)).toString('base64'),
  })),
);
const packs = await actorPacks(cli, dir);
const server = await createServer({
  plugins: [await candidateServer(dir)],
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  logLevel: 'silent',
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  page.setDefaultTimeout(8000);
  const issues = [];
  page.on('pageerror', (e) => issues.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') issues.push(m.text());
  });
  page.on('response', (r) => {
    if (r.status() >= 400) issues.push(r.url());
  });
  page.on('requestfailed', (r) => issues.push(r.url()));
  const click = (id) => page.click('#' + id);
  async function upload(id, path) {
    const [picker] = await Promise.all([page.waitForEvent('filechooser'), click(id)]);
    await picker.setFiles(dir + '/' + path);
  }
  async function save(id, path) {
    const [dl] = await Promise.all([page.waitForEvent('download'), click(id)]);
    await dl.saveAs(dir + '/' + path);
  }
  await page.goto(server.resolvedUrls.local[0] + studio);
  await page.waitForSelector('#track img');
  await click('new');
  assert.equal(await page.inputValue('#name'), '新角色');
  await click('undo');
  await save('kit', 'kit.zip');
  await upload('parts', 'kit/parts.png');
  await page.waitForSelector('#clear:enabled');
  await click('undo');
  await page.waitForSelector('#clear:disabled');
  await upload('parts', 'parts.png');
  await page.waitForFunction(() => document.querySelector('#asset').textContent === '自定义');
  await click('addClip');
  await page.fill('#label', '鞠躬');
  await page.fill('#code', 'bow');
  await page.selectOption('#base', 'idle');
  await click('ok');
  await page.click('[title="torso"]');
  await page.fill('#angle', '14');
  await page.press('#angle', 'Enter');
  await page.waitForSelector('#track em');
  await click('undo');
  assert.equal(await page.inputValue('#angle'), '0');
  await click('redo');
  assert.equal(await page.inputValue('#angle'), '14');
  const box = await page.locator('#stage').boundingBox();
  await page.mouse.move(box.x + 115, box.y + 120);
  await page.mouse.down();
  await page.mouse.move(box.x + 139, box.y + 120, { steps: 4 });
  await page.mouse.up();
  assert.notEqual(await page.inputValue('#x'), '0');
  await save('save', 'bow.json');
  assert.equal((await read('bow.json')).clips.at(-1).keys[0].angle, 14);
  await page.reload();
  await page.waitForSelector('#track img');
  await page.selectOption('#clip', 'bow');
  await page.waitForSelector('#track em');
  await page.click('[title="torso"]');
  await click('local');
  assert.equal(await page.inputValue('#angle'), '0');
  await page.fill('#angle', '7');
  await page.press('#angle', 'Enter');
  await page.click('[data-dir="left"]');
  assert.equal(await page.inputValue('#angle'), '7');
  await page.click('[data-dir="up"]');
  assert.equal(await page.inputValue('#angle'), '0');
  await click('rest');
  await page.fill('#pivotX', '-3');
  await page.press('#pivotX', 'Enter');
  await page.selectOption('#order', 'back');
  await save('save', 'views.json');
  const custom = await read('views.json');
  assert.equal(custom.clips.at(-1).keys.find((k) => k.view === 'right').angle, 7);
  assert.deepEqual(custom.bones.find((b) => b.id === 'torso').views.up, { pivotX: -3, order: 'back' });
  await click('insert');
  assert.equal(await page.inputValue('#pivotX'), '0');
  assert.equal(await page.inputValue('#order'), 'auto');
  await click('key');
  await click('common');
  assert.equal(await page.inputValue('#angle'), '14');
  await click('demo');
  await page.waitForFunction(() => document.querySelector('#clip').value === 'beacon');
  await click('undo');
  await upload('open', 'courier.json');
  await page.waitForFunction(() => document.querySelector('#clip').value === 'beacon');
  await page.click('#track button:nth-child(7)');
  await page.screenshot({ path: dir + '/editor.png' });
  await save('export', 'beacon.zip');
  const downloads = [];
  page.on('download', (d) => downloads.push(d.suggestedFilename()));
  await click('pack');
  await page.fill('#actorPack [name=actorId]', 'cancelled-export');
  await page.fill('#actorPack [name=cell]', '99');
  await page.evaluate(() => {
    document.querySelector('#actorPack button[value=export]').click();
    if (!document.querySelector('#actorPack [name=actorId]').disabled) throw Error('Expected active export');
    document.querySelector('#packCancel').click();
    document.querySelector('#pack').click();
  });
  await page.waitForSelector('#actorPack[open]');
  assert.equal(await page.inputValue('#actorPack [name=actorId]'), 'lantern-courier');
  await page.press('#actorPack [name=cell]', 'Escape');
  await page.waitForSelector('#actorPack[open]', { state: 'detached' });
  await click('pack');
  await page.waitForSelector('#actorPack[open]');
  assert.equal(await page.inputValue('#actorPack [name=actorId]'), 'lantern-courier');
  assert.equal(await page.inputValue('#actorPack [name=cell]'), '16');
  const [pack] = await Promise.all([
    page.waitForEvent('download'),
    page.click('#actorPack button[value=export]'),
  ]);
  await pack.saveAs(dir + '/character.zip');
  assert.deepEqual(downloads, ['lantern-courier.zip']);
  const gpuUploads = await reviewPreview(page, dir, 'webgpu');
  await page.selectOption('#clip', 'jump');
  await click('game');
  await page.waitForSelector('#backend[data-backend="webgpu"]');
  await page.waitForFunction(() => document.querySelectorAll('#game-canvas-webgpu').length === 1);
  await page.evaluate(() => {
    document.querySelector('#close').click();
    document.querySelector('#game').click();
  });
  await page.waitForSelector('#backend[data-backend="webgpu"][data-motion="rig"]');
  assert.equal(await page.locator('#game-canvas-webgpu').count(), 1);
  await click('close');
  await page.waitForSelector('#game-canvas-webgpu', { state: 'detached' });
  await page.selectOption('#clip', 'beacon');
  await page.goto(server.resolvedUrls.local[0] + studio + '?renderer=canvas');
  await page.waitForFunction(() => document.querySelector('#clip')?.value === 'beacon');
  await reviewPreview(page, dir, 'webgpu');
  // The old renderer query must never enable a second backend.
  await page.evaluate(() => Object.defineProperty(navigator, 'gpu', { value: undefined, configurable: true }));
  await click('game');
  await page.waitForSelector('#backend[data-backend="none"]');
  await page.waitForFunction(() => document.querySelector('#backend')?.textContent.includes('不可用'));
  assert.equal(await page.locator('#game-canvas-webgpu, #preview:visible').count(), 0);
  await click('close');
  await page.evaluate(() => { delete navigator.gpu; });
  assert.equal(await page.inputValue('#clip'), 'beacon');
  await click('physics');
  await page.waitForSelector('#preview:visible');
  await click('close');
  const result = await page.evaluate(async (data) => {
    const { loadPreview } = await import('/tools/skeleton/studio/playback.mjs');
    const draw = await loadPreview(data);
    const { loadActorClips } = await import('/src/assets/index.ts');
    const { sampleActorFrame } = await import('/src/animation/index.ts');
    const descriptor = JSON.parse(
      new TextDecoder().decode(
        Uint8Array.from(atob(data.find((f) => f.name === 'game-clip.json').base64), (ch) => ch.charCodeAt(0)),
      ),
    );
    const alt = structuredClone(descriptor);
    for (const row of alt.manifest) {
      row.action = 'custom:second';
      row.frameId = [alt.actorId, row.dir, row.action, row.index].join('/');
    }
    const atlas = new Image();
    atlas.src = 'data:image/png;base64,' + data.find((f) => f.name === 'game-atlas.png').base64;
    await atlas.decode();
    const second = atlas.cloneNode();
    await second.decode();
    let calls = 0;
    const clips = await loadActorClips([descriptor, alt], async () => (calls++ ? second : atlas));
    const sample = (id) =>
      sampleActorFrame(
        { clips, cast: atlas },
        16,
        { customClip: { id, seconds: 0.35 }, time: 0, phase: 0, stride: 0, moving: false, dir: 'right' },
        1,
      );
    if (
      sample('beacon').sheet !== atlas ||
      sample('second').sheet !== second ||
      sample('missing').anchors ||
      clips.find(16, 'idle')
    )
      throw Error('Named action isolation');
    const { createRenderer } = await import('/tools/skeleton/studio/render.mjs');
    const { makeKit, importParts } = await import('/tools/skeleton/studio/art-kit.mjs');
    const { createProject } = await import('/tools/skeleton/studio/project.mjs');
    const r = await createRenderer(),
      p = createProject();
    for (let cell = 0; cell < 16; cell++) {
      p.cell = cell;
      const [f] = await makeKit(r, p);
      await importParts(p, await r.imageFor('data:image/png;base64,' + f.base64));
    }
    const blank = document.createElement('canvas');
    blank.width = 256;
    blank.height = 576;
    let rejected = false;
    try {
      await importParts(p, blank);
    } catch {
      rejected = true;
    }
    if (!rejected) throw Error('Empty kit accepted');
    const steps = [];
    const output = document.createElement('canvas');
    output.width = 128 * 6;
    output.height = 128 * 4;
    const ctx = output.getContext('2d'),
      unique = [];
    for (const [i, dir] of ['down', 'right', 'up', 'left'].entries()) {
      const all = new Set();
      for (let f = 0; f < 20; f++) {
        const c = draw(f, dir);
        if (!steps[f]) {
          const strip = document.createElement('canvas');
          strip.width = 400;
          strip.height = 96;
          const paint = strip.getContext('2d');
          paint.fillStyle = '#1a2030';
          paint.fillRect(0, 0, 400, 96);
          steps.push(strip);
        }
        steps[f].getContext('2d').drawImage(c, i * 100 - 14, -24);

        const rgba = c.getContext('2d').getImageData(0, 0, 128, 128).data;
        if (!rgba.some((v, i) => i % 4 === 3 && v)) throw Error('Blank ' + dir + f);
        all.add(c.toDataURL());
        const col = [0, 3, 6, 10, 13, 17].indexOf(f);
        if (col >= 0) ctx.drawImage(c, col * 128, i * 128);
      }
      unique.push(all.size);
    }
    return {
      steps: steps.map((s) => s.toDataURL().split(',')[1]),
      unique,
      png: output.toDataURL().split(',')[1],
    };
  }, files);
  for (const [i, png] of result.steps.entries())
    await writeFile(dir + '/frame-' + i + '.png', Buffer.from(png, 'base64'));
  await writeFile(dir + '/directions.png', Buffer.from(result.png, 'base64'));
  assert.ok(result.unique.every((n) => n >= 10));
  const { png, ...residents } = await page.evaluate(loadResidents, packs);
  assert.deepEqual(residents.cells, [16, 17]);
  assert.equal(residents.activeClips, 24);
  await writeFile(dir + '/residents.png', Buffer.from(png, 'base64'));
  const live = await reviewInstalledRigs(page, dir);
  const town = await reviewTown(browser, server.resolvedUrls.local[0], dir);
  const matrix = await page.evaluate(reviewStudioFrames, project);
  assert.ok(matrix.checked >= 8160 && matrix.jumps >= 720 && matrix.scaled > 0);
  assert.deepEqual(issues, []);
  const report = {
    dir,
    chrome: browser.version(),
    gpuUploads,
    residents,
    live,
    town,
    matrix,
    unique: result.unique,
    frames: frames.length,
    issues,
    files: bundle.files,
  };
  await writeFile(dir + '/report.json', JSON.stringify(report, null, 2));
  console.log(report);
} finally {
  await browser?.close();
  await server.close();
}
