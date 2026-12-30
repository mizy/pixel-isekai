// Local Chrome, no gameplay saves or dependencies on a running game.
import { exercise } from '../../scripts/simulation/drills.mjs';
import { decode } from '../../tools/replay/decoder.mjs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { strict as assert } from 'node:assert';
import { mkdir, writeFile } from 'node:fs/promises';
import { createSimulator } from '../../scripts/simulation/engine.mjs';
import { bosses } from '../../scripts/simulation/units.mjs';
const dir = '.verify/sim/phone';
await mkdir(dir, { recursive: true });
const sim = createSimulator();
const spec = {
  ffa: true,
  units: bosses.map((type, i) => ({
    type,
    at: [
      [130, 154],
      [244, 225],
      [363, 188],
      [344, 100],
      [202, 102],
    ][i],
  })),
};
const { replay } = sim.run(spec, { replay: true });
const sample = JSON.stringify(replay);
const reader = decode(replay);
const warningTick = replay.frames.findIndex((_, i) =>
  reader.seek(i).some((m) => m.kind === 'goblin_king' && m.hp > 0 && m.bossTelegraph > 0 && !(m.flashT > 0)),
);
assert.ok(warningTick >= 0);
const server = await createServer({
  server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
  logLevel: 'error',
});
await server.listen();
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const issues = [];
  for (const [width, height] of [
    [844, 390],
    [568, 320],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true });
    page.on('pageerror', (e) => issues.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') issues.push(m.text());
    });
    page.on('response', (r) => {
      if (r.status() >= 400) issues.push(r.url());
    });
    page.on('requestfailed', (r) => issues.push(r.url()));
    await page.route('**/.verify/simulation/000.replay.json', (route) =>
      route.fulfill({ contentType: 'application/json', body: sample }),
    );
    await page.addInitScript(() => {
      // Count actual Web Audio starts, independent of the state of the speaker icon.
      window.voiceCount = 0;
      window.materialDraws = [];
      const draw=CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function(source,...rect) {
        if (window.fall && source.src?.includes('/rigs/goblin-')) {
          window.fall.push(this.globalAlpha);
        }
        if(window.watchClothes && source.height===444 && rect.length===8 && rect[1]>=156) {
          window.materialDraws.push(rect[1]);
        }
        return draw.call(this,source,...rect);
      };
      for (const ctor of [AudioBufferSourceNode, OscillatorNode]) {
        const start = ctor.prototype.start;
        ctor.prototype.start = function (...args) {
          window.voiceCount++;
          return start.apply(this, args);
        };
      }
    });
    await page.goto(server.resolvedUrls.local[0] + 'tools/replay/');
    const wait = (t) =>
      page.waitForFunction((t) => document.querySelector('time').textContent.endsWith('\n' + t + ' f'), t, {
        timeout: 8000,
      });
    await wait(0);
    assert.ok(
      await page.evaluate(
        () =>
          visualViewport.width === screen.width &&
          document.documentElement.scrollWidth === innerWidth &&
          document.documentElement.scrollHeight === innerHeight,
      ),
    );
    assert.ok(
      await page.evaluate(() =>
        [...document.querySelectorAll('button,select,label')].every(
          (b) =>
            b.offsetWidth >= 44 &&
            b.offsetHeight >= 44 &&
            b.getBoundingClientRect().left >= 0 &&
            b.getBoundingClientRect().right <= visualViewport.width &&
            b.getBoundingClientRect().bottom <= visualViewport.height,
        ),
      ),
    );
    const snap = (label) => page.screenshot({ path: dir + '/' + width + '-' + label + '.png' });
    await snap('start');
    await page.tap('#next');
    await wait(1);
    await page.tap('#prev');
    await wait(0);
    await page.selectOption('#rate', { label: '0.25×' });
    await page.tap('#play');
    await page.waitForFunction(() => +document.querySelector('#bar').value > 2);
    await page.tap('#play');
    assert.equal(await page.textContent('#play'), '▶');
    await page.selectOption('#camera', '0');
    assert.match(await page.textContent('#focus'), /银鬃狼王/);
    await page.selectOption('#camera', 'action');
    const seek = (t) =>
      page.locator('#bar').evaluate((bar, t) => {
        bar.value = t;
        bar.dispatchEvent(new Event('input'));
      }, t);
    // A released asset bundle falls back to applying a filter to every primitive on the main canvas.
    await page.evaluate(() => {
      const ctx = document.querySelector('canvas').getContext('2d');
      const descriptor = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'filter');
      window.mainFilters = [];
      Object.defineProperty(ctx, 'filter', {
        configurable: true,
        get: descriptor.get,
        set(value) {
          window.mainFilters.push(value);
          descriptor.set.call(this, value);
        },
      });
    });
    await seek(warningTick);
    await wait(warningTick);
    assert.deepEqual(
      await page.evaluate(() => {
        delete document.querySelector('canvas').getContext('2d').filter;
        return window.mainFilters;
      }),
      [],
    );
    await seek(103);
    await wait(103);
    await snap('battle');
    await page.selectOption('#camera', 'all');
    await page.selectOption('#rate', { label: '8×' });
    await seek(replay.result.ticks - 80);
    await page.tap('#play');
    await wait(replay.result.ticks);
    assert.ok(await page.textContent('#status'));
    await page.tap('#back');
    await wait(0);
    const upload = (text) =>
      page.setInputFiles('#file', {
        name: 'battle.replay.json',
        mimeType: 'application/json',
        buffer: Buffer.from(text),
      });
    await upload('{}');
    await page.waitForSelector('#status:not(:empty)');
    const traits={attack:0,haste:0,critical:0};
    const kit={items:[
      {style:'银鬃甲',slot:1,rank:1,traits}, {style:'星火戒',slot:2,rank:2,traits},
    ],marks:0,armor:1,ring:2};
    await page.evaluate(()=>window.watchClothes=true);
    await upload(
      JSON.stringify(
        sim.run(
          {
            units: [
              { type: 'hero', team: 'A', gear:{kit} },
              { type: 'goblin', team: 'B' },
            ],
          },
          { replay: true },
        ).replay,
      ),
    );
    await page.waitForFunction(() => document.querySelector('#camera').options.length === 5);
    await page.tap('#next');
    await wait(1);
    const draws=await page.evaluate(()=>{window.watchClothes=false;return window.materialDraws});
    assert.ok(draws.some(y=>y>=156 && y<300) && draws.some(y=>y>=300),'live playback must draw both garment materials');
    await page.screenshot({path:dir+'/'+width+'-mixed-kit.png'});
    await upload(
      JSON.stringify(
        sim.run(
          {
            seconds: 3,
            units: [
              { type: 'hero', team: 'A', ai: 'human', skillSlots: [], at: [240, 160] },
              { type: 'wolf_king', team: 'B', at: [277, 160] },
            ],
          },
          { replay: true },
        ).replay,
      ),
    );
    await page.waitForFunction(() => document.querySelector('#focus').textContent.includes('普通'));
    await seek(33);
    await wait(33);
    assert.match(await page.textContent('#focus'), /避险.*ms/);
    await snap('reaction');
    await seek(0);
    await wait(0);
    assert.match(await page.textContent('#focus'), /观察中/);
    const equipped = sim.run(
      {
        seed: 1,
        seconds: 8,
        units: [
          { type: 'hero', team: 'A', ai: 'human', skillSlots: ['parry', 'dodge', 'crescent'], at: [240, 160] },
          { type: 'wolf_king', team: 'B', at: [277, 160] },
        ],
      },
      { replay: true },
    ).replay;
    await upload(JSON.stringify(equipped));
    await page.waitForFunction(
      (t) => +document.querySelector('input[type=range]').max === t,
      equipped.result.ticks,
    );
    await page.selectOption('#camera', '0');
    for (const [kind, value, label, name] of [
      ['release', 'crescent', /月斩/, 'crescent'],
      ['swing', 2, /普攻 3\/3/, 'combo'],
      ['parry', undefined, /盾反成功/, 'parry'],
      ['release', 'dodge', /闪避/, 'dodge'],
    ]) {
      const e = equipped.events.find((e) => e.actor === 0 && e.kind === kind && e.value === value);
      assert.ok(e, name);
      await seek(e.tick + 2);
      await wait(e.tick + 2);
      assert.match(await page.textContent('#focus'), label);
      await snap(name);
    }
    const battle = sim.run(
      {
        seed: 8,
        seconds: 5,
        units: [
          { type: 'npc:vera', ai: 'aggressive', weapon: 'iron_sword', team: 'A', at: [212, 160] },
          { type: 'forest_wolf', team: 'B', at: [247, 160] },
        ],
      },
      { replay: true },
    ).replay;
    const hit = battle.events.find((e) => e.kind === 'hit' || e.kind === 'crit');
    assert.ok(hit);
    await upload(JSON.stringify(battle));
    await page.waitForFunction(() => document.querySelector('#camera').textContent.includes('薇拉'));
    const count = () => page.evaluate(() => window.voiceCount);
    const before = await count();
    await seek(hit.tick);
    await wait(hit.tick);
    await snap('vera');
    await seek(0);
    await wait(0);
    assert.equal(await count(), before);
    await page.tap('#sound');
    assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'false');
    await page.tap('#play');
    await wait(battle.result.ticks);
    assert.equal(await count(), before);
    await page.tap('#sound');
    await page.selectOption('#rate', { label: '1×' });
    await page.tap('#play');
    await wait(battle.result.ticks);
    assert.ok((await count()) >= before + 6);
    const after = await count();
    await seek(hit.tick);
    await wait(hit.tick);
    assert.equal(await count(), after);
    const finale=sim.run({seed:13,map:'open',seconds:8,units:[
      {type:'hero',team:'A',ai:'expert',at:[218,150]},
      {type:'goblin',team:'B',at:[236,150]},
    ]},{replay:true}).replay;
    const last=finale.result.ticks;
    assert.ok(finale.events.some(e=>e.kind==='death'&&e.tick===last&&e.target===1));
    await upload(JSON.stringify(finale));
    await page.waitForFunction(()=>document.querySelector('#camera').textContent.includes('哥布林'));
    await seek(last-1);
    await wait(last-1);
    await page.evaluate(()=>window.fall=[]);
    await page.tap('#play');
    await wait(last);
    assert.equal(await page.textContent('#play'),'▶');
    const ended=await count();
    await page.waitForFunction(()=>window.fall.some(a=>a>0&&a<.8),null,{timeout:3000});
    const box=await page.locator('#status').boundingBox();
    const arena=await page.locator('canvas').boundingBox();
    assert.match(await page.textContent('#status'),/队胜利/);
    assert.ok(box.x>arena.x+arena.width*.58 && box.x+box.width<=arena.x+arena.width);
    assert.ok(box.y>=arena.y && box.y+box.height<arena.y+arena.height*.34);
    await snap('terminal');
    await page.waitForFunction(()=>window.fall.some(a=>a>0&&a<.08),null,{timeout:3000});
    assert.equal(await count(),ended);
    assert.equal(+(await page.inputValue('#bar')),last);
    await seek(0);
    await wait(0);
    assert.equal(await page.textContent('#status'),'');
    await page.evaluate(()=>window.fall=undefined);
    const match = sim.run({...exercise('open',1,false,false,true,'mirror'),seconds:8},{replay:true}).replay;
    await upload(JSON.stringify(match));
    await page.waitForFunction(()=>document.querySelector('#camera').options.length===11);
    const flank=match.events.find(e=>e.kind==='tactic'&&e.value==='flank');
    await page.selectOption('#camera',String(flank.actor));
    await seek(flank.tick);
    await wait(flank.tick);
    assert.match(await page.textContent('#focus'),/侧翼包抄/);
    await page.selectOption('#camera','action');
    await seek(188);
    await wait(188);
    await snap('formation');
    await page.selectOption('#camera','all');
    await snap('formation-wide');
    await page.close();
    console.log(width + '×' + height + ' passed');
  }
  await writeFile(dir + '/issues.json', JSON.stringify(issues));
  assert.deepEqual(issues, []);
} finally {
  await browser?.close();
  await server.close();
}
