import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { load } from './load.mjs';

const { createSession } = await load('application');
const { Game } = (await runnerImport(resolve('src/application/sessions/game.ts'), { configFile: false })).module;
const { ownRuns } = (await runnerImport(resolve('src/application/sessions/runs.ts'), { configFile: false })).module;

export function setup(t, { spawn = { x: 80, y: 100 }, blocked = () => false } = {}) {
  const created = [], activated = [], writes = [], saves = new Map();
  function create() {
    const runtime = createSession(99173, 192 * 1024);
    const releases = [];
    const world = {
      playerSpawn: spawn, npcSpawns: [], monsterSpawns: [], objectInteractables: [],
      moveWithCollision() {}, isSolidAt: () => false,
      tileKindAt: () => 'grass', circleBlocked: blocked,
      navigation: { start() {}, dispose() { releases.push('navigation'); } },
      disposeTerrain: () => releases.push('terrain'),
    };
    const input = { isDown: () => false, wasPressed: () => false, takeClick: () => null, endFrame() {} };
    const game = Game({}, {}, input, { ...runtime, region: { create: () => world } });
    game.slots = {
      readSlot: slot => saves.get(slot),
      writeSlot(slot, data) { writes.push(data); saves.set(slot, data); return true; },
    };
    const run = { game, runtime, releases };
    created.push(run);
    return run;
  }
  const runs = ownRuns(create(), create, next => activated.push(next));
  t.after(runs.dispose);
  return { ...runs, created, activated, saves, writes };
}
