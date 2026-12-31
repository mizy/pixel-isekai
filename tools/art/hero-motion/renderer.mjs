// Exercise the exported files via the game's public presentation boundary.
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { command } from 'mz-animate'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { createCanvas, loadImage } from '@napi-rs/canvas'

const root = resolve(process.argv[2])
const project = join(root, 'project')
const dest = mkdtempSync(join(root, 'renderer-'))
const out = join(dest, 'atlas')
const result = await command('export', { project, revision: 2, out, clip: 'run', format: 'atlas' })
assert.ok(result.ok, JSON.stringify(result.issues.slice(0, 2)))
const files = new Map([
  ['atlas.png', 'image/png'],
  ['frames.json', 'application/json'],
  ['atlas.mjs', 'text/javascript'],
  ['pixel-isekai.mjs', 'text/javascript'],
])
function serve(req, res, next) {
  if (req.url === '/fixture') {
    res.setHeader('Content-Type', 'text/html')
    return res.end('<!doctype html><link rel="icon" href="data:,"><style>body{margin:0}</style>')
  }
  const name = req.url.slice(1)
  if (!files.has(name)) return next()
  res.setHeader('Content-Type', files.get(name))
  res.end(readFileSync(join(out, name)))
}
const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 0, hmr: false },
  plugins: [
    {
      name: 'renderer-fixture',
      configureServer(s) {
        s.middlewares.use(serve)
      },
    },
  ],
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 512, height: 256 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('response', (r) => {
    if (!r.ok() && r.status() >= 400) errors.push(r.url())
  })
  page.on('requestfailed', (r) => errors.push(r.url()))
  await page.goto(server.resolvedUrls.local[0] + 'fixture')
  const status = await page.evaluate(async () => {
    const { WebGpuRendererHost } = await import('/src/graphics/index.ts')
    const { createPixelIsekaiAtlas } = await import('/pixel-isekai.mjs')
    const source = new Image()
    source.src = '/atlas.png'
    await source.decode()
    const atlas = createPixelIsekaiAtlas(await (await fetch('/frames.json')).json(), source)
    const scene = {
      time: 0,
      viewport: { logicalWidth: 512, logicalHeight: 256 },
      camera: { x: 0, y: 0 },
      ground: [],
      sprites: [],
      background: 0x152338,
    }
    const host = WebGpuRendererHost({
      container: document.body,
      width: 512,
      height: 256,
      sceneProvider: () => scene,
    })
    window.finish = () => host.destroy()
    window.frame = (ms) => {
      scene.time = ms / 1000
      scene.sprites = [128, 384].map((x, i) =>
        atlas.sprite('run', ms + i * 80, {
          id: 'runner-' + i,
          x,
          y: 128,
          width: 256,
          height: 256,
          anchorY: 0.5,
          mirrorX: i === 1,
        }),
      )
      host.render(scene)
      if (!host.isReady) throw Error(host.status.reason)
    }
    return host.start()
  })
  assert.equal(status.actualBackend, 'webgpu', JSON.stringify(status))
  const screen = page.locator('#game-canvas-webgpu')
  const captures = []
  for (const ms of [0, 160]) {
    await page.evaluate((t) => window.frame(t), ms)
    const shot = await screen.screenshot({ path: join(dest, ms + '.png') })
    const ctx = createCanvas(512, 256).getContext('2d')
    ctx.drawImage(await loadImage(shot), 0, 0)
    captures.push(ctx.getImageData(0, 0, 512, 256).data)
  }
  for (const side of [0, 256]) {
    let changed = 0
    for (let y = 0; y < 256; y++)
      for (let x = side; x < side + 256; x++) {
        const i = 4 * (512 * y + x)
        if (Math.abs(captures[0][i] - captures[1][i]) > 15) changed++
      }
    assert(changed > 100, 'runner did not change: ' + changed)
  }
  await page.evaluate(() => window.finish())
  assert.equal(await screen.count(), 0)
  assert.deepEqual(errors, [])
  console.log('WebGPU: two animated WorldSprites, clean teardown', dest)
} finally {
  await browser?.close()
  await server.close()
}
