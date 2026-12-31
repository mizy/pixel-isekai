/* global console, process, performance */
// Independent client. Produce via public commands, consume only shipped files.
import fs from 'node:fs'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { command } from '../sdk/index.mjs'
import { recipe } from './art.mjs'
const { createCanvas, loadImage } = createRequire(import.meta.url)('@napi-rs/canvas')
const root = resolve(process.argv[2])
fs.mkdirSync(root)
const read = f => JSON.parse(fs.readFileSync(f))
const write = (f, x) => fs.writeFileSync(f, JSON.stringify(x, null, 2))
const png = (ctx, f) => fs.writeFileSync(f, ctx.canvas.toBuffer('image/png'))
async function player(dir) {
  const p = read(join(dir, 'runtime.json')),
    images = {}
  assert.equal(p.schemaVersion, 1)
  const { draw, sample } = await import(pathToFileURL(join(dir, 'player.mjs')))
  for (const part of p.parts) {
    assert(!part.license)
    const im = await loadImage(join(dir, part.texture))
    images[part.id] = im
    const c = createCanvas(im.width, im.height).getContext('2d')
    c.drawImage(im, 0, 0)
    im.pixels = c.getImageData(0, 0, im.width, im.height).data
  }
  const frame = (clip, t, mode) => {
    const ctx = createCanvas(p.width, p.height).getContext('2d')
    const pose = sample(p, clip, t, mode)
    draw(ctx, p, images, pose)
    return { ctx, pose }
  }
  return { p, frame }
}
const stats = {}
for (const [name, clip, tick, track, value] of [
  ['knight', 'heavy', 480, 'coat.ffd', 1.1],
  ['mira', 'smile', 800, 'mouth.ffd', 1.45],
  ['drop', 'bounce', 640, 'body.ffd', 1.12],
]) {
  const start = performance.now()
  const project = join(root, name),
    dest = kind => join(root, name + '-' + kind)
  const run = async (action, options = {}) => {
    const r = await command(action, { project, ...options })
    assert(r.ok, JSON.stringify(r.issues.slice(0, 2)))
    return r
  }
  const input = recipe(name, root)
  await run('new', { input, root })
  await run('bind', { base: 1 })
  const original = (await run('inspect')).data
  const { width: w, height: h } = original
  await run('export', { format: 'runtime', revision: 2, out: dest('draft') })
  const draft = await player(dest('draft'))
  const ops = [{ op: 'key', clip, tick, track, value }]
  write(dest('patch.json'), ops)
  await run('apply', { base: 2, ops })
  const current = (await run('inspect')).data
  assert.equal(current.revision, 3)
  original.revision++
  original.clips[clip].tracks[track].find(k => k[0] === tick)[1] = value
  assert.deepEqual(current, original)
  const qa = (await run('validate', { revision: 3 })).data
  const buildMs = performance.now() - start
  for (const format of ['runtime', 'web', 'atlas', 'mp4'])
    await run('export', { format, revision: 3, out: dest(format) })
  const { p, frame } = await player(dest('runtime'))
  const baked = read(join(dest('atlas'), 'frames.json'))
  const video = read(join(dest('mp4'), 'frames.json'))
  assert.equal(baked.fps, video.fps)
  let i = 0,
    ms = 0
  const strip = createCanvas(w * Object.keys(p.clips).length, h).getContext('2d')
  const alpha = []
  for (const [id, anim] of Object.entries(p.clips)) {
    const step = p.timebase / baked.fps
    assert.equal(step, 40)
    for (let t = 0; t < anim.duration; t += step) {
      const now = performance.now()
      const { ctx, pose } = frame(id, t)
      ms += performance.now() - now
      for (const { frames } of [baked, video]) {
        assert.equal(frames[i].clip, id)
        assert.equal(frames[i].tick, t)
        assert.deepEqual(pose.points, frames[i].points)
      }
      if (name === 'knight') assert.deepEqual(pose.points.grip, pose.points.hand)
      if (t === (anim.events?.[0]?.tick ?? 0))
        strip.drawImage(ctx.canvas, Object.keys(p.clips).indexOf(id) * w, 0)
      if (name === 'drop') {
        const data = ctx.getImageData(0, 0, w, h).data
        let area = 0,
          bottom = 0
        for (let j = 3; j < data.length; j += 4)
          if (data[j] > 127) {
            area++
            bottom = Math.floor(j / 4 / w)
          }
        alpha.push({ t, area, bottom })
      }
      i++
    }
  }
  assert.equal(i, baked.frames.length)
  assert.equal(i, video.frames.length)
  png(strip, dest('poses.png'))
  const variants = [...'ABC'].map(mode => frame(clip, tick, mode).ctx)
  const before = draft.frame(clip, tick).ctx
  const row = createCanvas(w * 4, h).getContext('2d')
  for (const [j, c] of [...variants, before].entries()) row.drawImage(c.canvas, w * j, 0)
  png(row, dest('ABC-before.png'))
  assert(!variants[2].canvas.toBuffer('image/png').equals(before.canvas.toBuffer('image/png')))
  png(frame(clip, tick).ctx, dest('native.png'))
  if (name === 'mira') {
    const blink = createCanvas(2048, 1024).getContext('2d')
    for (const [j, m] of [...'CD'].entries())
      blink.drawImage(frame(clip, 400, m).ctx.canvas, 1024 * j, 0)
    png(blink, dest('blink.png'))
  }
  if (name === 'drop') {
    assert(Math.abs(alpha[16].bottom - alpha[0].bottom) <= 1)
    assert(alpha[16].area > alpha[0].area * 0.75)
  }
  const bytes = kind =>
    fs.readdirSync(dest(kind), { recursive: true }).reduce((sum, f) => {
      const st = fs.statSync(join(dest(kind), f))
      return sum + (st.isFile() ? st.size : 0)
    }, 0)
  stats[name] = {
    qa,
    frames: i,
    buildMs,
    playMsPerFrame: ms / i,
    totalMs: performance.now() - start,
    bytes: Object.fromEntries(['runtime', 'web', 'atlas', 'mp4'].map(k => [k, bytes(k)])),
    alpha,
  }
  console.log(name, stats[name].frames, stats[name].totalMs)
  write(join(root, 'results.json'), stats)
}
