/* global structuredClone */
import { check } from './player.mjs'
// bone = [parent, rest X, rest Y, optional chain segment length]
// mesh profiles create editable [U,V,deltaX,deltaY,weights] grids.
export const templates = {
  traveler: {
    size: [128, 128],
    bones: {
      hip: [null, 64, 86],
      torso: ['hip', 64, 86],
      head: ['torso', 64, 70],
      scarf: ['torso', 59, 74],
      coat: ['hip', 63, 87],
      upper: ['torso', 62, 76],
      glove: ['upper', 62, 85],
      thigh: ['hip', 65, 90],
      boot: ['thigh', 64, 101],
      arm: ['torso', 66, 76],
      hand: ['arm', 66, 85],
      leg: ['hip', 65, 90],
      shoe: ['leg', 64, 101],
    },
    layers: 'arm hand leg shoe thigh boot coat torso scarf head upper glove',
    profiles: {},
  },
  knight: {
    size: [320, 320],
    bones: {
      hip: [null, 137, 184],
      chest: ['hip', 137, 181],
      head: ['chest', 139, 128],
      tail: ['hip', 136, 205],
      shoulder: ['chest', 144, 141, 39],
      elbow: ['shoulder', 144, 180, 39],
      hand: [null, 191, 172],
      back: ['chest', 130, 141, 38],
      fore: ['back', 130, 179, 38],
      fist: [null, 107, 183],
      thigh: ['hip', 145, 184, 39],
      shin: ['thigh', 145, 223, 39],
      foot: [null, 166, 250],
      far: ['hip', 129, 184, 39],
      calf: ['far', 129, 223, 39],
      heel: [null, 106, 250],
    },
    chains: [
      ['shoulder', 'elbow', 'hand', 1],
      ['back', 'fore', 'fist', 1],
      ['thigh', 'shin', 'foot', -1],
      ['far', 'calf', 'heel', -1],
    ],
    layers: 'back fore fist far calf heel thigh shin foot chest coat head shoulder elbow iron hand',
    profiles: { coat: ['hip', 'tail', 'flare'] },
    equipment: 'iron',
  },
  mira: {
    size: [1024, 1024],
    bones: {
      body: [null, 512, 900],
      head: ['body', 512, 600],
      hair: ['head', 512, 220],
      strand: ['hair', 512, 740],
      face: ['head', 512, 460],
      lid: ['face', 512, 460],
      lip: ['face', 512, 611],
    },
    layers: 'hair body head face eyes closed mouth fringe jewel',
    attach: { closed: 'face', eyes: 'face', mouth: 'face', fringe: 'head', jewel: 'head' },
    profiles: {
      hair: ['hair', 'strand', 'flare'],
      eyes: ['face', 'lid', 'blink'],
      mouth: ['face', 'lip', 'smile'],
    },
  },
  drop: {
    size: [256, 256],
    bones: { body: [null, 128, 213], crown: ['body', 128, 80], face: ['body', 128, 145] },
    layers: 'body face',
    profiles: { body: ['body', 'crown', 'squash'] },
  },
}
export function bind(p) {
  const spec = templates[p.template]
  p.bones = structuredClone(spec.bones)
  p.chains = spec.chains || []
  p.equipment = spec.equipment
  for (const part of p.parts) {
    const { id, width, height } = part,
      profile = spec.profiles[id]
    part.bone = part.slot ? 'hand' : profile?.[0] || spec.attach?.[id] || id
    if (!profile) continue
    const [base, driver, type] = profile,
      vertices = [],
      faces = [],
      N = 12
    for (let j = 0; j <= N; j++)
      for (let i = 0; i <= N; i++) {
        const u = i / N,
          v = j / N,
          x = 2 * u - 1,
          y = 2 * v - 1
        let weight = v,
          dx = 0,
          dy = 0
        switch (type) {
          case 'flare':
            dx = x * width * 0.14 * v * v
            dy = -height * 0.13 * v * v * x * x
            break
          case 'blink':
            weight = 1 - v
            dy = -y * height * 0.48
            break
          case 'smile':
            weight = Math.abs(x)
            dy = -height * 0.4 * x * x
            dx = width * 0.13 * x
            break
          case 'squash':
            weight = 1 - v
            dx = x * width * 0.145 * (0.6 + 0.4 * Math.sin(v * Math.PI))
            break
        }
        const a = vertices.length
        vertices.push([u * width, v * height, dx, dy, { [base]: 1 - weight, [driver]: weight }])
        if (i && j) faces.push([a - N - 2, a - N - 1, a], [a - N - 2, a, a - 1])
      }
    part.mesh = { vertices, faces }
  }
}
export function validate(p) {
  check(p.schemaVersion === 1, 'schema')
  const seen = new Set(),
    path = new Set()
  function visit(id) {
    check(Object.hasOwn(p.bones, id), 'bone', { part: id })
    if (seen.has(id)) return
    check(!path.has(id), 'cycle', { part: id })
    path.add(id)
    const parent = p.bones[id][0]
    if (parent !== null) visit(parent)
    path.delete(id)
    seen.add(id)
  }
  Object.keys(p.bones).forEach(visit)
  p.order = [...seen]
  for (const { id, bone, mesh } of p.parts) {
    visit(bone)
    mesh?.vertices.forEach(([, , , , weights], vertex) => {
      let sum = 0
      for (const [key, w] of Object.entries(weights)) {
        check(seen.has(key) && Number.isFinite(w) && w >= 0, 'weight', {
          part: id,
          vertex,
          actual: w,
        })
        sum += w
      }
      check(Math.abs(sum - 1) < 1e-6, 'weight', { part: id, vertex, actual: sum, expected: 1 })
    })
  }
  const driven = p.chains.flatMap(c => c.slice(0, 2))
  check(Object.keys(p.clips).length, 'clips')
  for (const [clip, { duration, tracks, events = [] }] of Object.entries(p.clips)) {
    check(
      /^[a-z][a-z0-9_-]*$/i.test(clip) &&
        Number.isInteger(duration) &&
        duration > 0 &&
        duration <= 60000 &&
        duration % 40 === 0,
      'duration',
      { clip }
    )
    for (const [track, keys] of Object.entries(tracks)) {
      const [id, attr, ...rest] = track.split('.')
      check(
        !rest.length &&
          keys.length &&
          (attr === 'ffd'
            ? p.parts.some(a => a.mesh && a.id === id)
            : seen.has(id) && !driven.includes(id) && ['x', 'y', 'r'].includes(attr)),
        'track',
        { clip, track }
      )
      let last = -1
      for (const [tick, value] of keys) {
        check(
          Number.isInteger(tick) && tick > last && tick <= duration && Number.isFinite(value),
          'tick',
          { clip, track, tick }
        )
        last = tick
      }
    }
    for (const [id, start, end, x, y] of p.clips[clip].locks || [])
      check(
        p.chains.some(c => c[2] === id) &&
          [start, end].every(Number.isInteger) &&
          start >= 0 &&
          end > start &&
          [x, y].every(Number.isFinite),
        'lock',
        { clip, part: id }
      )
    for (const e of events)
      check(
        typeof e.name === 'string' &&
          Number.isInteger(e.expected ?? e.tick) &&
          Number.isInteger(e.tick) &&
          e.tick >= 0 &&
          e.tick < duration,
        'tick',
        { clip, tick: e.tick }
      )
  }
}
export function edit(p, op) {
  const { part, bone, track, clip, tick, value } = op
  const layer = p.parts.find(a => a.id === part)
  switch (op.op) {
    case 'key': {
      check(Object.hasOwn(p.clips, clip) && /^[a-z]+\.[a-z]+$/i.test(track), 'track')
      const keys = (p.clips[clip].tracks[track] ??= [])
      const existing = keys.find(k => k[0] === tick)
      if (existing) existing[1] = value
      else keys.push([tick, value])
      keys.sort((a, b) => a[0] - b[0])
      break
    }
    case 'weights':
      check(
        Number.isInteger(op.vertex) &&
          layer?.mesh?.vertices[op.vertex] &&
          value &&
          typeof value === 'object' &&
          !Array.isArray(value),
        'weight'
      )
      layer.mesh.vertices[op.vertex][4] = value
      break
    case 'equip':
      check(layer?.slot === 'weapon', 'slot')
      p.equipment = part
      break
    case 'parent':
      check(Object.hasOwn(p.bones, bone), 'bone')
      p.bones[bone][0] = op.parent
      break
    default:
      check(false, 'operation')
  }
  validate(p)
}
