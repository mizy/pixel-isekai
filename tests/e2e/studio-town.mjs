import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { applyCommands, createProject } from '../../tools/skeleton/studio/project.mjs';
import { rigFiles } from '../../tools/skeleton/studio/rig-files.mjs';

// Only the test server installs these candidates, from the CLI's unmodified PNGs.
// Production uses its own main.ts, its resident IDs and its own content.
export async function candidateServer(dir) {
  const files = new Map();
  const specs = [];
  for (const [name, actorId] of [
    ['courier', 'rosa'],
    ['guard', 'roland'],
  ]) {
    const folder = dir + '/' + name + '-pack/';
    const spec = JSON.parse(await readFile(folder + 'actor-rig.json', 'utf8'));
    if (spec.image) files.set('/assets/' + spec.image, await readFile(folder + spec.image));
    specs.push({ ...spec, actorId });
  }
  for (const [actorId, cell] of [['mira', 2], ['rosa', 6]]) {
    const project = applyCommands(createProject(), [
      { op: 'character', cell, weapon: 'none' },
      { op: 'target', actorId, cell },
      { op: 'addClip', id: 'beacon', name: '挥手', base: 'guard', frames: 10, fps: 10, loop: true },
      { op: 'setKey', clip: 'beacon', frame: 5, bone: 'near-glove', angle: 35 },
    ]);
    const [file] = await rigFiles(null, project);
    specs.push(JSON.parse(Buffer.from(file.base64, 'base64').toString()));
  }
  const page = (await readFile('index.html', 'utf8')).replace('/src/main.ts', '/candidate-entry.js');
  const boot =
    "import '/src/style.css'; import {startBrowser} from '/src/application/index.ts'; startBrowser({actorRigs:" +
    JSON.stringify(specs) +
    '});';
  return {
    name: 'studio-candidate-art',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0];
        const send = (type, data) => {
          res.setHeader('Content-Type', type);
          res.end(data);
        };
        if (path === '/candidate-town.html') return send('text/html; charset=utf-8', page);
        if (path === '/candidate-entry.js') return send('text/javascript; charset=utf-8', boot);
        if (files.has(path)) return send('image/png', files.get(path));
        next();
      });
    },
  };
}

export async function reviewTown(browser, origin, dir) {
  const reports = [];
  for (const query of ['webgpu', 'canvas']) {
    const mode = 'webgpu';
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error' || m.text().includes('ValidationError')) errors.push(m.text());
    });
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
    });
    page.on('requestfailed', (r) => errors.push(r.url()));
    try {
      await page.goto(origin + 'candidate-town.html?renderer=' + query);
      await page.waitForFunction(() => window.__pixelIsekai?.game, null, { timeout: 15000 });
      await page.evaluate(() => {
        const { game: g } = window.__pixelIsekai;
        g.debugNewGame(0, true);
        g.debugSetDayHour(2, 12);
        g.debugWarp(160, 162);
      });
      await page.waitForFunction(
        (mode) =>
          document.body.dataset.renderer === mode &&
          window.__pixelIsekai.game.mode === 'play' &&
          window.__pixelIsekai.game.fadeIn === 0 &&
          window.__pixelIsekai.game.toasts.length === 0,
        mode,
        { timeout: 12000 },
      );
      const cells = await page.evaluate(() => {
        const { game: g, assets } = window.__pixelIsekai;
        const { clips, rigs } = assets.actors;
        for (const [id, cell] of [['mira', 2], ['rosa', 6]]) {
          const rig = rigs.find(cell);
          if (clips.owner(cell) !== id || !clips.find(cell, 'walk') ||
              rig?.actorId !== id || rig.resident || !rig.motion('beacon'))
            throw Error('Missing original walk or added gesture for ' + id);
        }
        const ids = ['rosa', 'roland'];
        const actors = ids.map((id) => g.npcs.find((n) => n.id === id));
        const stopped = actors.map((n, i) => {
          if (!g.residents.capture.stage(n, g.player.x + (i ? 41 : -41), g.player.y - 12))
            throw Error('stage rejected');
          return g.residents.playMotion(n, 'beacon');
        });
        window.endCandidateMotion = () => stopped.map((cancel) => cancel());
        return ids.map((id) => assets.actors.rigs.residentCell(id));
      });
      assert.deepEqual(cells, [16, 17]);
      await page.waitForFunction(
        () => {
          const g = window.__pixelIsekai.game;
          const npcs = g.sceneSnapshot().actors.filter((n) => n.animation.customClip?.id === 'beacon');
          return npcs.length === 2 && npcs.every((n) => n.animation.customClip.seconds >= 0.45);
        },
        null,
        { timeout: 5000 },
      );
      await page.screenshot({ path: dir + '/town-' + (query === 'canvas' ? 'legacy-query' : 'webgpu') + '.png' });
      const report = await page.evaluate(() => {
        const { game: g } = window.__pixelIsekai;
        const snap = () => g.sceneSnapshot().actors.filter((n) => n.animation.customClip?.id === 'beacon');
        const active = snap()
          .map((n) => n.id)
          .sort();
        const cancelled = window.endCandidateMotion();
        const remaining = snap().length;
        return { backend: document.body.dataset.renderer, active, cancelled, remaining };
      });
      assert.deepEqual(report, {
        backend: mode,
        active: ['npc:roland', 'npc:rosa'],
        cancelled: [true, true],
        remaining: 0,
      });
      assert.deepEqual(errors, []);
      reports.push(report);
    } finally {
      await page.close();
    }
  }
  return reports;
}
