// Real input only; capture rendered canvas text and visible mobile controls.
// Usage: node tests/e2e/prologue-onboarding.mjs http://127.0.0.1:5192
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';

const base = process.argv[2] || 'http://127.0.0.1:5184';
const output = resolve(process.env.PIXEL_ONBOARDING_OUTPUT || '.shots/onboarding');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const records = [];
const errors = [];

async function session(name, options, exercise) {
  const ctx = await browser.newContext(options);
  try {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(name + ': ' + e));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(name + ': ' + m.text()); });
    page.on('response', (r) => { if (r.status() >= 400) errors.push(name + ': ' + r.status() + ' ' + r.url()); });
    if (name === 'desktop') {
      await page.addInitScript(() => {
        let texts = [];
        window.__captureRenderedText = () => { const old = texts; texts = []; return [...new Set(old)]; };
        const proto = CanvasRenderingContext2D.prototype;
        const original = proto.fillText;
        proto.fillText = function (text, ...args) {
          if (typeof text === 'string' && text.trim()) {
            texts.push(text);
            if (texts.length > 20000) texts = texts.slice(-10000);
          }
          return original.call(this, text, ...args);
        };
      });
    }
    await page.goto(base, { waitUntil: 'networkidle' });
    await page.waitForSelector('body[data-ready="1"]', { timeout: 60000 });
    await exercise(page);
  } finally {
    await ctx.close();
  }
}

async function rendered(page, name, expected, wait = 150) {
  await page.waitForTimeout(wait);
  const texts = await page.evaluate(() => window.__captureRenderedText());
  assert.ok(texts.some((text) => text.includes(expected)), name + ': missing ' + expected);
  records.push({ name, expected, texts });
  await page.screenshot({ path: resolve(output, name + '.png') });
}

try {
  await session('desktop', { viewport: { width: 1440, height: 810 } }, async (page) => {
    await rendered(page, 'title', 'Enter 确认');
    assert.ok(!records.at(-1).texts.some(text => /J 斩|K 火球|L 改写/.test(text)));
    await page.keyboard.press('Enter');
    await page.waitForSelector('body[data-game-mode="slots"]');
    await page.keyboard.press('Enter');
    await page.waitForSelector('body[data-game-mode="prologue"]');
    await rendered(page, 'intro', 'E / 空格 / Enter / 点击 开始');
    await page.waitForTimeout(2500);
    await page.evaluate(() => window.__captureRenderedText());
    await page.keyboard.press('e');
    await rendered(page, 'typing', '补全本句', 100);
    await page.keyboard.press('e');
    await rendered(page, 'complete', 'E / 空格 / Enter / 点击 继续', 160);
    await page.keyboard.press('Enter');
    await rendered(page, 'next-line', '补全本句', 100);
    await page.keyboard.press('s');
    await rendered(page, 'recap', 'E / 空格 / Enter / 点击继续', 520);
    await page.keyboard.press('x');
    await rendered(page, 'recap-unrelated-key', '序 章 · 回 放 卡', 100);
    await page.keyboard.press('Enter');
    await page.waitForSelector('body[data-game-mode="play"]');
    await rendered(page, 'first-town', '去西北边蓝顶的冒险者公会', 250);
  });

  await session('portrait', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, async (page) => {
    const button = (name) => page.getByRole('button', { name, exact: true });
    const journal = page.locator('#journal');
    await button('新游戏').tap();
    await button('确认').tap();
    await page.waitForSelector('body[data-game-mode="prologue"]');
    await page.waitForTimeout(2600);
    await button('互动').tap();
    await button('补全本句').waitFor();
    const partial = await journal.innerText();
    await page.screenshot({ path: resolve(output, 'portrait-typing.png') });
    await button('补全本句').tap();
    await button('继续').waitFor();
    const complete = await journal.innerText();
    assert.ok(complete.length > partial.length);
    const layering = await page.evaluate(() => {
      const dialogue = document.querySelector('#journal');
      const hud = document.querySelector('#game-hud-overlay');
      const actions = document.querySelector('#actions');
      const rect = dialogue.getBoundingClientRect();
      return {
        visible: !dialogue.hidden && getComputedStyle(dialogue).display !== 'none',
        sameParent: dialogue.parentElement === hud.parentElement,
        textZ: Number(getComputedStyle(dialogue).zIndex),
        canvasZ: Number(getComputedStyle(hud).zIndex),
        inView: rect.top >= 0 && rect.bottom <= innerHeight && rect.width > 0,
        noButtonOverlap: rect.bottom <= actions.getBoundingClientRect().top,
      };
    });
    assert.ok(layering.visible && layering.sameParent && layering.textZ > layering.canvasZ && layering.inView && layering.noButtonOverlap, JSON.stringify(layering));
    await page.screenshot({ path: resolve(output, 'portrait-complete.png') });
    await button('继续').tap();
    await button('补全本句').waitFor();
    const next = await journal.innerText();
    assert.notEqual(next, complete);
    await button('跳过看摘要').tap();
    await page.waitForTimeout(550);
    await button('继续').tap();
    await page.waitForSelector('body[data-game-mode="play"]');
    records.push({ name: 'portrait', partial, complete, next, layering });
    await page.screenshot({ path: resolve(output, 'portrait-town.png') });
  });
  assert.deepEqual(errors, []);
  console.log('onboarding: desktop + portrait passed, 0 console/page/network errors');
} finally {
  await writeFile(resolve(output, 'report.json'), JSON.stringify({ base, records, errors }, null, 2));
  await browser.close();
}
