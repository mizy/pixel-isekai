/* global bundle, document, Image, Option, requestAnimationFrame, performance, setTimeout, Blob, URL, structuredClone */
import { sample, draw, curve } from '../src/player.mjs'
import { edit } from '../src/templates.mjs'
const $ = id => document.getElementById(id)
const canvas = document.querySelector('canvas'),
  ctx = canvas.getContext('2d', { willReadFrequently: true }),
  images = {},
  ops = []
let p = structuredClone(bundle.p),
  playing = false,
  last = 0,
  elapsed = 0
canvas.width = p.width
canvas.height = p.height
for (const a of p.parts) {
  const im = new Image()
  im.src = bundle.urls[a.id]
  await im.decode()
  images[a.id] = im
  if (a.mesh) {
    const off = document.createElement('canvas')
    off.width = im.width
    off.height = im.height
    const c = off.getContext('2d')
    c.drawImage(im, 0, 0)
    im.pixels = c.getImageData(0, 0, im.width, im.height).data
  }
  if (a.slot) $('equip').add(new Option(a.id))
}
$('slot').hidden = !p.equipment
$('title').textContent =
  p.template + '   /   r' + p.revision + '   ·   ' + p.width + ' × ' + p.height
for (const name of Object.keys(p.clips)) $('clip').add(new Option(name))
function refresh() {
  const clip = $('clip').value,
    t = Number($('time').value),
    anim = p.clips[clip]
  const pose = sample(p, clip, t, $('mode').value)
  draw(ctx, p, images, pose)
  $('clock').textContent = t + ' / ' + anim.duration + ' ms'
  $('status').textContent = pose.errors.length
    ? 'IK 超出范围'
    : Object.entries(pose.points)
        .map(([id, q]) => id + '  ' + q.map(Math.round).join(', '))
        .join('\n') || '第 ' + (1 + t / 40) + ' 帧'
  $('value').value = +curve(anim.tracks[$('track').value], t).toFixed(3)
  $('equip').value = p.equipment
  $('changes').textContent = ops.length + ' 项草稿 · 基于 r' + p.revision
  $('save').disabled = !ops.length
}
function pause() {
  playing = false
  $('play').textContent = '播放'
}
function select() {
  pause()
  const a = p.clips[$('clip').value]
  $('track').replaceChildren(...Object.keys(a.tracks).map(k => new Option(k)))
  $('time').max = a.duration - 40
  $('time').value = 0
  refresh()
}
function step(n) {
  const duration = Number($('time').max) + 40
  $('time').value = (Number($('time').value) + n * 40 + duration) % duration
  refresh()
}
function loop(now) {
  if (!playing) return
  elapsed += (now - last) * Number($('speed').value)
  last = now
  if (elapsed >= 40) {
    step(Math.floor(elapsed / 40))
    elapsed %= 40
  }
  requestAnimationFrame(loop)
}
$('play').onclick = () => {
  if (playing) return pause()
  playing = true
  last = performance.now()
  elapsed = 0
  $('play').textContent = '暂停'
  requestAnimationFrame(loop)
}
$('prev').onclick = () => {
  pause()
  step(-1)
}
$('next').onclick = () => {
  pause()
  step(1)
}
$('clip').onchange = select
$('native').onchange = () => canvas.classList.toggle('native', $('native').checked)
$('mode').onchange = $('track').onchange = refresh
$('time').oninput = () => {
  pause()
  refresh()
}
$('value').onfocus = pause
function update(op) {
  pause()
  const draft = structuredClone(p)
  edit(draft, op)
  ops.push(op)
  p = draft
  refresh()
}
$('key').onclick = () => {
  if ($('value').value !== '')
    update({
      op: 'key',
      clip: $('clip').value,
      track: $('track').value,
      tick: Number($('time').value),
      value: Number($('value').value),
    })
}
$('equip').onchange = () => update({ op: 'equip', part: $('equip').value })
$('undo').onclick = () => {
  pause()
  ops.pop()
  p = structuredClone(bundle.p)
  for (const op of ops) edit(p, op)
  refresh()
}
$('save').onclick = () => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(ops)], { type: 'application/json' }))
  a.download = 'ops-r' + p.revision + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
select()
