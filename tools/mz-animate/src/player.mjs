// Shared by the editor, offline renderer and the delivered player. Rest space = canvas pixels.
export function check(ok, code, detail = {}) {
  if (!ok) throw Object.assign(new Error(code), { code, detail })
}
const rad = Math.PI / 180
function map([x, y, a], u, v) {
  const c = Math.cos(a * rad),
    s = Math.sin(a * rad)
  return [x + c * u - s * v, y + s * u + c * v]
}
export function curve(keys, t) {
  if (!keys) return 0
  const n = keys.findIndex(([tick]) => tick >= t)
  if (n < 0) return keys.at(-1)[1]
  if (!n) return keys[0][1]
  const [a, x] = keys[n - 1],
    [b, y] = keys[n]
  const f = (t - a) / (b - a)
  return x + (y - x) * f * f * (3 - 2 * f)
}
export function sample(p, clip, t, mode = 'D') {
  const anim = p.clips[clip]
  check(anim && Number.isFinite(t) && t >= 0 && t < anim.duration, 'tick', { clip, tick: t })
  const val = k => curve(anim.tracks[k], t)
  const bones = Object.create(null),
    points = {},
    errors = []
  for (const id of p.order) {
    const [parent, x, y] = p.bones[id],
      base = p.bones[parent] || [null, 0, 0],
      m = bones[parent] || [0, 0, 0]
    bones[id] = [
      ...map(m, x - base[1] + val(id + '.x'), y - base[2] + val(id + '.y')),
      m[2] + val(id + '.r'),
    ]
  }
  for (const [upper, lower, end, sign] of p.chains) {
    const [x, y] = bones[upper],
      [tx, ty, angle] = bones[end]
    const length = id => p.bones[id][3]
    const a = length(upper),
      b = length(lower),
      d = Math.hypot(tx - x, ty - y)
    if (d > a + b + 1e-6 || d < Math.abs(a - b) - 1e-6)
      errors.push({ part: end, expected: [Math.abs(a - b), a + b], actual: d })
    const reach = Math.min(a + b, Math.max(1e-6, Math.abs(a - b), d))
    const direction = Math.atan2(ty - y, tx - x)
    const bend = Math.acos(
      Math.min(1, Math.max(-1, (reach * reach + a * a - b * b) / (2 * a * reach)))
    )
    bones[upper][2] = (direction + sign * bend) / rad - 90
    const joint = map(bones[upper], 0, a)
    const tip = [x + reach * Math.cos(direction), y + reach * Math.sin(direction)]
    bones[lower] = [...joint, Math.atan2(tip[1] - joint[1], tip[0] - joint[0]) / rad - 90]
    bones[end] = [...map(bones[lower], 0, b), angle]
    points[end] = bones[end].slice(0, 2)
  }
  const layers = []
  for (const part of p.parts) {
    const {
      id,
      bone,
      pivot: [px, py],
      mesh,
      slot,
    } = part
    const blink = mode === 'D' && p.template === 'mira' && val('eyes.ffd') >= 0.98
    if ((id === 'closed' && !blink) || (id === 'eyes' && blink)) continue
    if (slot && p.equipment !== id) continue
    const m = bones[bone]
    for (const [k, [u, v]] of Object.entries(part.sockets || {})) points[k] = map(m, u - px, v - py)
    const layer = { id, m, px, py }
    if (mesh && mode !== 'A') {
      const shape = mode !== 'B' ? val(id + '.ffd') : 0
      layer.xy = mesh.vertices.map(([u, v, du, dv, weights]) => {
        let x = 0,
          y = 0
        for (const [bid, w] of Object.entries(weights)) {
          const [, ox, oy] = p.bones[bid]
          const q = map(
            bones[bid],
            u - px + du * shape + p.bones[bone][1] - ox,
            v - py + dv * shape + p.bones[bone][2] - oy
          )
          x += q[0] * w
          y += q[1] * w
        }
        return [x, y]
      })
    }
    layers.push(layer)
  }
  return { bones, points, layers, errors }
}
export function area([a, b], [c, d], [e, f]) {
  return (c - a) * (f - b) - (d - b) * (e - a)
}
// Inverse barycentric mapping at pixel centers. A single buffer per layer avoids alpha seams.
function warp(ctx, img, mesh, xy) {
  const left = Math.max(0, Math.floor(Math.min(...xy.map(q => q[0])))),
    top = Math.max(0, Math.floor(Math.min(...xy.map(q => q[1]))))
  const w = Math.min(ctx.canvas.width, Math.ceil(Math.max(...xy.map(q => q[0])))) - left
  const h = Math.min(ctx.canvas.height, Math.ceil(Math.max(...xy.map(q => q[1])))) - top
  if (w <= 0 || h <= 0) return
  const data = ctx.getImageData(left, top, w, h),
    dst = data.data,
    src = img.pixels,
    seen = new Uint8Array(w * h)
  for (const [i, j, k] of mesh.faces) {
    const a = xy[i],
      b = xy[j],
      c = xy[k],
      det = area(a, b, c)
    const [u, v] = mesh.vertices[i],
      [s, t] = mesh.vertices[j],
      [m, n] = mesh.vertices[k]
    const x0 = Math.max(left, Math.floor(Math.min(a[0], b[0], c[0]))),
      x1 = Math.min(left + w, Math.ceil(Math.max(a[0], b[0], c[0])))
    const y0 = Math.max(top, Math.floor(Math.min(a[1], b[1], c[1]))),
      y1 = Math.min(top + h, Math.ceil(Math.max(a[1], b[1], c[1])))
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const r = x + 0.5 - a[0],
          q = y + 0.5 - a[1]
        const l = (r * (c[1] - a[1]) - q * (c[0] - a[0])) / det,
          g = (q * (b[0] - a[0]) - r * (b[1] - a[1])) / det
        const index = (y - top) * w + x - left
        if (l < 0 || g < 0 || l + g > 1 || seen[index]) continue
        seen[index] = 1
        const U = Math.min(img.width - 1, Math.floor(u + l * (s - u) + g * (m - u))),
          V = Math.min(img.height - 1, Math.floor(v + l * (t - v) + g * (n - v)))
        const from = 4 * (U + V * img.width),
          to = index * 4,
          alpha = src[from + 3] / 255
        if (!alpha) continue
        const old = ((1 - alpha) * dst[to + 3]) / 255,
          total = alpha + old
        for (let z = 0; z < 3; z++)
          dst[to + z] = (alpha * src[from + z] + old * dst[to + z]) / total
        dst[to + 3] = total * 255
      }
  }
  ctx.putImageData(data, left, top)
}
export function draw(ctx, p, images, pose) {
  ctx.clearRect(0, 0, p.width, p.height)
  for (const {
    id,
    m: [x, y, r],
    px,
    py,
    xy,
  } of pose.layers) {
    if (xy) warp(ctx, images[id], p.parts.find(a => a.id === id).mesh, xy)
    else {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(r * rad)
      ctx.drawImage(images[id], -px, -py)
      ctx.restore()
    }
  }
}

// Decode textures once. Only image references vary; pose, pivots and time stay with the caller.
export function createWardrobe(rig, sets, slots, base = 'base') {
  const parts = new Map(rig.parts.map(part => [part.id, part]))
  const assigned = new Set()
  const groups = new Map()
  const images = new Map(Object.entries(sets))
  check(images.has(base), 'outfit', { outfit: base })
  function texture(name, id) {
    const part = parts.get(id)
    const pack = images.get(name)
    const img = pack && Object.hasOwn(pack, id) && pack[id]
    check(img, 'needs_assets', { outfit: name, part: id })
    check((img.naturalWidth ?? img.width) === part.width &&
          (img.naturalHeight ?? img.height) === part.height, 'texture_size', { outfit: name, part: id })
    return img
  }
  const defaults = Object.fromEntries([...parts.keys()].map(id => [id, texture(base, id)]))
  for (const [slot, ids] of Object.entries(slots)) {
    check(Array.isArray(ids) && ids.length, 'slot', { slot })
    for (const id of ids) {
      check(parts.has(id) && !assigned.has(id), 'slot', { slot, part: id })
      assigned.add(id)
    }
    const variants = new Map()
    for (const name of images.keys()) {
      if (!ids.some(id => Object.hasOwn(images.get(name), id))) continue
      variants.set(name, Object.fromEntries(ids.map(id => [id, texture(name, id)])))
    }
    groups.set(slot, variants)
  }
  return (selection = {}) => {
    const result = { ...defaults }
    for (const [slot, name] of Object.entries(selection)) {
      check(groups.has(slot), 'slot', { slot })
      const variant = groups.get(slot).get(name)
      check(variant, 'outfit', { slot, outfit: name })
      Object.assign(result, variant)
    }
    return result
  }
}
