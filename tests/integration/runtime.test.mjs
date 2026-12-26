import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';
const { createSession, createClock } = await load('application');
const { createScheduler, submitBatch, createUploadPlan } = await load('compute');
const { createCpuArena, createGpuArena, createPool } = await load('memory');
const { createCatalog } = await load('data');

test('content definitions reject cycles, duplicates and unknown references; callers receive copies', () => {
  const rows = [{ id: 'fire', references: ['spark'] }, { id: 'spark' }];
  const catalog = createCatalog(rows);
  rows[0].references.length = 0;
  catalog.get('fire').references.push('other');
  assert.deepEqual(catalog.get('fire').references, ['spark']);
  assert.throws(() => createCatalog([{ id: 'A', references: ['B'] }]), /Unknown/);
  assert.throws(() => createCatalog([{ id: 'A' }, { id: 'A' }]), /duplicate/);
  assert.throws(() => createCatalog([{ id: 'A', references: ['A'] }]), /cycle/);
});
test('fixed rate, pause and catch-up limit', () => {
  for (const hz of [30, 60, 120]) {
    const clock = createClock();
    for (let i = 0; i < hz; i++) clock.advance(1 / hz, () => {});
    assert.equal(clock.tick(), 60);
    clock.pause(true);
    clock.advance(12, () => assert.fail());
    clock.pause(false);
    clock.advance(1, () => {});
    assert.equal(clock.tick(), 65);
  }
});
test('changes undo in reverse order, including a partially applied step', () => {
  const game = createSession(24, 256);
  const log = [];
  const first = { valid: () => true, apply: () => log.push(1), rollback: () => log.push(-1) };
  const second = {
    valid: () => true,
    apply: () => {
      log.push(2);
      throw Error('full');
    },
    rollback: () => log.push(-2),
  };
  assert.throws(() => game.commit([first, second]), /full/);
  assert.deepEqual(log, [1, 2, -2, -1]);
  assert.equal(
    game.snapshot(() => 42),
    42,
  );
  game.dispose();
  assert.equal(game.commit([first]), false);
});
test('reentrant commands run next step, pause clears queued edges', () => {
  const game = createSession(24, 256);
  const log = [];
  game.enqueue(1);
  game.advance(2 / 60, (tick, _, events) => {
    log.push([...events]);
    game.enqueue(tick + 1);
  });
  game.pause(true);
  game.pause(false);
  game.advance(1 / 60, (_, dt, events) => log.push([...events]));
  assert.deepEqual(log, [[1], [2], []]);
  game.dispose();
});
test('device loss invalidates a ready result, fallback commits on the deadline only', () => {
  const scheduler = createScheduler();
  const log = [];
  const ticket = scheduler.dispatch({
    deadline: 4,
    cpu: () => 42,
    commit: (v) => log.push(v),
    release: () => log.push('released'),
  });
  ticket.resolve(3);
  scheduler.deviceLost();
  assert.equal(ticket.resolve(5), false);
  scheduler.advance(3);
  assert.deepEqual(log, []);
  scheduler.advance(4);
  assert.deepEqual(log, [42, 'released']);
});
test('one failing task still releases every lease', () => {
  const scheduler = createScheduler();
  let leases = 2;
  for (const id of [1, 2])
    scheduler.dispatch({
      deadline: 1,
      cpu: () => id,
      commit: (i) => {
        if (i === 1) throw Error('commit');
      },
      release: () => leases--,
    });
  assert.throws(() => scheduler.advance(1), AggregateError);
  assert.equal(leases, 0);
});
test('dependency order and validation before submission', () => {
  const log = [];
  const task = (id, ...after) => ({ id, after, submit: () => log.push(id) });
  submitBatch([task('draw', 'particles'), task('particles', 'upload'), task('upload')]);
  assert.throws(() => submitBatch([task('bad'), task('draw', 'missing')]));
  assert.deepEqual(log, ['upload', 'particles', 'draw']);
});
test('upload failure leaves dirty ranges for retry', () => {
  const plan = createUploadPlan(128, false);
  assert.throws(() =>
    plan.flush(() => {
      throw Error('lost');
    }),
  );
  const log = [];
  plan.flush((start, count) => log.push([start, count]));
  assert.deepEqual(log, [[0, 128]]);
});
test('failed allocation preserves arena cursor and active slots compact without ID changes', () => {
  const arena = createCpuArena(64);
  assert.throws(() => createPool(arena, 5));
  assert.equal(arena.stats().used, 0);
  const pool = createPool(arena, 4);
  const a = pool.acquire(),
    b = pool.acquire(),
    c = pool.acquire();
  pool.release(b);
  const slots = [];
  pool.forEach((i) => slots.push(i));
  assert.deepEqual(slots, [a.slot, c.slot]);
  assert.ok(pool.has(c));
});
test('device loss invalidates the page and defers destruction until final completion', async () => {
  let destroyed = 0;
  const arena = createGpuArena({ size: 512, destroy: () => destroyed++ }, 256);
  const a = arena.acquire(4),
    b = arena.acquire(4);
  assert.equal(b.offset, 256);
  await assert.rejects(a.release(Promise.reject(Error('lost'))));
  assert.throws(() => arena.acquire(4));
  assert.equal(destroyed, 0);
  await b.release(Promise.resolve());
  arena.dispose();
  assert.equal(destroyed, 1);
});

test('particle arena retains a bounded stable prefix, recycles expired slots and clears at scene reset', async () => {
  const { createParticleCloud } = await load('effects');
  const arena = createCpuArena(64);
  const cloud = createParticleCloud(arena, 2);
  const spawn = (x, life) =>
    cloud.spawn({ x, y: 0, vx: 4, vy: 0, gravity: 0, size: 1, color: 'blue', life, maxLife: life });
  spawn(1, 1);
  spawn(2, 0.1);
  spawn(3, 1);
  const rows = () => {
    const xs = [];
    cloud.visit((x) => xs.push(x));
    return xs;
  };
  assert.deepEqual(rows(), [2, 3]);
  cloud.advance(0.5);
  assert.deepEqual(rows(), [5]);
  spawn(7, 1);
  assert.deepEqual(rows(), [5, 7]);
  cloud.clear();
  assert.equal(cloud.size(), 0);
  assert.equal(arena.stats().used, 64);
});
test('grid selects earliest continuous contact across cells, respects stable IDs and walls', async () => {
  const { createProjectileSweep } = await load('combat');
  const sweep = createProjectileSweep((m) => m.id);
  const targets = [
    { id: 3, x: 250, y: 8 },
    { id: 2, x: 65, y: 8 },
    { id: 1, x: 65, y: 8 },
  ];
  sweep.index(targets);
  const trace = (valid = () => true, solid = () => false) =>
    sweep.trace({ x: -50, y: 0 }, { x: 300, y: 0 }, null, valid, solid);
  assert.equal(trace().id, 1);
  assert.equal(trace((id) => id !== 1).id, 2);
  assert.equal(trace((id) => id === 3).id, 3);
  assert.equal(trace(undefined, (x) => x >= 30 && x < 34).kind, 'terrain');
  sweep.index([]);
  assert.equal(trace(), null);
});
test('progression, dialogue, outfit and story transitions preserve caller state', async () => {
  const { gainExperience } = await load('progression');
  const p = { level: 1, exp: 0, expNext: 40, maxHp: 60, maxMp: 30 };
  assert.deepEqual(gainExperience(p, 107), { level: 3, exp: 1, expNext: 84, maxHp: 90, maxMp: 40 });
  assert.equal(p.level, 1);
  const { advanceDialogue } = await load('dialogue');
  const cursor = { lines: [{ text: 'abc' }], index: 0, charT: 0 };
  const filled = advanceDialogue(cursor, 0, 'complete');
  assert.equal(filled.closed, false);
  assert.equal(advanceDialogue({ ...cursor, ...filled }, 0, 'next').closed, true);
  const { resolveOutfit } = await load('equipment');
  assert.notEqual(resolveOutfit('adventurer', false), 'adventurer');
  assert.equal(resolveOutfit('adventurer', true), 'adventurer');
  const { canEnterEpilogue, ST } = await load('story');
  assert.equal(canEnterEpilogue(ST.WAKE), false);
  assert.equal(canEnterEpilogue(ST.FINALE), true);
});

test('numeric rows reject stale slots, foreign handles and arena invalidation', async () => {
  const { createRows } = await load('memory');
  const a = createCpuArena(64),
    b = createCpuArena(64);
  const first = createRows(a, 1, ['hp', 'x']),
    second = createRows(b, 1, ['hp', 'x']);
  const id = first.acquire({ hp: 12, x: 5 });
  const other = second.acquire({ hp: 40, x: 10 });
  assert.equal(first.acquire({ hp: 70, x: 60 }), null);
  assert.throws(() => first.write(other, 'hp', 0), /Expired/);
  assert.equal(first.release(id), true);
  const replacement = first.acquire({ hp: 80, x: 2 });
  assert.throws(() => first.read(id, 'hp'), /Expired/);
  assert.equal(first.read(replacement, 'hp'), 80);
  assert.equal(second.read(other, 'hp'), 40);
  a.reset();
  assert.throws(() => first.read(replacement, 'hp'), /Expired/);
});

test('candidate masks round up, cap size, and skip empty batches', async () => {
  const { candidateLayout } = await load('combat');
  assert.deepEqual(candidateLayout(7, 33), { columns: 2, words: 14, bytes: 56 });
  assert.equal(candidateLayout(0, 10).bytes, 0);
  assert.throws(() => candidateLayout(10000000, 1000000), RangeError);
});

test('shared atlas samples use the eight back poses, idle sheet, outfit and jump cells', async () => {
  const { sampleActorFrame } = await load('animation');
  const sheets = {
    walkBack: {},
    walk: {},
    castBack: {},
    cast: {},
    skill: {},
    royalSkill: {},
    hero: {},
    royal: {},
  };
  const pose = { dir: 'up', moving: true, stride: 0, time: 0, phase: 0 };
  for (let i = 0; i < 8; i++) {
    const cell = sampleActorFrame(sheets, 8, { ...pose, stride: i / 8 }, 0.85);
    assert.equal(cell.sheet, sheets.walkBack);
    assert.deepEqual([cell.sx, cell.sy], [96 * i, 768]);
  }
  assert.equal(sampleActorFrame(sheets, 8, { ...pose, moving: false }, 0.85).sheet, sheets.castBack);
  assert.equal(sampleActorFrame(sheets, 1, pose, 0.85).sheet, sheets.royal);
  const jump = sampleActorFrame(sheets, 1, { ...pose, jump: 0.5 }, 0.85);
  assert.equal(jump.sheet, sheets.royalSkill);
  assert.deepEqual([jump.sx, jump.sy], [192, 288]);
});

test('exact step boundaries survive splitting a frame at the catch-up limit', () => {
  for (const frames of [[0.086, 0.014], [0.05, 0.05], [0.09, 0.01]]) {
    const clock = createClock();
    for (const seconds of frames) clock.advance(seconds, () => {});
    assert.equal(clock.tick(), 6);
    assert.equal(clock.droppedSteps(), 0);
  }
});

test('catch-up keeps sub-step time and counts only excess whole steps per clock', () => {
  const clock = createClock();
  const ticks = [];
  const advance = seconds => clock.advance(seconds, (_, tick) => ticks.push(tick));
  advance(0.09);
  advance(0.011);
  assert.deepEqual(ticks, [1, 2, 3, 4, 5, 6]);
  assert.equal(clock.droppedSteps(), 0);
  advance(0.109);
  assert.equal(clock.tick(), 11);
  assert.equal(clock.droppedSteps(), 1);
  advance(0.007);
  assert.equal(clock.tick(), 12);
  advance(1);
  assert.equal(clock.tick(), 17);
  assert.equal(clock.droppedSteps(), 56);
  clock.pause(true);
  advance(1);
  clock.pause(false);
  advance(0.0165);
  assert.equal(clock.tick(), 17);
  assert.equal(clock.droppedSteps(), 56);
  assert.equal(createClock().droppedSteps(), 0);
});
