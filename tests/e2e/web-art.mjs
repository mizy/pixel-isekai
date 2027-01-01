// Production-build gallery and animation integrity checks for the web client.
import { load } from '../../tools/workbench/frames.mjs';
import { gallery, sampleGallery } from './art-gallery.mjs';
import assert from 'node:assert/strict';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { preview } from 'vite';
import { chromium } from 'playwright-core';

const dir = '.verify/web-art';
await mkdir(dir, { recursive: true });
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } });
const errors = [];
let browser, reference, galleryMarkup;
try {
  browser = await chromium.launch({ channel: 'chrome' });
  for (const mode of ['webgpu', 'legacy-query']) {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 }, serviceWorkers: 'block' });
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    page.on('requestfailed', (r) => errors.push([r.url(),r.failure()?.errorText]));
    page.on('console', (m) => {
      if (m.type() === 'error' || m.text().includes('ValidationError')) errors.push(m.text());
    });
    await page.goto(server.resolvedUrls.local[0] + (mode === 'legacy-query' ? '?renderer=canvas' : ''));
    await page.waitForFunction(() => window.__pixelIsekai?.game);
    // Let the previous scene finish loading before replacing its resource lease.
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.__pixelIsekai.game.debugNewGame(0, true));
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      const actors = g.assets.actors;
      for (let cell = 2; cell < 25; cell++) {
        const rig = actors.rigs.find(cell);
        if (!rig?.motion('greet') || rig.actorId !== actors.clips.owner(cell))
          throw Error('Missing town rig ' + cell);
      }
      const mira = g.npcs.find(n => n.id === 'mira');
      g.debugTalk('mira');
      if (mira.customClip?.id !== 'greet') throw Error('Missing greeting');
      g.residents.advanceMotions(1);
      if (mira.customClip) throw Error('Greeting did not finish');
    });
    // Talking can start the town track. Don't abort its fetch with an immediate scene reset.
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    await page.waitForLoadState('networkidle');
    await page.evaluate(()=>window.__pixelIsekai.game.debugNewGame(0,true));
    async function capture(label) {
      await page.waitForFunction(
        (mode) => {
          const g = window.__pixelIsekai.game;
          return document.body.dataset.renderer === 'webgpu' && g.fadeIn === 0 && g.mode === 'play';
        },
        mode,
        { timeout: 10000 },
      );
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
      );
      await page.screenshot({ path: dir + '/' + mode + '-' + label + '.png' });
    }
    await capture('arrival');
    const report = await page.evaluate(() => {
      const a = window.__pixelIsekai.assets;
      const frames = {};
      for (const [key, src, cols, rows] of [
        ['hero', a.actors.hero, 4, 4],
        ['skill', a.actors.skill, 4, 4],
        ['royal', a.actors.royal, 4, 4],
        ['royalSkill', a.actors.royalSkill, 4, 4],
        ...Array.from({ length: 23 }, (_, i) => {
          const cell = i + 2;
          if (!a.actors.skins[cell]) throw Error('Missing parts for ' + cell);
          const sheet=document.createElement('canvas');
          sheet.width=768;sheet.height=768;
          const ctx=sheet.getContext('2d');
          for(const [row,dir] of ['right','right','down','left','left','left','up','right'].entries())for(let i=0;i<8;i++){
            ctx.save();ctx.translate(i*96+7,row*96+10);ctx.scale(.5,.5);
            window.__pixelIsekai.drawPose(ctx,cell,{dir,aimAngle:row*Math.PI/4,phase:0,stride:i/8,time:i/8,moving:true});
            ctx.restore();
          }
          return [a.actors.clips.owner(cell),sheet,8,8];
        }),
        ['slime', a.sprites.slime, 16, 4],
        ['goblin', a.sprites.goblin, 16, 4],
      ]) {
        const width = src.width / cols,
          height = src.height / rows;
        const c = document.createElement('canvas');
        c.width = width;
        c.height = height;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        const cells = [];
        for (let y = 0; y < rows; y++) {
          const row = [];
          for (let x = 0; x < cols; x++) {
            ctx.clearRect(0, 0, width, height);
            ctx.drawImage(src, x * width, y * height, width, height, 0, 0, width, height);
            const data = ctx.getImageData(0, 0, width, height).data;
            let pixels = 0,
              hash = 17;
            for (let j = 3; j < data.length; j += 4)
              if (data[j] > 32) {
                pixels++;
                hash = Math.imul(hash ^ j ^ data[j - 1] ^ (data[j - 2] << 8) ^ (data[j - 3] << 16), 16777619);
              }
            row.push({ pixels, hash });
          }
          cells.push(row);
        }
        frames[key] = { width, height, cells };
      }
      return frames;
    });
    await writeFile(dir + '/' + mode + '-frames.json', JSON.stringify(report));
    await page.evaluate(() => window.__pixelIsekai.game.debugSetDayHour(2, 12));
    await capture('day');
    await page.evaluate(() => window.__pixelIsekai.game.debugSetDayHour(2, 22));
    await capture('night');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.__pixelIsekai.game.debugEnterDungeon());
    await capture('dungeon');
    await page.waitForLoadState('networkidle');
    if (mode === 'legacy-query') galleryMarkup = gallery(await page.evaluate(sampleGallery,(await load('assets')).actorProduction));
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    await page.waitForLoadState('networkidle');
    await page.close();
    let total = 0;
    for (const [key, { width, height, cells }] of Object.entries(report)) {
      const enemy = ['slime', 'goblin'].includes(key);
      assert.deepEqual([width, height], [enemy ? 72 : 96, 96], key);
      for (const [index, row] of cells.entries()) {
        const name = mode + ' ' + key + ' row ' + index;
        assert.ok(
          row.every((c) => c.pixels > 250),
          name + ' empty',
        );
        assert.equal(new Set(row.map((c) => c.hash)).size, row.length, name + ' duplicate');
        total += row.length;
      }
    }
    assert.equal(total, 4 * 16 + 2 * 16 * 4 + 23 * 8 * 8);
    if (reference) assert.deepEqual(report, reference);
    reference = report;
    console.log(mode, total, 'active sprite cells');
  }
  // Decode failure should select the existing small sprite, even with HTTP success.
  const small = await browser.newPage({ serviceWorkers: 'block' });
  small.on('pageerror', (e) => errors.push(e.message));
  const invalid = [];
  await small.route('**/assets/monsters/{slime,goblin}.png', (route) => {
    invalid.push(new URL(route.request().url()).pathname.split('/').at(-1));
    return route.fulfill({ contentType: 'image/png', body: 'damaged' });
  });
  await small.goto(server.resolvedUrls.local[0] + '?renderer=canvas');
  await small.waitForFunction(() => window.__pixelIsekai?.game);
  assert.deepEqual(invalid.sort(), ['goblin.png', 'slime.png']);
  assert.deepEqual(
    await small.evaluate(() =>
      ['slime','goblin'].map(id=>{
        const img=window.__pixelIsekai.assets.sprites[id];
        return [img.naturalWidth,img.naturalHeight];
      }),
    ),
    [
      [384, 128],
      [384, 128],
    ],
  );
  assert.equal(await small.evaluate(()=>window.__pixelIsekai.assets.actors.skins.slice(2).filter(Boolean).length),23);
  await small.close();
  const broken=await browser.newPage({serviceWorkers:'block'});
  const atlas='**/assets/actors/parts/town.webp';
  await broken.route(atlas,r=>r.fulfill({contentType:'image/webp',body:'damaged'}));
  await broken.goto(server.resolvedUrls.local[0]);
  const retry=broken.getByText('重新加载',{exact:true});
  await retry.waitFor();
  assert.equal(await broken.evaluate(()=>!!window.__pixelIsekai?.game),false);
  await broken.unroute(atlas);
  await retry.click();
  await broken.waitForFunction(()=>window.__pixelIsekai?.game);
  assert.equal(await broken.evaluate(()=>window.__pixelIsekai.assets.actors.skins.slice(2).filter(Boolean).length),23);
  await broken.close();
  // Required sheets have no small fallback. A damaged source must stop loading and offer retry.
  const required=await browser.newPage({serviceWorkers:'block'});
  await required.route('**/assets/monsters/*.png',r=>r.fulfill({contentType:'image/png',body:'damaged'}));
  await required.goto(server.resolvedUrls.local[0]);
  await required.getByText('重新加载',{exact:true}).waitFor();
  assert.equal(await required.evaluate(()=>!!window.__pixelIsekai?.game),false);
  await required.close();
  const galleryPage = await browser.newPage({ viewport: { width: 1080, height: 820 } });
  galleryPage.on('pageerror', (e) => errors.push(e.message));
  for(const id of ['day','night','dungeon']){
    const file='webgpu-'+id+'.png';
    const bytes=await readFile(dir+'/'+file);
    galleryMarkup=galleryMarkup.replace(file,'data:image/png;base64,'+bytes.toString('base64'));
  }
  await galleryPage.setContent(galleryMarkup);
  await galleryPage.click('#next');
  await galleryPage.click('#contact');
  assert.equal(await galleryPage.locator('article').count(), 40);
  assert.equal(await galleryPage.locator('#toggle').textContent(), '播放');
  await galleryPage.screenshot({ path: dir + '/motion.png' });
  await galleryPage.click('#bones');
  assert.equal(await galleryPage.locator('article i:visible').count(), 26);
  await galleryPage.screenshot({ path: dir + '/joints.png' });
  await galleryPage.close();
  console.log('PASS damaged image fallback and animation gallery');
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}
