import { resolve } from 'node:path';
import { runnerImport } from 'vite';

async function loadPath(path) {
  const result = await runnerImport(resolve(path), { configFile: false });
  return result.module;
}
const animation = await loadPath('src/animation/index.ts');
const assets = await loadPath('src/assets/index.ts');
const scenes = await loadPath('src/scenes/index.ts');

const TAU = Math.PI * 2;
const SHEET = { naturalWidth: 384, naturalHeight: 128, width: 384, height: 128 };
const FIREBALL = { fake: 'fireball' };
const FAKE_ASSETS = {
  actors: {
    cast: SHEET,
    hero: SHEET,
    skill: SHEET,
    royal: SHEET,
    royalSkill: SHEET,
    walk: SHEET,
    castBack: null,
    walkBack: null,
  },
  sprites: { slime: SHEET, goblin: SHEET },
  fireball: FIREBALL,
};

function idOf(dir) {
  return { down: 0, up: 1, left: 2, right: 3 }[dir];
}

function monster(id, kind, over = {}) {
  return {
    id,
    kind,
    name: kind,
    hp: 10,
    maxHp: 10,
    dmg: 1,
    speed: 1,
    exp: 0,
    aggroR: 0,
    attackCd: 0,
    homeX: 130,
    homeY: 140,
    dead: false,
    respawnT: 0,
    idleT: 0,
    targetX: 130,
    targetY: 140,
    x: 130,
    y: 140,
    dir: 'down',
    moving: false,
    animT: 0,
    attackT: 0,
    castT: 0,
    hurtT: 0,
    flashT: 0,
    phase: 0,
    ...over,
  };
}

function playerAt(x = 100, y = 110) {
  return {
    x,
    y,
    dir: 'down',
    moving: false,
    animT: 0,
    attackT: 0,
    castT: 0,
    hurtT: 0,
    flashT: 0,
    phase: 0,
  };
}

function snapshotOf(
  monsters,
  { sceneId = 'world', time = 2.5, viewport = { width: 480, height: 270 } } = {},
) {
  return scenes.createSceneSnapshot({
    sceneId,
    tick: 1,
    time,
    camera: { x: 0, y: 0 },
    viewport,
    player: playerAt(),
    npcs: [],
    monsters,
    monsterId: (m) => m.id,
    projectiles: [],
    projectileId: () => 0,
  });
}

function queryOf(snapshot, over = {}) {
  const chunks = over.chunks ?? [];
  return {
    mode: 'play',
    world: {
      visibleDecorations: over.visibleDecorations ?? (() => []),
      visibleTerrainChunks: over.visibleTerrainChunks ?? (() => chunks),
      npcSpawns: [],
    },
    dungeon: over.dungeon ?? null,
    sceneGeneration: () => 7,
    sceneSnapshot: () => snapshot,
    heroPose: () => ({ dir: 'down', time: snapshot.time, phase: 0, stride: 0, moving: false }),
    heroCell: () => 0,
    ...(over.monsterFrame === undefined ? {} : { monsterFrame: over.monsterFrame }),
    ...(over.mode === undefined ? {} : { mode: over.mode }),
  };
}

function stateOf(over = {}) {
  return {
    dir: 'down',
    moving: false,
    animT: 0,
    attackT: 0,
    castT: 0,
    hurtT: 0,
    flashT: 0,
    phase: 0,
    telegraph: false,
    ...over,
  };
}

export {
  animation,
  assets,
  scenes,
  TAU,
  SHEET,
  FIREBALL,
  FAKE_ASSETS,
  idOf,
  monster,
  playerAt,
  snapshotOf,
  queryOf,
  stateOf,
};
