/* global console, process, document, Event, Buffer */
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { command } from '../sdk/index.mjs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const { createCanvas, loadImage } = require('@napi-rs/canvas')
const dir = resolve(process.argv[2]),
  errors = [],
  network = [],
  diff = {}
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } })
  page.on('pageerror', err => errors.push(err.message))
  page.on('console', m => {
    if (['warning', 'error'].includes(m.type())) errors.push(m.text())
  })
  page.on('requestfailed', r => errors.push(r.url()))
  page.on('request', r => {
    if (!r.url().startsWith('data:')) network.push(r.url().split('/').slice(-2).join('/'))
  })
  for (const [name, clip, tick] of [
    ['knight', 'heavy', 480],
    ['mira', 'smile', 800],
    ['drop', 'bounce', 640],
  ]) {
    await page.goto(pathToFileURL(join(dir, name + '-web/index.html')).href)
    await page.waitForFunction(
      () => document.querySelector('#clock').textContent.length > 0,
      null,
      { timeout: 8000 }
    )
    await page.selectOption('#clip', clip)
    await page.click('#play')
    await page.waitForFunction(() => Number(document.querySelector('#time').value) > 0)
    await page.click('#play')
    await page.locator('#time').evaluate((el, t) => {
      el.value = t
      el.dispatchEvent(new Event('input'))
    }, tick)
    await page.click('#prev')
    await page.click('#next')
    assert.equal(await page.inputValue('#time'), String(tick))
    const actual = await page.locator('canvas').evaluate(c => c.toDataURL())
    const pixels = async url => {
      const im = await loadImage(url)
      const ctx = createCanvas(im.width, im.height).getContext('2d')
      ctx.drawImage(im, 0, 0)
      return ctx.getImageData(0, 0, im.width, im.height).data
    }
    const a = await pixels(Buffer.from(actual.split(',')[1], 'base64')),
      b = await pixels(join(dir, name + '-native.png'))
    assert.equal(a.length, b.length)
    let delta = 0
    for (let j = 0; j < a.length; j++) delta += Math.abs(a[j] - b[j])
    diff[name] = delta / a.length
    assert(diff[name] < 4, JSON.stringify(diff))
    await page.screenshot({ path: join(dir, name + '-studio.png') })
    await page.selectOption('#mode', 'A')
    await page.selectOption('#mode', 'C')
    await page.check('#native')
    if (name === 'knight') {
      await page.selectOption('#equip', 'sabre')
      await page.selectOption('#track', 'coat.ffd')
      await page.fill('#value', '0.7')
      await page.click('#key')
      await page.click('#undo')
      assert.equal(await page.inputValue('#value'), '1.1')
      await page.fill('#value', '0.85')
      await page.click('#key')
      const download = page.waitForEvent('download')
      await page.click('#save')
      const ops = JSON.parse(fs.readFileSync(await (await download).path()))
      const project = join(fs.mkdtempSync(join(dir, 'browser-edit-')), 'project')
      fs.cpSync(join(dir, name), project, { recursive: true, errorOnExist: true, force: false })
      assert.equal((await command('apply', { project, base: 3, ops })).revision, 4)
      const { data } = await command('inspect', { project })
      assert.equal(data.equipment, 'sabre')
      assert.equal(data.clips.heavy.tracks['coat.ffd'].find(k => k[0] === 480)[1], 0.85)
    }
  }
  assert.deepEqual(errors, [])
  assert.equal(network.length, 3)
  const report = { chrome: browser.version(), errors, network, diff }
  console.log(report)
  fs.writeFileSync(join(dir, 'browser.json'), JSON.stringify(report, null, 2))
} finally {
  await browser.close()
}
