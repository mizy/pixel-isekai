/* global AbortController, console, process, performance */
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, existsSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { command, sample, review } from '../sdk/index.mjs'
import { recipe } from '../examples/art.mjs'
const dir = mkdtempSync(tmpdir() + '/mz-')
try {
  const project = dir + '/edit',
    out = dir + '/movie & "clip"'
  const run = (action, args = {}) => command(action, { project, ...args })
  const reject = async (p, code) => assert.equal((await p).code, code)
  const start = performance.now()
  const input = recipe('knight', dir)
  await reject(run('new', { input: { ...input, parts: input.parts.slice(1) } }), 'needs_assets')
  assert(!existsSync(project))
  assert((await run('new', { input })).ok)
  assert((await run('bind', { base: 1 })).ok)
  const firstMs = performance.now() - start
  const snap = () => readFileSync(project + '/project.json', 'utf8')
  const before = snap()
  const key = { op: 'key', clip: 'heavy', track: 'hip.x', tick: 80, value: 4 }
  for (const [bad, code] of [
    [{ op: 'parent', bone: 'hip', parent: 'hip' }, 'cycle'],
    [{ op: 'weights', part: 'coat', vertex: 0, value: { hip: -1, tail: 2 } }, 'weight'],
    [{ op: 'weights', part: 'coat', vertex: 0, value: { hip: 0.5 } }, 'weight'],
    [{ ...key, tick: 9000 }, 'tick'],
    [{ ...key, track: 'unknown.y' }, 'track'],
  ]) {
    await reject(run('apply', { base: 2, ops: [key, bad] }), code)
    assert.equal(snap(), before)
  }
  await reject(run('apply', { base: 1, ops: [key] }), 'conflict')
  const ctrl = new AbortController()
  await reject(
    run('export', {
      out,
      revision: 2,
      format: 'atlas',
      clip: 'heavy',
      signal: ctrl.signal,
      onFrame: () => ctrl.abort(),
    }),
    'cancelled'
  )
  assert(!existsSync(out))
  assert.equal(snap(), before)
  const open = async () => (await run('inspect')).data
  const old = await open()
  const badTiming = await open()
  badTiming.clips.heavy.events[0].expected = 200
  assert(review(badTiming).issues.some(i => i.code === 'event'))
  const broken = await open()
  broken.clips.heavy.tracks['coat.ffd'].find(k => k[0] === 480)[1] = -10
  assert(review(broken).metrics.flipped > 0)
  const pose = p => sample(p, 'heavy', 480)
  assert.deepEqual(pose(old), pose(await open()))
  assert((await run('apply', { base: 2, ops: [{ op: 'equip', part: 'sabre' }] })).ok)
  assert.notDeepEqual(pose(old).points.tip, pose(await open()).points.tip)
  assert.deepEqual(pose(old).points.grip, pose(await open()).points.grip)
  assert((await run('undo', { base: 3 })).ok)
  assert.deepEqual(pose(old), pose(await open()))
  const exportArgs = { out, revision: 4, format: 'runtime' }
  assert((await run('export', exportArgs)).ok)
  const manifest = readFileSync(out + '/runtime.json')
  await reject(run('export', exportArgs), 'exists')
  assert.deepEqual(readFileSync(out + '/runtime.json'), manifest)
  let pending
  const stale = dir + '/stale'
  await reject(
    run('export', {
      out: stale,
      revision: 4,
      format: 'atlas',
      clip: 'idle',
      onFrame: i => {
        if (!i) pending = run('apply', { base: 4, ops: [{ ...key, track: 'hand.x', value: 900 }] })
      },
    }),
    'conflict'
  )
  assert.equal((await pending).revision, 5)
  assert(!existsSync(stale))
  await reject(run('export', { out: stale, revision: 5, format: 'runtime' }), 'quality')
  assert(!existsSync(stale))
  assert((await run('undo', { base: 5 })).ok)
  const env = process.env.PATH
  try {
    process.env.PATH = dir
    await reject(
      run('export', { out: stale, revision: 6, format: 'mp4', clip: 'rise' }),
      'dependency'
    )
    assert(!existsSync(stale))
    for (const [status, code] of [
      [7, 'encode'],
      [0, 'empty_video'],
    ]) {
      writeFileSync(dir + '/ffmpeg', '#!/bin/sh\necho encoder-test >&2\nexit ' + status + '\n', {
        mode: 0o700,
      })
      const r = await run('export', { out: stale, revision: 6, format: 'mp4', clip: 'rise' })
      assert.equal(r.code, code)
      if (status) assert.match(r.issues[0].stderr, /encoder-test/)
      assert(!existsSync(stale))
    }
  } finally {
    process.env.PATH = env
  }
  assert(
    (await run('export', { out: dir + '/-clip & $test', revision: 6, format: 'mp4', clip: 'rise' }))
      .ok
  )
  assert.deepEqual(readFileSync(out + '/runtime.json'), manifest)
  const other = dir + '/scout'
  const reuseStart = performance.now()
  const second = recipe('knight', other, true)
  const target = other + '/edit'
  assert((await command('new', { project: target, input: second })).ok)
  assert((await command('bind', { project: target, base: 1 })).ok)
  const reuseMs = performance.now() - reuseStart
  console.log({ firstMs, reuseMs })
  const twin = (await command('inspect', { project: target })).data
  assert.notEqual(
    twin.parts.find(a => a.id === 'head').hash,
    old.parts.find(a => a.id === 'head').hash
  )
  assert.deepEqual(pose(twin), pose(old))
  assert.deepEqual(
    readdirSync(dir).filter(s => s.startsWith('.job')),
    []
  )
  console.log('negative cases, reopen, swap, undo and publication passed')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
