import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { chromium } from 'playwright-core';

// Isolated developer render fixture, not a player-level or production portal test.
// Imports the project's real region factory, asset atlas, tile detail, minimap and chunk painter.
await mkdir('.verify/valley-terrain', { recursive: true });
const output = await mkdtemp('.verify/valley-terrain/run-');
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false } });
let browser;
const results = [], errors = [];
try {
  await server.listen();
  const port = server.httpServer.address().port;
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
  page.on('requestfailed', r => errors.push(r.url()));
  await page.route('**/valley-fixture.html', route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><html><head><meta charset="utf-8"><style>
      body{margin:0;background:#121826;color:#eee;font:16px system-ui}main{display:flex;gap:22px;padding:18px}
      canvas{image-rendering:pixelated;display:block}#map{width:320px;height:320px}#viewport{width:960px;height:540px}
      h2,h3{margin:5px 0 12px}small{color:#bccadf}</style></head>
      <body><main><section><h2 id="name">失色河谷</h2><small>研发地形验收 · 非正式可进入关卡</small>
      <canvas id="viewport" width="960" height="540"></canvas></section><aside><h3>实际地图缩略图</h3>
      <canvas id="map" width="96" height="96"></canvas><h3 id="info"></h3></aside></main></body></html>`,
  }));
  await page.goto(`http://127.0.0.1:${port}/valley-fixture.html`);
  await page.evaluate(async () => {
    const { createValleyWorld } = await import('/src/world/index.ts');
    const load = async src => {
      const image = new Image();
      image.src = src;
      await image.decode();
      return image;
    };
    const [tiles, paving] = await Promise.all([
      load('/assets/ai/env/tileset.png'), load('/assets/web/paving.webp'),
    ]);
    const worlds = [createValleyWorld(tiles, false, paving), createValleyWorld(tiles, true, paving)];
    window.renderValley = (restored, location) => {
      const { query, surface } = worlds[restored ? 1 : 0];
      const points = {
        entry: query.entry, bridge: { x: 48 * 16, y: 49 * 16 + 8 },
        ridge: { x: 48 * 16, y: 79 * 16 + 8 }, destination: query.destination,
      };
      const p = points[location], x = p.x - 240, y = p.y - 135;
      const canvas = document.querySelector('#viewport'), c = canvas.getContext('2d');
      c.setTransform(1,0,0,1,0,0);
      c.fillStyle = '#0d1121'; c.fillRect(0,0,960,540);
      c.setTransform(2,0,0,2,0,0);
      surface.drawStatic(c,x,y,480,270);
      surface.drawMotion(c,x,y,1,false,480,270);
      const map = document.querySelector('#map').getContext('2d');
      map.clearRect(0,0,96,96);
      map.drawImage(surface.miniCanvas,0,0);
      document.querySelector('#name').textContent = '失色河谷 · ' + ({
        entry:'渡口来处', bridge:'断桥', ridge:'南侧石道', destination:'失色台地',
      })[location];
      document.querySelector('#info').textContent = (restored?'桥已修复':'桥未修复') + ' · ' + query.width + '×' + query.height + ' px';
      const image = c.getImageData(0,0,960,540).data, colors = new Set();
      for (let i=0; i<image.length; i+=64) colors.add(image[i]+','+image[i+1]+','+image[i+2]);
      return {
        location, restored, blocked: query.circleBlocked(p.x,p.y,6), colors:colors.size,
        cached:surface.cachedChunks, mini:[surface.miniCanvas.width,surface.miniCanvas.height],
        pixel:[...c.getImageData(480,270,1,1).data],
        miniBridge:[...map.getImageData(48,49,1,1).data],
        unchangedSample:[...map.getImageData(15,63,1,1).data],
        chunks:surface.visibleTerrainChunks(x,y,480,270).map(k=>k.id),
        beyond:surface.visibleTerrainChunks(query.width,0,480,270).length,
      };
    };
  });
  for (const [restored, location] of [[false,'entry'],[false,'bridge'],[true,'bridge'],[false,'ridge'],[false,'destination']]) {
    const row = await page.evaluate(([restored,location]) => window.renderValley(restored,location), [restored,location]);
    assert.equal(row.blocked, !restored && location === 'bridge');
    assert.ok(row.colors > 20 && row.cached <= 12);
    assert.deepEqual(row.mini,[96,96]);
    assert.equal(row.beyond,0);
    assert.ok(row.chunks.every(id => id.startsWith(restored?'faded-valley:restored:':'faded-valley:draft:')));
    row.shot = `${location}-${restored?'restored':'draft'}.png`;
    await page.screenshot({path:output+'/'+row.shot});
    results.push(row);
  }
  assert.notDeepEqual(results[1].pixel,results[2].pixel);
  assert.notDeepEqual(results[1].miniBridge,results[2].miniBridge);
  assert.deepEqual(results[1].unchangedSample,results[2].unchangedSample);
  assert.deepEqual(errors,[]);
  console.log('PASS actual terrain surfaces, two river crossings, tile-change pixels, independent 96×96 minimaps and bounded chunk caches');
} finally {
  await writeFile(output+'/report.json', JSON.stringify({results,errors},null,2));
  await browser?.close();
  await server.close();
}
console.log(output);
