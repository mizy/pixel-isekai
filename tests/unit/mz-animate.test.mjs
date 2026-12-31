import { fileURLToPath } from 'node:url'
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { command } from '../../tools/mz-animate/sdk/index.mjs'
import { recipe } from '../../tools/mz-animate/examples/art.mjs'

test('MZ Animate CLI and SDK share an editable project and publish a standalone studio', async () => {
  const root = mkdtempSync(join(tmpdir(), 'mza test-'))
  try {
    const project = join(root, 'edit')
    const out = join(root, 'studio')
    const input = recipe('knight', root)
    assert.equal((await command('new', { project, input })).ok, true)
    const cli = new URL('../../tools/mz-animate/cli/mza.mjs', import.meta.url)
    const bound = JSON.parse(execFileSync(process.execPath, [
      fileURLToPath(cli), 'bind', project, '--base', '1'
    ], { cwd: root, encoding: 'utf8' }))
    assert.equal(bound.revision, 2)
    const render = revision => command('render', { project, out, revision, format: 'web' })
    assert.equal((await render(1)).ok, false)
    assert.equal(existsSync(out), false)
    assert.equal((await render(2)).ok, true)
    const html = readFileSync(join(out, 'index.html'), 'utf8')
    assert.match(html, /data:image\/png;base64,/)
    assert.doesNotMatch(html, /^import .* from /m)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('wardrobe isolates slots, checks complete groups and preserves previous selections', async () => {
  const {createWardrobe}=await import('../../tools/mz-animate/sdk/index.mjs')
  const img=()=>({width:12,height:16})
  const base={head:img(),body:img(),sleeve:img(),boot:img()}
  const red={body:img(),sleeve:img()}
  const blue={boot:img()}
  const rig={parts:Object.keys(base).map(id=>({id,...img()}))}
  const slots={upper:['body','sleeve'],lower:['boot']}
  const dress=createWardrobe(rig,{base,red,blue},slots)
  const look=dress({upper:'red',lower:'blue'})
  assert.equal(look.head,base.head)
  assert.equal(look.body,red.body)
  assert.equal(look.boot,blue.boot)
  assert.throws(()=>dress({upper:'blue'}),{code:'outfit'})
  assert.throws(()=>dress({hat:'red'}),{code:'slot'})
  assert.throws(()=>createWardrobe(rig,{base,red},{...slots,extra:['body']}),{code:'slot'})
  assert.throws(()=>createWardrobe(rig,{base,bad:{body:img()}},slots),{code:'needs_assets'})
  assert.throws(()=>createWardrobe(rig,{base,bad:{boot:{width:8,height:16}}},slots),{code:'texture_size'})
  assert.equal(dress().boot,base.boot)
  assert.equal(look.boot,blue.boot)
})
