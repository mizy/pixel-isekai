import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sessionBoundaries } from '../../scripts/architecture/session-boundaries.mjs';

const application = 'src/application/sessions/';
const file = application + 'townDialogue.ts';
test('only quest commands can write side progress, only session owns RNG and saveSlots owns persistence', () => {
  assert.deepEqual(sessionBoundaries(file, "s.quests.advanceSide('accept'); s.rng.effects(); s.saveNow()"), []);
  assert.deepEqual(sessionBoundaries(application + 'saveSlots.ts', 'store.writeSlot(i, snapshot)'), []);
  for (const [code, rule] of [
    ["alias['side'] = 'lit'", 'SESSION_OWNER'],
    ['x.rng = shared', 'SESSION_OWNER'],
    ["import {createRandomStreams as make} from '../random-streams/random'", 'SESSION_SEED'],
    ["storage['writeSlot'](0, draft)", 'SAVE_OWNER'],
  ]) assert.ok(sessionBoundaries(file, code).some(issue => issue.startsWith(rule)), code);
});

test('the host and both entrypoints reject a selectable Canvas backend', () => {
  for (const path of ['src/application/browser.ts','src/graphics/webgpu/host.ts','tools/skeleton/studio/preview.mjs']) {
    assert.deepEqual(sessionBoundaries(path, "h.render(scene); draw.getContext('2d'); // forceCanvas"), []);
    for (const text of [
      'Host({forceCanvas:true})', "url.get('renderer')", "body.dataset.renderer='canvas'",
      'host.onFallback(scene)', "x['fallbackCanvas']", 'interface Options { forceCanvas?: boolean }',
    ]) assert.ok(sessionBoundaries(path, text).some(issue => issue.startsWith('WEBGPU_ONLY')), text);
  }
});

test('gameplay and painting adapters must delegate writes to the owning domain', () => {
  for (const code of [
    'session.pendingSkill = pending', 'session.shakeT -= dt', 'session.cam.x += dx',
    "const st = session.strongholds[id]; st.stability--", 'session.projectiles.push(shot)',
    'session.projectiles = []', "const p = session['pendingSkill']; p.t = 0",
    "Object.assign(session.strongholds.pond, { captured: true })",
    "const { projectiles } = session; projectiles.splice(0, 1)",
    "replaceField(session.strongholds[id], 'stability', 3)",
  ]) assert.ok(sessionBoundaries(file, code).some(x => x.startsWith('DOMAIN_OWNER')), code);
  assert.deepEqual(sessionBoundaries(file, 'session.camera.move(1,2); session.flight.clear(); const st = session.strongholds[id]; if (st.captured) save()'), []);
});

test('game composition narrows ports and keeps scene painting out of application', () => {
  for (const [name, code, rule] of [
    ['game', 'const s = session; createControls(s)', 'SESSION_PORT'],
    ['game', 'createActorPainting((session as any))', 'SCENE_PORT'],
    ['state', 'const state = {pendingSkill: null}', 'DOMAIN_OWNER'],
    ['controls', 'Object.assign(session, { projectiles: [] })', 'DOMAIN_OWNER'],
    ['controls', "sessionPort([], ['cam'])", 'PORT_WRITE'],
    ['controls', 'sessionPort([], writes)', 'PORT_WRITE'],
    ['controls', 'ctx.drawImage(sheet,x,y)', 'SCENE_PAINT'],
    ['menuPainting', 'export function paint() {}', 'SCENE_PAINT'],
  ]) assert.ok(sessionBoundaries(application + name + '.ts', code).some(x => x.startsWith(rule)), code);
  assert.deepEqual(sessionBoundaries(application + 'game.ts',
    'createControls(controlsPort(session)); createScenePainting(presentationFor(session))'), []);
  assert.ok(sessionBoundaries('src/application/browser.ts',
    'const unsafe = current; buildGpuScene(unsafe, assets)').some(x => x.startsWith('SCENE_PORT')));
});

test('aliases stay local and computed writes cannot bypass the session owner', () => {
  assert.deepEqual(sessionBoundaries(file, `
    function read() { const row = session.strongholds[id]; return row.stability; }
    function editDraft(row) { row.stability++; }
  `), []);
  for (const code of [
    "Object.assign(session, { ['cam']: replacement })",
    "Reflect.set(session, 'pendingSkill', null)",
    "Object.defineProperty(session, 'strongholds', { value: {} })",
    "const { strongholds: rows } = session; function leak() { rows[id].stability--; }",
    "const copy = { ...session }",
  ]) assert.ok(sessionBoundaries(file, code).length, code);
});
