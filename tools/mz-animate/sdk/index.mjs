/* global URL, structuredClone */
import fs from 'node:fs'
import { resolve, join, dirname, relative, isAbsolute } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { spawnSync } from 'node:child_process'
import { setImmediate as yieldFrame } from 'node:timers/promises'
import { check, sample, area, draw } from '../src/player.mjs'
import { templates, bind, validate, edit } from '../src/templates.mjs'
export { sample, draw, createWardrobe } from '../src/player.mjs'
const { createCanvas, loadImage } = createRequire(import.meta.url)('@napi-rs/canvas')
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'))
const write = (f, v) => fs.writeFileSync(f, JSON.stringify(v))
const digest = b => createHash('sha256').update(b).digest('hex')
const source = name => fs.readFileSync(new URL(name, import.meta.url), 'utf8')
const file = d => join(d, 'project.json')
function open(d) {
  const p = read(file(d))
  check(p.schemaVersion === 1, 'schema')
  if (p.bones) validate(p)
  return p
}
function lock(d, base, fn) {
  const path = join(d, '.commit')
  try {
    fs.mkdirSync(path)
  } catch (e) {
    if (e.code === 'EEXIST') check(false, 'busy')
    throw e
  }
  try {
    const current = open(d)
    check(current.revision === base, 'conflict', { expected: base, actual: current.revision })
    return fn(current)
  } finally {
    fs.rmSync(path, { recursive: true, force: true })
  }
}
async function publish(out, make, commit) {
  check(!fs.existsSync(out), 'exists')
  const temp = fs.mkdtempSync(join(dirname(out), '.job-'))
  try {
    await make(temp)
    commit(() => {
      check(!fs.existsSync(out), 'exists')
      fs.renameSync(temp, out)
    })
  } finally {
    fs.rmSync(temp, { recursive: true, force: true })
  }
}
async function create(dir, input, root, cancel) {
  check(Object.hasOwn(templates, input.template), 'template')
  const spec = templates[input.template],
    ids = spec.layers.split(' '),
    parts = []
  const missing = ids.filter(id => !input.parts?.some(a => a.id === id))
  check(!missing.length, 'needs_assets', {
    missing,
    reason: 'required transparent layers including joint overlap',
  })
  const [width, height] = spec.size
  check(input.clips && typeof input.clips === 'object' && !Array.isArray(input.clips), 'clips')
  await publish(
    dir,
    async temp => {
      fs.mkdirSync(join(temp, 'textures'))
      for (const { id, path, pivot, license, slot, sockets } of input.parts) {
        cancel()
        check(
          /^[a-z][a-z0-9_-]*$/i.test(id) &&
            !parts.some(a => a.id === id) &&
            (ids.includes(id) || (spec.equipment && slot === 'weapon')),
          'part',
          { part: id }
        )
        check(
          typeof license === 'string' &&
            license.trim() &&
            pivot?.length === 2 &&
            pivot.every(Number.isFinite),
          'metadata',
          { part: id }
        )
        check(typeof path === 'string' && !isAbsolute(path), 'path')
        check(fs.existsSync(resolve(root, path)), 'needs_assets', {
          missing: [id],
          reason: 'png missing',
        })
        const abs = fs.realpathSync(resolve(root, path))
        check(!relative(fs.realpathSync(root), abs).startsWith('..'), 'path')
        const bytes = fs.readFileSync(abs)
        check(
          bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' &&
            bytes.readUInt32BE(16) <= 4096 &&
            bytes.readUInt32BE(20) <= 4096,
          'png'
        )
        const image = await loadImage(bytes),
          ctx = createCanvas(image.width, image.height).getContext('2d')
        ctx.drawImage(image, 0, 0)
        const pixels = ctx.getImageData(0, 0, image.width, image.height).data
        let clear = false,
          ink = false
        for (let i = 3; i < pixels.length; i += 4) {
          clear ||= !pixels[i]
          ink ||= !!pixels[i]
        }
        check(clear && ink, 'alpha', { part: id })
        if (id === 'iron' || slot)
          check(
            spec.equipment &&
              slot === 'weapon' &&
              (id === 'iron' || !ids.includes(id)) &&
              ['grip', 'tip'].every(
                k => sockets?.[k]?.length === 2 && sockets[k].every(Number.isFinite)
              ),
            'slot'
          )
        const texture = 'textures/' + id + '.png'
        fs.writeFileSync(join(temp, texture), bytes)
        parts.push({
          id,
          pivot,
          slot,
          license,
          sockets: slot ? { tip: sockets.tip, grip: sockets.grip } : undefined,
          texture,
          hash: digest(bytes),
          width: image.width,
          height: image.height,
        })
      }
      const z = a => ids.indexOf(a.slot ? 'iron' : a.id)
      parts.sort((a, b) => z(a) - z(b))
      const draft = {
        schemaVersion: 1,
        revision: 1,
        template: input.template,
        width,
        height,
        fps: 25,
        timebase: 1000,
        parts,
        clips: input.clips,
      }
      const candidate = structuredClone(draft)
      bind(candidate)
      validate(candidate)
      write(file(temp), draft)
    },
    fn => {
      cancel()
      fn()
    }
  )
}
async function textures(dir, p) {
  const images = {}
  for (const part of p.parts) {
    const bytes = fs.readFileSync(join(dir, part.texture))
    check(digest(bytes) === part.hash, 'texture', { part: part.id })
    const im = await loadImage(bytes)
    if (part.mesh) {
      const ctx = createCanvas(im.width, im.height).getContext('2d')
      ctx.drawImage(im, 0, 0)
      im.pixels = ctx.getImageData(0, 0, im.width, im.height).data
    }
    images[part.id] = im
  }
  return images
}
export function review(p) {
  const issues = [],
    metrics = { frames: 0, flipped: 0, gripPx: 0, footPx: 0, eventFrames: 0 }
  for (const [clip, anim] of Object.entries(p.clips)) {
    const events = anim.events || []
    const times = new Set(events.map(e => e.tick))
    for (let tick = 0; tick < anim.duration; tick += 40) times.add(tick)
    for (const tick of times) {
      const { layers, errors, points } = sample(p, clip, tick)
      metrics.frames++
      const issue = (code, detail) => issues.push({ clip, tick, code, ...detail })
      errors.forEach(e => issue('reach', e))
      for (const layer of layers)
        if (layer.xy) {
          const mesh = p.parts.find(a => a.id === layer.id).mesh
          const bad = mesh.faces.filter(
            ([a, b, c]) => area(layer.xy[a], layer.xy[b], layer.xy[c]) <= 1e-6
          ).length
          if (bad) {
            metrics.flipped += bad
            issue('area', { part: layer.id, expected: 0, actual: bad })
          }
        }
      function distance(part, target, key) {
        const [x, y] = points[part],
          d = Math.hypot(x - target[0], y - target[1])
        metrics[key] = Math.max(metrics[key], d)
        if (d > 1) issue('contact', { part, expected: target, actual: [x, y] })
      }
      if (points.tip && points.tip.some((v, i) => v < 0 || v > (i ? p.height : p.width)))
        issue('bounds', { part: 'tip', expected: [p.width, p.height], actual: points.tip })
      if (points.grip) distance('grip', points.hand, 'gripPx')
      for (const [part, start, end, x, y] of anim.locks || [])
        if (tick >= start && tick < end) distance(part, [x, y], 'footPx')
      for (const e of events)
        if (e.tick === tick) {
          const frames = Math.abs(Math.round(tick / 40) * 40 - (e.expected ?? tick)) / 40
          metrics.eventFrames = Math.max(metrics.eventFrames, frames)
          if (frames > 1) issue('event', { part: e.name, expected: e.expected, actual: tick })
        }
    }
  }
  return { metrics, issues }
}
function encode(dir) {
  const r = spawnSync(
    'ffmpeg',
    [
      '-nostdin',
      '-v',
      'error',
      '-framerate',
      '25',
      '-i',
      '%04d.png',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      'preview.mp4',
    ],
    { cwd: dir, timeout: 60000, maxBuffer: 65536, encoding: 'utf8' }
  )
  check(!r.error, r.error?.code === 'ETIMEDOUT' ? 'timeout' : 'dependency', {
    actual: r.error?.message,
  })
  check(r.status === 0, 'encode', { status: r.status, stderr: r.stderr.slice(-1024) })
  const output = join(dir, 'preview.mp4')
  check(
    fs.existsSync(output) && fs.readFileSync(output).subarray(4, 8).toString() === 'ftyp',
    'empty_video'
  )
}
async function produce(dest, p, images, o, cancel) {
  const { width: w, height: h } = p
  const clips = Object.fromEntries(
    Object.entries(p.clips).map(([k, a]) => [
      k,
      {
        duration: a.duration,
        tracks: a.tracks,
        events: (a.events || []).map(({ name, tick }) => ({ name, tick })),
      },
    ])
  )
  const runtime = {
    ...p,
    clips,
    parts: p.parts.map(a => {
      const part = { ...a }
      delete part.license
      return part
    }),
    requires: ['ik', 'mesh', 'ffd'],
    direction: 'right',
  }
  if (o.format === 'runtime') {
    fs.mkdirSync(join(dest, 'textures'))
    for (const a of p.parts) {
      const ctx = createCanvas(a.width, a.height).getContext('2d')
      ctx.drawImage(images[a.id], 0, 0)
      const b = ctx.canvas.toBuffer('image/png')
      fs.writeFileSync(join(dest, a.texture), b)
      runtime.parts.find(t => t.id === a.id).hash = digest(b)
    }
    write(join(dest, 'runtime.json'), runtime)
    fs.writeFileSync(join(dest, 'player.mjs'), source('../src/player.mjs'))
    return
  }
  if (o.format === 'web') {
    const urls = {}
    for (const a of p.parts)
      urls[a.id] =
        'data:image/png;base64,' + fs.readFileSync(join(o.project, a.texture)).toString('base64')
    runtime.clips = p.clips
    const js = ['../src/player.mjs', '../src/templates.mjs', '../studio/studio.mjs']
      .map(f => source(f).replace(/^import .*$/gm, ''))
      .join('\n')
    const json = JSON.stringify({ p: runtime, urls }).replaceAll('<', '\\u003c')
    fs.writeFileSync(
      join(dest, 'index.html'),
      source('../studio/studio.html').replace('</html>', '') +
        '<script type="module">const bundle=' +
        json +
        ';\n' +
        js +
        '</script></html>'
    )
    return
  }
  check(['atlas', 'mp4', 'frames'].includes(o.format), 'format')
  const selected = o.clip ? [o.clip] : Object.keys(p.clips),
    frames = []
  for (const clip of selected) {
    check(Object.hasOwn(p.clips, clip), 'clip')
    for (let tick = 0; tick < p.clips[clip].duration; tick += 40) frames.push({ clip, tick })
  }
  const cols = Math.min(frames.length, Math.ceil(Math.sqrt(frames.length)))
  const ctx = createCanvas(w, h).getContext('2d')
  let atlas
  if (o.format === 'atlas') {
    check(cols * w * Math.ceil(frames.length / cols) * h <= 80000000, 'atlas_size')
    atlas = createCanvas(cols * w, Math.ceil(frames.length / cols) * h).getContext('2d')
  }
  for (const [i, f] of frames.entries()) {
    cancel()
    const pose = sample(p, f.clip, f.tick, o.mode || 'D')
    draw(ctx, p, images, pose)
    const x = (i % cols) * w,
      y = Math.floor(i / cols) * h
    f.rect = atlas ? [x, y, w, h] : [0, 0, w, h]
    f.points = pose.points
    if (atlas) atlas.drawImage(ctx.canvas, x, y)
    else {
      if (o.format === 'mp4') {
        ctx.save()
        ctx.globalCompositeOperation = 'destination-over'
        ctx.fillStyle = '#162338'
        ctx.fillRect(0, 0, w, h)
        ctx.restore()
      }
      fs.writeFileSync(
        join(dest, String(i).padStart(4, '0') + '.png'),
        ctx.canvas.toBuffer('image/png')
      )
    }
    o.onFrame?.(i)
    await yieldFrame()
  }
  cancel()
  if (atlas) fs.writeFileSync(join(dest, 'atlas.png'), atlas.canvas.toBuffer('image/png'))
  if (o.format === 'mp4') {
    encode(dest)
    await yieldFrame()
    for (const f of fs.readdirSync(dest)) if (f.endsWith('.png')) fs.unlinkSync(join(dest, f))
  }
  write(join(dest, 'frames.json'), {
    revision: p.revision,
    frames,
    fps: p.fps,
    timebase: p.timebase,
    direction: runtime.direction,
    mode: o.mode || 'D',
  })
}
export async function command(action, o = {}) {
  let revision, operation
  const cancel = () => check(!o.signal?.aborted, 'cancelled')
  const success = (data, artifacts = []) => ({
    ok: true,
    code: 'ok',
    revision,
    data,
    artifacts,
    issues: [],
  })
  try {
    cancel()
    if (action === 'schema')
      return success({
        schemaVersion: 1,
        templates: structuredClone(templates),
        actions: ['new', 'inspect', 'bind', 'apply', 'undo', 'render', 'validate', 'export'],
        ops: ['key', 'parent', 'weights', 'equip'],
        formats: ['frames', 'web', 'runtime', 'atlas', 'mp4'],
      })
    const d = resolve(o.project)
    if (action === 'new') {
      await create(d, o.input, o.root || dirname(d), cancel)
      revision = 1
      return success(undefined, [file(d)])
    }
    let p = open(d)
    revision = p.revision
    if (o.revision !== undefined) check(o.revision === revision, 'conflict', { actual: revision })
    if (action === 'inspect') return success(p)
    if (['bind', 'apply', 'undo'].includes(action)) {
      check(o.base === revision, 'conflict', { actual: revision })
      if (action === 'bind') {
        check(!p.bones, 'bound')
        bind(p)
        validate(p)
      }
      if (action === 'apply') {
        check(p.bones && Array.isArray(o.ops) && o.ops.length, 'batch')
        for (const [i, op] of o.ops.entries()) {
          operation = i
          edit(p, op)
        }
        operation = undefined
      }
      if (action === 'undo') {
        check(revision > 1, 'history')
        p = read(join(d, revision - 1 + '.json'))
        if (p.bones) validate(p)
      }
      p.revision = revision + 1
      lock(d, revision, current => {
        cancel()
        const tmp = join(d, '.commit', randomUUID())
        write(tmp, p)
        write(join(d, revision + '.json'), current)
        fs.renameSync(tmp, file(d))
      })
      revision = p.revision
      return success({ changes: o.ops?.length ?? 1 })
    }
    check(p.bones, 'unbound')
    check(['render', 'validate', 'export'].includes(action), 'action')
    const images = await textures(d, p),
      qa = review(p)
    if (qa.issues.length && action !== 'render')
      return { ok: false, code: 'quality', revision, ...qa, artifacts: [] }
    cancel()
    if (action === 'validate') return success(qa.metrics)
    if (action === 'render') check(!o.format || ['frames', 'web'].includes(o.format), 'format')
    if (action === 'export') check(o.format, 'format')
    check(o.revision === revision, 'revision')
    check(['A', 'B', 'C', 'D'].includes(o.mode ?? 'D'), 'mode')
    const out = resolve(o.out)
    await publish(
      out,
      temp => produce(temp, p, images, { ...o, format: o.format ?? 'frames' }, cancel),
      fn =>
        lock(d, revision, () => {
          cancel()
          fn()
        })
    )
    return { ...success(qa.metrics, [out]), issues: qa.issues }
  } catch (e) {
    return {
      ok: false,
      code: e.code || 'invalid',
      revision: e.code === 'conflict' ? e.detail.actual : revision,
      artifacts: [],
      issues: [{ operation, message: e.message, ...e.detail }],
    }
  }
}
