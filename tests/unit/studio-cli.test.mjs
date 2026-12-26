import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../../tools/skeleton/studio/cli.mjs', import.meta.url));
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const webp = 'UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';

function run(ok, ...args) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
  assert.equal(status, ok ? 0 : 1, stderr || stdout);
  assert.equal(ok ? stderr : stdout, '');
  const result = JSON.parse(ok ? stdout : stderr);
  assert.equal(result.ok, ok);
  assert.equal(result.command, args[0]);
  if (!ok) {
    assert.ok(result.error.code);
    assert.ok(result.error.message);
  }
  return result;
}

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'studio-cli-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, '角色');
  mkdirSync(dir);
  const project = join(dir, 'hero.json');
  run(true, 'new', project);
  const ops = join(root, 'ops.json');
  const result = join(dir, 'edit.json');
  function apply(ok, commands) {
    writeFileSync(ops, JSON.stringify(commands));
    return run(ok, 'apply', project, ops, result);
  }
  return { root, dir, project, result, apply };
}

test('schema describes commands and usage failures are machine readable', () => {
  const schema = run(true, 'schema');
  assert.ok(schema.examples.length);
  assert.equal(schema.usage.apply.length, 3);
  assert.equal(run(false, 'constructor').error.code, 'USAGE');
  assert.equal(run(false, 'new', 'unused', '--force').error.code, 'USAGE');
});

test('new, validate and inspect share project defaults and protect existing files', t => {
  const { project } = fixture(t);
  const original = readFileSync(project, 'utf8');
  assert.equal(run(true, 'validate', project).valid, true);
  const { name, bones, clips } = run(true, 'inspect', project);
  assert.equal(name, '晨星剑士');
  assert.equal(bones.length, 16);
  assert.equal(clips[0].id, 'strike1');
  assert.equal(run(false, 'new', project).error.code, 'EEXIST');
  assert.equal(readFileSync(project, 'utf8'), original);
  writeFileSync(project, '{}');
  run(false, 'validate', project);
  writeFileSync(project, '{');
  assert.equal(run(false, 'inspect', project).error.code, 'INVALID_JSON');
});

test('apply embeds project-relative images and keys without changing input or overwriting output', t => {
  const { dir, project, result, apply } = fixture(t);
  const before = readFileSync(project, 'utf8');
  mkdirSync(join(dir, 'art'));
  writeFileSync(join(dir, 'art/a.png'), Buffer.from(png, 'base64'));
  writeFileSync(join(dir, 'art/b.webp'), Buffer.from(webp, 'base64'));
  const key = { bone: 'tail', frame: 2, x: 1, y: 2, angle: 15 };
  apply(true, [
    { op: 'addBone', id: 'tail', label: '尾巴', parent: 'hips' },
    { op: 'bindImage', id: 'tail', image: './art/a.png', pivotX: 0, pivotY: 0 },
    { op: 'bindImage', id: 'coat', image: 'art/b.webp', pivotX: 0, pivotY: 0 },
    { op: 'setKey', clip: 'strike1', ...key },
  ]);
  const data = readFileSync(result, 'utf8');
  const { bones, clips } = JSON.parse(data);
  assert.equal(bones.at(-1).image, 'data:image/png;base64,' + png);
  assert.equal(bones.find(b => b.id === 'coat').image, 'data:image/webp;base64,' + webp);
  assert.deepEqual(clips[0].keys.find(k => k.bone === 'tail'), key);
  assert.equal(readFileSync(project, 'utf8'), before);
  assert.equal(run(true, 'inspect', result).bones.at(-1).hasImage, true);
  assert.equal(apply(false, [{ op: 'character', name: '覆盖' }]).error.code, 'EEXIST');
  assert.equal(readFileSync(result, 'utf8'), data);
});

test('apply rejects invalid operations, traversal, links, URLs and disguised images before writing', t => {
  const { dir, root, result, apply } = fixture(t);
  const outside = join(root, 'outside.png');
  writeFileSync(outside, Buffer.from(png, 'base64'));
  symlinkSync(outside, join(dir, 'link.png'));
  symlinkSync(root, join(dir, 'alias'));
  writeFileSync(join(dir, 'fake.png'), '<svg/>');
  for (const image of [
    '../outside.png', outside, 'link.png', 'alias/outside.png', 'fake.png',
    'https://example.invalid/x.png', 'file:///x.png', '..\\outside.png',
  ]) {
    const response = apply(false, [{ op: 'bindImage', id: 'coat', image, pivotX: 0, pivotY: 0 }]);
    assert.match(response.error.message, /ops\[0\]\.image/);
    assert.equal(existsSync(result), false);
  }
  apply(false, [{ op: 'setKey', clip: 'strike1', bone: 'head', frame: 99, angle: 1 }]);
  assert.equal(existsSync(result), false);
});
