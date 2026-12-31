/* global AbortController, console, process */
import { parseArgs } from 'node:util'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { command } from '../sdk/index.mjs'
const ctrl = new AbortController()
process.on('SIGINT', () => ctrl.abort())
try {
  const {
    positionals: [action, project],
    values: o,
  } = parseArgs({
    allowPositionals: true,
    options: {
      json: { type: 'boolean' },
      ...Object.fromEntries(
        'input ops base revision clip mode out format'.split(' ').map(k => [k, { type: 'string' }])
      ),
    },
  })
  if (o.input) o.root = dirname(resolve(o.input))
  for (const k of ['input', 'ops']) if (o[k]) o[k] = JSON.parse(readFileSync(o[k], 'utf8'))
  for (const k of ['base', 'revision']) if (o[k]) o[k] = Number(o[k])
  const result = await command(action, { ...o, project, signal: ctrl.signal })
  console.log(JSON.stringify(result))
  if (!result.ok) process.exitCode = 1
} catch (e) {
  console.log(
    JSON.stringify({
      ok: false,
      code: 'arguments',
      issues: [{ message: e.message }],
      artifacts: [],
    })
  )
  process.exitCode = 1
}
