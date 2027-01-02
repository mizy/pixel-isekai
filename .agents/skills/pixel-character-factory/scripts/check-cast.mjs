import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const studio = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 5279);
const dir = '.verify/cast/';
mkdirSync(dir, { recursive: true });
const cast = JSON.parse(readFileSync('public/assets/actors/cast.json'));
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-webgpu', '--disable-accelerated-2d-canvas'],
});
const errors = [];
const watch = (p) => {
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
};
try {
  const host = await browser.newPage({ viewport: { width: 844, height: 390 } });
  watch(host);
  await host.goto(studio + '/review#opening');
  await host.click('#start');
  const gamePage = await (await host.waitForSelector('#session iframe')).contentFrame();
  await gamePage.waitForFunction(() => window.__pixelIsekai?.trial?.read()?.checkpoint === 'street', null, {
    timeout: 45000,
  });
  await host.screenshot({ path: dir + 'street.png' });
  console.log('street', errors.slice(0, 3));
  const p = await browser.newPage({ viewport: { width: 1360, height: 860 } });
  watch(p);
  await p.goto(studio + '/actor');
  await p.waitForSelector('.actorRack [data-part]:enabled');
  const dirs = ['down', 'se', 'right', 'ne', 'up', 'nw', 'left', 'sw'];
  assert(Object.keys(cast).length >= 24);
  await gamePage.evaluate(async () => {
    const assets = await import('/src/assets/index.ts');
    const { actors } = await assets.loadAssets(assets.townRigs);
    const { sampleActorRig, drawSkin } = await import('/src/animation/index.ts');
    window.castCheck = ({ id, action, t, slots }) => {
      const cell = Number(Object.keys(actors.assembly.cells).find((c) => actors.assembly.cells[c].id === id));
      const sheets = slots
        ? { ...actors, assembly: assets.withRecipe(actors.assembly, cell, { ...actors.assembly.cast[id], slots }) }
        : actors;
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 680;
      const ctx = canvas.getContext('2d');
      ctx.scale(2, 2);
      return ['down', 'se', 'right', 'ne', 'up', 'nw', 'left', 'sw'].map((face, i) => {
        const x = ((i % 4) + 0.5) * 135,
          y = Math.floor(i / 4) * 170 + 135;
        ctx.save();
        ctx.translate(x, y);
        const pose = {
          dir: face.length === 2 ? (face.endsWith('w') ? 'left' : 'right') : face,
          aimAngle: ((2 - i) * Math.PI) / 4,
          phase: 0,
          time: t * 1.6,
          moving: action === 'run',
          sprint: action === 'run',
          stride: t,
        };
        if (action === 'cut1') Object.assign(pose, { weapon: 'iron_sword', strike: 2 * t - 1, stage: 1 });
        const rig = sampleActorRig(sheets, cell, pose, { x: 0, y: 0 }, (0.107 * 1130) / ((cell ? 42 : 45) * 0.85));
        if (!rig?.live) throw Error('missing ' + id + '/' + face);
        if (rig.live.layers.some((l) => ![l.x, l.y, l.scaleX, l.scaleY, l.rotation].every(Number.isFinite)))
          throw Error('invalid ' + id);
        drawSkin(ctx, rig.live);
        ctx.restore();
        return window.digest(ctx, x, y);
      });
    };
  });
  function digest(ctx, x, y) {
    const d = ctx.getImageData(Math.floor(x * 2) - 106, y * 2 - 255, 212, 240).data;
    let hash = 0,
      pixels = 0;
    for (let i = 0; i < d.length; i += 4)
      if (d[i + 3] > 128) {
        pixels++;
        hash = Math.imul(hash ^ ((d[i] << 16) + (d[i + 1] << 8) + d[i + 2] + i), 16777619);
      }
    if (pixels < 800) throw Error('empty actor ' + pixels);
    return [hash, pixels];
  }
  for (const page of [gamePage, p]) await page.addScriptTag({ content: 'window.digest=' + digest.toString() });
  const rows = [];
  for (const [id, recipe] of Object.entries(cast)) {
    const run = 'actor-' + id;

    await p
      .locator('#library button[data-key="' + (id === 'hero-four' ? 'hero' : id) + '"]')
      .first()
      .click({ timeout: 3500 });
    await p.waitForSelector('#big[data-ready="' + run + '"]', { timeout: 6000 });
    assert.equal(await p.locator('.actorRack').count(), 1);
    assert.equal(await p.locator('#wardrobeSet').inputValue(), id);
    assert.equal(
      await p
        .locator('#viewer button')
        .filter({ hasText: /撤销|还原|重做|保存|删除|导出|另存|更新角色/ })
        .count(),
      0,
    );
    await p.selectOption('#direction', '');
    const check = async (action, t, slots) => {
      await p.selectOption('#clip', action);
      await p.evaluate(async (t) => {
        const seek = document.querySelector('#seek');
        seek.value = String(t * 1000);
        seek.dispatchEvent(new Event('input'));
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      }, t);
      const actual = await p.evaluate(() =>
        Array.from({ length: 8 }, (_, i) =>
          window.digest(
            document.querySelector('#big').getContext('2d'),
            ((i % 4) + 0.5) * 135,
            Math.floor(i / 4) * 170 + 135,
          ),
        ),
      );
      const expect = await gamePage.evaluate((args) => window.castCheck(args), { id, action, t, slots });
      assert.deepEqual(actual, expect, id + ' ' + action + ' ' + JSON.stringify({ actual, expect }));
      rows.push({ id, action, slots, actual });
    };
    await check('idle', 0);
    await p.locator('#big').screenshot({ path: dir + id + '.png' });
    await check('run', 0.25);
    if (['hero-four', 'roland', 'mira'].includes(id)) await check('cut1', 0.5);
    const other =
      recipe.body === 'child'
        ? {
            id: 'resident-demo',
            slots: JSON.parse(readFileSync('public/assets/actors/bodies/female-base.json')).looks['resident-demo'].slots,
          }
        : Object.values(cast).find((r) => r.body === recipe.body && r.id !== id && JSON.stringify(r.slots)!==JSON.stringify(recipe.slots) && Object.keys(r.slots).length);
    const before = rows.find((r) => r.id === id && r.action === 'run').actual;
    await p.selectOption('#wardrobeSet', other.id);
    await check('run', 0.25, other.slots);
    assert.notDeepEqual(rows.at(-1).actual, before, id + ' 换装未生效');
    console.log(id, 'ok');
  }
  assert.deepEqual(errors, []);
  writeFileSync(dir + 'results.json', JSON.stringify(rows));
  console.log(rows.length * dirs.length, 'direction matches');
} finally {
  await browser.close();
}
