import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
const out = '.verify/actor-plan/';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 920 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  const ready = (id) => page.waitForSelector('#big[data-ready="actor-' + id + '"]');
  const select = async (id, value) => {
    await page.selectOption('#' + id, value);
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    );
    assert(await page.locator('#big[data-ready]').count(), await page.textContent('#hint'));
  };
  const pixels = () =>
    page.locator('#big').evaluate((c) => {
      const x = document.createElement('canvas');
      x.width = 480;
      x.height = 540;
      x.getContext('2d').drawImage(c, -300, -24);
      return x.toDataURL();
    });
  await page.goto('http://127.0.0.1:' + (process.env.STUDIO_PORT || 5219) + '/actor#actor-mira');
  await ready('mira');
  assert.equal(await page.locator('.actorBases option').count(), 6);
  await page.fill('.actorRack input', 'hair/bob');
  await page.selectOption('.rackFields select', '男');
  await page.selectOption('.actorBases', 'actor-male-base');
  await ready('male-base');
  await page.waitForSelector('[data-anatomy=legs]');
  assert(await page.locator('.bodyParts').isVisible());
  await page.fill('.actorRack input', '');
  await page.selectOption('.rackFields select', '全部');
  await page.fill('#filter', '素体');
  const bodies = ['male', 'female', 'child', 'sturdy', 'tall'];
  const stills = new Set();
  for (const body of bodies) {
    const code = { male: 'M0', female: 'F0', child: 'C0', sturdy: 'S0', tall: 'T0' }[body];
    await page
      .locator('#library button')
      .filter({ hasText: '素体 · ' + code })
      .first()
      .click();
    await ready(body + '-base');
    assert.equal(await page.inputValue('#wardrobeBody'), body);
    assert.equal(await page.inputValue('#clip'), 'standard');
    stills.add(await pixels());
  }
  assert.equal(stills.size, 5);
  await page.screenshot({ path: out + 'standards.png' });
  await page.click('#big');
  assert.equal(await page.inputValue('#direction'), 'right');
  await page.click('#big');
  await page.selectOption('#wardrobeBody', 'female');
  await ready('female-base');
  const swap = async (part, id) => {
    await page.selectOption('[data-anatomy="' + part + '"]', id);
    await page.waitForFunction(() =>
      document.querySelector('.bodyParts small').textContent.includes('已同步动态分件'),
    );
    await page.waitForTimeout(70);
  };
  const base = await pixels();
  await swap('legs', 'tall');
  const legs = await pixels();
  assert(legs !== base, '腿型未替换');
  await swap('arms', 'male');
  const mixed = await pixels();
  assert(mixed !== legs, '手臂未替换');
  await page.screenshot({ path: out + 'mixed.png' });
  await page.getByText('查看原型', { exact: true }).click();
  await page.waitForTimeout(70);
  assert((await pixels()) === base);
  await page.getByText('查看替换', { exact: true }).click();
  await page.waitForTimeout(70);
  assert((await pixels()) === mixed);
  await swap('torso', 'sturdy');
  const body = await pixels();
  assert(body !== mixed);
  await swap('head', 'child');
  assert((await pixels()) !== body);
  await page.getByText('全部还原', { exact: true }).click();
  await page.waitForTimeout(70);
  assert((await pixels()) === base);
  await select('clip','run');
  await select('direction','down');
  await page.click('#pause');
  const run = await pixels();
  await swap('arms','F1');
  assert((await pixels()) !== run, 'F1 运行图集未替换');
  await swap('arms','male');
  assert.equal(await page.inputValue('#clip'),'run');
  assert((await pixels()) !== run,'动态分件未生效');
  await page.getByText('全部还原', {exact:true}).click();
  await page.waitForTimeout(120);
  assert.equal((await pixels()) === run,true,'还原后未回到同一帧');
  await page.click('#pause');
  await page.fill('#filter', '');
  await page.click('[data-npc=mira]');
  await ready('mira');
  await page.click('#pause');
  await select('clip', 'idle');
  await select('direction', 'down');
  const original = await pixels(),
    swaps = new Set();
  for (const body of bodies) {
    await select('wardrobeBody', body);
    assert.equal(await page.inputValue('#wardrobeSet'), 'mira');
    swaps.add(await pixels());
  }
  assert.equal(swaps.size, 5);
  await select('wardrobeBody', 'female');
  assert((await pixels()) === original);
  await select('wardrobeMood', 'think');
  assert((await pixels()) !== original);
  await select('direction', 'up');
  const back = await pixels();
  await select('wardrobeMood', 'surprise');
  assert((await pixels()) === back);
  for(const dir of ['se','sw','left','right','ne','nw']){
    await select('direction',dir);
    await select('wardrobeMood','neutral');
    const neutral=await pixels();
    await select('wardrobeMood','think');
    assert.equal((await pixels())===neutral,dir==='ne'||dir==='nw','表情方向 '+dir);
  }
  await select('wardrobeMood','surprise');
  await select('direction', 'down');
  await page.screenshot({ path: out + 'expression.png' });
  await select('wardrobe', 'portrait');
  const face = await pixels();
  await page.fill('.actorRack input', 'face/dot-rosa-face');
  await page.click('[data-part="face/dot-rosa-face"]');
  await page.waitForFunction(() => document.querySelector('#wardrobeSet').value === 'custom');
  await page.waitForTimeout(100);
  assert((await pixels()) !== face);
  assert.equal(await page.inputValue('#wardrobeMood'), 'surprise');
  await select('wardrobeMood', 'speak');
  await select('wardrobeMood', 'blink');
  await select('wardrobe', 'look');
  await select('clip', 'run');
  await select('wardrobeBody', 'sturdy');
  assert.equal(await page.inputValue('#wardrobeSet'), 'custom');
  await page.click('[data-npc=roland]');
  await ready('roland');
  assert.equal(await page.inputValue('#wardrobeBody'), 'male');
  assert.equal(await page.inputValue('#wardrobeMood'), 'neutral');
  await page.setViewportSize({ width: 568, height: 320 });
  await page.selectOption('.actorBases', 'actor-sturdy-base');
  await ready('sturdy-base');
  await page.waitForSelector('[data-anatomy=legs]');
  await swap('arms', 'female');
  await page.keyboard.press('Escape');
  await page.screenshot({ path: out + 'body-shortcut-mobile.png' });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.selectOption('.actorBases', 'actor-sturdy-base');
  await page.waitForSelector('[data-anatomy=legs]');
  assert.equal(await page.inputValue('[data-anatomy=arms]'), 'female');
  assert.deepEqual(errors, []);
  console.log('5 standard sheets, body swaps, front/back, face swap and reset OK');
} finally {
  await browser.close();
}
