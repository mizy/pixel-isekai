import { testSession } from './test-session.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';

const load = async path => (await runnerImport(resolve('src', path + '.ts'), { configFile: false })).module;
const { createCpuArena } = await load('memory/index');
const { createPlayerMotion } = await load('characters/index');
const { createInventory } = await load('inventory/index');
const { initialState } = await load('application/sessions/state');
const { createPlayerRuntime } = await load('application/sessions/initialActors');
const factories = [];
for (const name of [
  'sceneQueries', 'playerCreation', 'newAdventure', 'saveSlots', 'movement', 'dungeonEncounter',
  'menus', 'injuryAndLoot', 'skillPhases', 'battleControls', 'advancement', 'playerActions', 'npcActivity',
]) {
  const module = await load('application/sessions/' + name);
  factories.push(module['create' + name[0].toUpperCase() + name.slice(1)]);
}

const spawn = { x: 80, y: 100 };
const mod = { boots: 0, stepBonus: 0, sprint: false, attacking: false };
const noop = () => {};
const open = { moveWithCollision(p, dx, dy) { p.x += dx; p.y += dy; } };
const pos = p => [p.x, p.y];

function game(t) {
  t.mock.getter(navigator, 'hardwareConcurrency', () => 2);
  const world = {
    ...open, playerSpawn: { ...spawn }, npcSpawns: [], monsterSpawns: [], objectInteractables: [],
    tileKindAt: () => 'grass', circleBlocked: () => false,
  };
  const input = { axis: () => ({ mag: 0 }), isSprinting: () => false };
  const g = initialState(createInventory(), {}, {}, world, input, testSession(), () => g);
  for (const factory of factories) Object.assign(g, factory(g, noop));
  Object.assign(g, {
    audio: { play: noop, setMusic: noop }, down: key => key === 'd', pressed: () => false,
    markExplored: noop, applyStrongholdOccupation: noop, reconcileProgress: noop, clearMonsterFrames: noop,
    addToast: noop, saveNow: noop, addFloater: noop, burst: noop, stepBonus: () => 0,
  });
  g.resetRun();
  g.mode = 'play';
  return g;
}

test('invalid input and rejected collision cannot partially commit positions, timers or phase', () => {
  const owner = createPlayerMotion(createCpuArena(512));
  const m = owner.reset(spawn);
  assert.throws(() => owner.reset({ x: NaN, y: 1 }));
  assert.equal(m.relocate({ x: -1, y: Infinity }), false);
  assert.equal(m.walk(open, 1, 0, mod, -1), false);
  assert.equal(m.walk(open, NaN, 1, mod, 1), false);
  assert.equal(m.walk({ moveWithCollision(p) { p.x = 0; p.y = NaN; } }, 1, 1, mod, 1), false);
  assert.equal(m.receiveHit({ hurtT: 1, flashT: NaN, invulnT: 2 }), false);
  assert.equal(m.starlight(1, 0.5), false);
  assert.equal(m.advanceTimers(-0.1), false);
  assert.deepEqual(['x', 'y', 'animT', 'hurtT', 'invulnT', 'starlightT'].map(m.read), [80, 100, 0, 0, 0, 0]);
  assert.equal(m.startSwing(2, 0.25, 0.1, 0.5), true);
  m.starlight(0.5, 2);
  m.advanceTimers(0.25);
  assert.deepEqual(['attackT', 'attackHitDone', 'starlightCharges'].map(m.read), [0, true, 2]);
  m.advanceTimers(0.25);
  assert.deepEqual(['comboT', 'starlightCharges'].map(m.read), [0, 0]);
});

test('row reuse, disposal and arena invalidation isolate commands, retained points and debug references', () => {
  const arena = createCpuArena(512);
  const a = createPlayerRuntime(arena, true);
  const b = createPlayerRuntime(createCpuArena(512)).reset(spawn);
  const old = a.reset(spawn);
  assert.equal('debugSet' in old.motion, false);
  assert.throws(() => a.reset(spawn, NaN));
  old.player.x = 0;
  assert.equal(old.motion.read('x'), 0);
  assert.equal(b.player.x, 80);
  let next;
  const collision = { moveWithCollision(point) {
    next = a.reset(spawn);
    point.x = 900;
  } };
  assert.equal(old.motion.displace(collision, 1, 0), false);
  old.player.x = 777;
  assert.equal(old.motion.respawn({ x: 999, y: 0 }), false);
  assert.throws(() => old.player.x, /Expired/);
  assert.deepEqual(pos(next.player), [80, 100]);
  arena.reset();
  assert.equal(next.motion.stop(), false);
  assert.throws(() => next.player.animT, /Expired/);
  assert.equal(b.motion.walk(open, 1, 0, mod, 0.5), true);
  assert.equal(b.player.x, 104);
  const c = createPlayerRuntime(createCpuArena(512));
  const run = c.reset(spawn);
  c.dispose();
  c.dispose();
  assert.equal(run.motion.protect(2), false);
  assert.throws(() => c.reset(spawn));
});

test('Shift accelerates, releasing it resumes default running without resetting the phase', async t => {
  const { Input } = await load('input/index');
  const g = game(t);
  const input = Input();
  g.input = input;
  g.down = key => input.isDown(key);
  input.pressVirtual('d', 'shift');
  for (let i = 0; i < 60; i++) g.movePlayer(1 / 60);
  assert.ok(Math.abs(g.player.x - spawn.x - 72) < 0.001);
  assert.ok(Math.abs(g.player.animT - 72 / 32) < 0.001);
  input.releaseVirtual('shift');
  for (let i = 0; i < 60; i++) g.movePlayer(1 / 60);
  assert.ok(Math.abs(g.player.x - spawn.x - 120) < 0.001);
  assert.ok(Math.abs(g.player.animT - 72 / 32 - 48 / 32) < 0.001);
  g.dispose();
});

test('walking uses resolved distance, blocked facing and dialogue protection, knockback preserves phase', t => {
  const g = game(t);
  const p = g.player;
  let scratch;
  g.world.moveWithCollision = (point, dx, dy, radius) => {
    assert.equal(radius, 5);
    assert.notEqual(point, p);
    scratch = point;
    point.x += Math.min(dx, 13);
  };
  g.movePlayer(1);
  assert.deepEqual([p.x, p.y, p.animT, p.moving, p.dir], [93, 100, 13/32, true, 'right']);
  scratch.x = 0;
  assert.equal(p.x, 93);
  g.down = key => key === 'w';
  g.movePlayer(1);
  assert.deepEqual([p.animT, p.moving, p.dir], [13/32, false, 'up']);
  g.world.moveWithCollision = open.moveWithCollision;
  g.damagePlayer(1, { x: 5, y: 100 });
  assert.ok(p.x > 93);
  assert.equal(p.animT, 13/32);
  assert.equal(p.hurtT, 0.26);
  g.openDialogue([{ speaker: 'NPC', text: 'hi' }]);
  g.closeDialogue(false);
  assert.equal(p.invulnT, 2);
  g.tickPlayerTimers(2);
  assert.deepEqual([p.invulnT, p.hurtT, p.flashT], [0, 0, 0]);
  g.dispose();
});

test('dungeon entry, revival and exit retain the row, saves restore the return point into a new generation', t => {
  const g = game(t);
  const { motion, player } = g;
  g.movePlayer(0.5);
  const phase = player.animT;
  const previous = globalThis.document;
  const ctx = new Proxy({}, { get: () => noop });
  try {
    globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
    g.enterDungeon();
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
  assert.deepEqual(pos(player), pos(g.dungeon.data.spawn));
  assert.deepEqual([player.dir, player.moving, player.invulnT, player.animT], ['down', false, 2, phase]);
  const home = pos(g.dungeonReturnPos);
  const save = g.collectSave(0);
  assert.deepEqual(pos(save.player), home);
  assert.equal('animT' in save.player, false);
  motion.relocate({ x: 0, y: 1 });
  g.deathInDungeon = true;
  g.updateDead(2.1);
  assert.deepEqual(pos(player), pos(g.dungeon.data.spawn));
  g.leaveDungeon();
  assert.equal(g.motion, motion);
  assert.deepEqual(pos(player), home);
  assert.equal(player.dir, 'up');
  g.applySave(save);
  assert.equal(motion.active(), false);
  assert.deepEqual(pos(g.player), home);
  assert.deepEqual([g.player.dir, g.player.animT, g.player.invulnT], ['down', 0, 0]);
  save.player.x = -50;
  save.player.dir = 'bad';
  g.applySave(save);
  assert.equal(g.player.x, 24);
  assert.equal(g.player.dir, 'down');
  g.world.circleBlocked = () => true;
  g.applySave(save);
  assert.deepEqual(pos(g.player), pos(spawn));
  g.dispose();
  assert.equal(g.motion.active(), false);
});

test('dash interrupts the swing, uses full final displacement and leaves walking phase unchanged', t => {
  const g = game(t);
  Object.assign(g, {
    aimVec: () => ({ x: 1, y: 0 }), weaponDef: () => ({ speed: 1 }), skillRank: () => 2,
    activeMonsters: () => [], faceLock: noop, updateAutoLock: noop, addHitstop: noop,
    addShake: noop, spawnSlashArc: noop,
  });
  g.startSwing();
  assert.ok(g.player.attackT > 0);
  g.startGust();
  assert.equal(g.player.attackT, 0);
  g.updateCombat(0.1);
  g.updateCombat(0.1);
  assert.equal(g.dash, null);
  assert.deepEqual([g.player.x, g.player.y, g.player.animT], [196, 100, 0]);
  g.executeStarlight();
  assert.ok(g.player.starlightCharges > 0);
  g.tickPlayerTimers(g.player.starlightT);
  assert.equal(g.player.starlightCharges, 0);
  g.dispose();
});

test('Gust commits explicit keyboard direction instead of lock, even when released during windup', t => {
  const g = game(t);
  Object.assign(g, {
    activeSkillUnlocked: () => true, skillCooldown: () => 3.2, skillRank: () => 0,
    aimVec: () => ({ x: -1, y: 0 }), faceLock: () => g.motion.face('left'),
    activeMonsters: () => [], updateAutoLock: noop,
  });
  const mp = g.player.mp;
  g.progression.debugSetSlot(0,'gust');
  g.tryActiveSkill('gust', 0);
  assert.deepEqual(g.pendingSkill.gustDirection, { x: 1, y: 0 });
  assert.equal(g.player.dir, 'right');
  assert.equal(g.player.mp, mp - 4);
  g.down = () => false;
  g.updateCombat(0.05);
  assert.ok(g.dash.vx > 0);
  assert.equal(g.dash.vy, 0);
  assert.equal(g.player.dir, 'right');
  assert.ok(g.player.x > spawn.x);
  g.dispose();
});

test('Gust uses normalized touch direction and neutral input keeps lock assist', t => {
  const g = game(t);
  Object.assign(g, {
    activeSkillUnlocked: () => true, skillCooldown: () => 3.2, skillRank: () => 0,
    aimVec: () => ({ x: -1, y: 0 }), faceLock: () => g.motion.face('left'),
    activeMonsters: () => [], updateAutoLock: noop,
  });
  // Joystick overrides keyboard as it does for walking.
  g.input.axis = () => ({ x: 0, y: -0.5, mag: 0.5 });
  g.progression.debugSetSlot(0,'gust');
  g.tryActiveSkill('gust', 0);
  assert.deepEqual(g.pendingSkill.gustDirection, { x: 0, y: -1 });
  g.input.axis = () => ({ x: 0, y: 0, mag: 0 });
  g.updateCombat(0.05);
  assert.equal(g.dash.vx, 0);
  assert.ok(g.dash.vy < 0);
  assert.equal(g.player.dir, 'up');
  g.resetRun();
  g.down = k => k === 'a' || k === 'd';
  g.progression.debugSetSlot(0,'gust');
  g.tryActiveSkill('gust', 0);
  assert.equal(g.pendingSkill.gustDirection, undefined);
  g.updateCombat(0.05);
  assert.ok(g.dash.vx < 0);
  assert.equal(g.player.dir, 'left');
  g.dispose();
});

test('jump collision sees only a scratch point and the pre-landing recovery stays observable', t => {
  const g = game(t);
  let steps = 0;
  Object.assign(g, {
    aimVec: () => ({ x: 1, y: 0 }), weaponDef: () => null, skillRank: () => 2,
    activeMonsters: () => [], updateAutoLock: noop, addHitstop: noop, addShake: noop, spawnSlashArc: noop,
    executeSkill: () => g.startJumpSlash(null),
  });
  g.casting.begin({ id: 'jump_slash', target: null, t: 0.2, recover: 0.4 });
  g.world.moveWithCollision = point => {
    steps++;
    assert.deepEqual(Object.keys(point), ['x', 'y']);
    assert.equal(g.player.recoverT, 0.4);
    assert.equal(g.jump, null);
  };
  g.updateCombat(0.2);
  assert.ok(steps > 1);
  assert.deepEqual(pos(g.player), pos(spawn));
  assert.equal(g.player.recoverT, 0.16);
  g.dispose();
});

test('production player views reject direct writes to owned state', () => {
  const live = createPlayerRuntime(createCpuArena(512)).reset({x:2,y:3});
  for (const field of ['x','hp','castT','level','attackCd']) {
    assert.equal(Reflect.set(live.player,field,42),false);
  }
  assert.equal(Reflect.set(live.player.skillCd, 'fire', 42), false);
  assert.equal(live.motion.face('up'),true);
  assert.equal(live.player.dir,'up');
});

test('镇外读档只修复受阻陆地，选择离原像素最近且与主路连通的安全格', t => {
  const g = game(t);
  const save = g.collectSave(0);
  const x = 202 * 16 + 8, y = 70 * 16 + 8;
  const restore = () => { g.applySave(save); return pos(g.player); };
  Object.assign(save.player, { x: x + 6.25, y: y + 1.5 });
  assert.deepEqual(restore(), [x + 6.25, y + 1.5]);
  g.world.circleBlocked = (a,b) => Math.abs(a-x)<24 && Math.abs(b-y)<24;
  g.world.navigation = { dispose: noop, reachable: (sx,sy) => sx===spawn.x && sy===spawn.y };
  assert.deepEqual(restore(), [x+32,y]);
  assert.deepEqual(pos(save.player), [x+6.25,y+1.5]);
  g.world.navigation.reachable = (_sx,_sy,a) => a < x+32;
  assert.deepEqual(restore(), [x,y+32]);
  g.world.tileKindAt = (a,b) => b>71 ? 'water' : b<69 ? 'void' : 'grass';
  assert.deepEqual(restore(), [x-32,y]);
  g.world.navigation.reachable = () => false;
  assert.deepEqual(restore(), pos(spawn));
  g.dispose();
});

test('不跨水面找落点，不搜索八格以外，不改变月光渡湖及白天回退', t => {
  const g = game(t), save = g.collectSave(0);
  const x = 201 * 16 + 8, y = 74 * 16 + 8;
  Object.assign(save.player,{x,y});
  g.world.navigation = { dispose: noop, reachable: () => true };
  g.world.circleBlocked = a => a < x + 8*16;
  g.applySave(save);
  assert.deepEqual(pos(g.player),[x+128,y]);
  g.world.tileKindAt = a => a===202 ? 'water' : 'grass';
  g.applySave(save);
  assert.deepEqual(pos(g.player),pos(spawn));
  g.world.tileKindAt = () => 'grass';
  g.world.circleBlocked = a => a < x + 9*16;
  g.applySave(save);
  assert.deepEqual(pos(g.player),pos(spawn));
  Object.assign(save.player,{x:3080,y:1000});
  g.world.circleBlocked = a => a===3080;
  save.day=1; save.hours=20;
  g.applySave(save);
  assert.deepEqual(pos(g.player),[3080,1000]);
  save.day=2; save.hours=5;
  g.applySave(save);
  assert.deepEqual(pos(g.player),pos(spawn));
  g.dispose();
});

test('斜向移动停步后保留角度，转身、重生和无效向量不会遗留斜向', () => {
  const m = createPlayerMotion(createCpuArena(512)).reset(spawn);
  assert(m.walk(open, -1, 1, mod, 1 / 60));
  m.stop();
  assert(Math.abs(m.read('heading') - 3 * Math.PI / 4) < 1e-6);
  assert.equal(m.read('moving'), false);
  assert(m.face({ x: 2, y: -1 }));
  const aim = m.read('heading');
  assert(Math.abs(aim - Math.atan2(-1, 2)) < 1e-6);
  assert.equal(m.face({ x: 0, y: 0 }), false);
  assert.equal(m.face({ x: Infinity, y: 1 }), false);
  assert.equal(m.read('heading'), aim);
  assert(m.face('right'));
  assert.equal(m.read('heading'), 0);
  assert(m.respawn(spawn));
  assert(Math.abs(m.read('heading') - Math.PI / 2) < 1e-6);
});
