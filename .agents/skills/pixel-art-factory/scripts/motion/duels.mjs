import { isDeepStrictEqual } from 'node:util';
import { decode } from '../../../../../tools/replay/decoder.mjs';
import { chars, data } from '../../../../../scripts/simulation/rules.mjs';
import { bossDuel } from './boss-duels.mjs';

const pairs = Object.freeze({
  ruin_acolyte: checkShardPair,
  ink_moth: checkWingPair,
  hourglass: checkRingPair,
});

// Recipe rows use the simulator's stick format, relative to the first lock.
// A recipe may steer the hero, never move the lock or specify an outcome.
export function validateAfterLock(kind, input) {
  if (
    !Object.hasOwn(pairs, kind) ||
    !Array.isArray(input) ||
    input.length < 2 ||
    !input.every(
      (row, i) =>
        Array.isArray(row) &&
        row.length === 3 &&
        Number.isSafeInteger(row[0]) &&
        row[0] > (input[i - 1]?.[0] ?? 0) &&
        row.slice(1).every((n) => Number.isFinite(n) && Math.abs(n) <= 1) &&
        (row[1] === 0 && row[2] === 0) === (i === input.length - 1),
    )
  )
    throw Error('Invalid duelAfterLock');
}

// These attacks deliberately miss the locked center. Only the hero's stick
// changes between trials. Both files come straight from the fixed-step engine.
export function creatureDuels(simulator, item) {
  if (item.duelAfterLock !== undefined) validateAfterLock(item.kind, item.duelAfterLock);
  const boss = bossDuel(simulator, item);
  if (boss) return { duel: boss };
  const [dx, dy] = item.duelOffset ?? [-18, 0];
  const play = (input) =>
    simulator.run(
      {
        seed: 13,
        map: 'open',
        seconds: 5,
        units: [
          { type: 'hero', team: 'A', ai: 'dummy', at: [236 + dx, 150 + dy], ...(input && { input }) },
          { type: item.simulationType, team: 'B', at: [236, 150] },
        ],
      },
      { replay: true },
    ).replay;
  const { kind, duelAfterLock } = item;
  if (!Object.hasOwn(pairs, kind)) return { duel: play() };
  const center = play();
  const lock = firstLock(center);
  if (!lock) throw Error('No hit in duel ' + kind + ' (missing lock)');
  const input = duelAfterLock
    ? duelAfterLock.map(([delay, x, y]) => [lock.tick + delay, x, y])
    : defaultInput(center, lock, kind);
  if (input.at(-1)[0] >= center.frames.length) throw Error('Movement outside duel clock');
  const duel = play(input);
  pairs[kind](center, duel);
  return { center, duel };
}

const firstLock = (replay) => replay.events.find((e) => e.kind === 'lock' && e.actor === 1 && e.target === 0);

function defaultInput(center, lock, kind) {
  const [hero, enemy] = decode(center).seek(lock.tick);
  const dx = enemy.x - hero.x,
    dy = enemy.y - hero.y,
    distance = Math.hypot(dx, dy);
  if (!distance) throw Error('Invalid duel lock');
  if (kind === 'ruin_acolyte')
    return [
      [10, -dy / distance, dx / distance],
      [34, 0, 0],
    ];
  const zone = data.wildZone(kind, enemy);
  const step = chars.playerStep(
    1,
    0,
    { sprint: true, boots: 0, stepBonus: 0, attacking: false },
    1 / center.hz,
  ).vx;
  const start = lock.tick + 4;
  if (zone.shape === 'ring') {
    // The ring is centered on the locked feet. Aim halfway across its band.
    const steps = Math.round((zone.inner + zone.radius) / 2 / step);
    return [
      [start, dy / distance, -dx / distance],
      [start + steps, 0, 0],
    ];
  }
  if (zone.shape !== 'wings') throw Error('Expected locked wings');
  // The disks sit beside the body, not beside the target. Walk up the
  // safe axis to the valley fixture's 5 px gap, then strafe into one wing.
  const sx = zone.centers[0].x - enemy.x,
    sy = zone.centers[0].y - enemy.y,
    spread = Math.hypot(sx, sy);
  const turn = start + Math.round((distance - 5) / step);
  return [
    [start, dx / distance, dy / distance],
    [turn, sx / spread, sy / spread],
    [turn + Math.round(spread / step), 0, 0],
  ];
}

function pairedTrial(center, duel, kind) {
  const control = decode(center),
    moved = decode(duel);
  const initial = control.seek(0);
  const [hero, enemy] = initial;
  const lock = firstLock(center);
  if (
    enemy.kind !== kind ||
    !lock ||
    !isDeepStrictEqual(lock, firstLock(duel)) ||
    center.frames.length !== 5 * center.hz + 1 ||
    duel.frames.length !== center.frames.length ||
    center.result.seed !== duel.result.seed ||
    !isDeepStrictEqual(initial, moved.seek(0))
  )
    throw Error('Mismatched paired duel ' + kind);
  for (let tick = 0; tick < center.frames.length; tick++) {
    const [a] = control.seek(tick);
    if (a.x !== hero.x || a.y !== hero.y || a.hp !== hero.hp)
      throw Error('Unsafe ' + (kind === 'ruin_acolyte' ? 'acolyte' : kind) + ' center');
  }
  const hit = duel.events.find((e) => e.kind === 'hit' && e.actor === 1 && e.target === 0);
  const next = center.events.find((e) => e.kind === 'lock' && e.actor === 1 && e.tick > lock.tick);
  if (
    !hit ||
    hit.tick <= lock.tick ||
    hit.tick >= (next?.tick ?? center.frames.length) ||
    !(hit.value > 0) ||
    moved.seek(hit.tick - 1)[0].hp - moved.seek(hit.tick)[0].hp !== hit.value
  )
    throw Error('No hit in duel ' + kind);
  const commands = duel.events.filter((e) => e.kind === 'move' && e.actor === 0);
  const release = commands.at(-1);
  const label = kind === 'ink_moth' ? 'wing' : kind;
  if (
    commands.length < 2 ||
    commands[0].tick <= lock.tick ||
    release.tick >= hit.tick ||
    release.value[0] !== 0 ||
    release.value[1] !== 0 ||
    !isDeepStrictEqual(
      commands.map((e) => [e.tick, ...e.value]),
      duel.spec.units[0].input,
    )
  )
    throw Error('Missing post-lock ' + label + ' movement');
  for (let tick = 0; tick <= hit.tick; tick++) {
    const [, a] = control.seek(tick),
      [player, b] = moved.seek(tick);
    if (center.frames[tick].clock !== tick || duel.frames[tick].clock !== tick)
      throw Error('Mismatched ' + label + ' clock');
    if (
      (tick < commands[0].tick && (player.x !== hero.x || player.y !== hero.y)) ||
      a.x !== b.x ||
      a.y !== b.y ||
      a.dir !== b.dir ||
      a.targetX !== b.targetX ||
      a.targetY !== b.targetY ||
      a.castT !== b.castT ||
      a.attackT !== b.attackT
    )
      throw Error('Mismatched ' + label + ' lock');
  }
  return { control, moved, lock, hit, commands, release };
}

function checkAreaPair(center, duel, kind) {
  const { control, moved, lock, hit, commands, release } = pairedTrial(center, duel, kind);
  const [start, source] = control.seek(lock.tick);
  const zone = data.wildZone(kind, source);
  if (source.targetX !== start.x || source.targetY !== start.y || data.wildContact(zone, start))
    throw Error('Invalid ' + kind + ' lock');
  if (kind === 'ink_moth') {
    if (
      zone.shape !== 'wings' ||
      commands.length !== 3 ||
      data.wildContact(zone, moved.seek(commands[1].tick - 1)[0])
    )
      throw Error('Missing post-lock wing approach');
  } else if (zone.shape !== 'ring' || zone.x !== start.x || zone.y !== start.y)
    throw Error('Invalid hourglass center');

  // The impact frame already includes knockback. Test the last settled feet
  // before the first strike changes to recovery on the production clock.
  const [feet, before] = moved.seek(hit.tick - 1);
  const [stopped] = moved.seek(release.tick);
  if (
    !(before.attackT > 0.1) ||
    moved.seek(hit.tick)[1].attackT !== 0.1 ||
    !data.wildContact(zone, feet) ||
    feet.hp !== start.hp ||
    stopped.x !== feet.x ||
    stopped.y !== feet.y
  )
    throw Error('No hit in duel ' + kind);
}

export function checkWingPair(center, duel) {
  checkAreaPair(center, duel, 'ink_moth');
}

export function checkRingPair(center, duel) {
  checkAreaPair(center, duel, 'hourglass');
}

export function checkShardPair(center, duel) {
  const { release, hit } = pairedTrial(center, duel, 'ruin_acolyte');
  const launch = center.events.find((e) => e.kind === 'launch' && e.actor === 1 && e.value === 'shard');
  if (!launch || launch.tick <= release.tick) throw Error('Missing locked shard volley');
  const shots = center.frames[launch.tick].shots;
  if (
    shots.length !== 2 ||
    shots.some((s) => s[2] !== 'shard' || s[3] !== 1) ||
    !isDeepStrictEqual(shots, duel.frames[launch.tick].shots)
  )
    throw Error('First locked shard trajectories differ');
  if (hit.tick <= launch.tick) throw Error('No hit in duel ruin_acolyte');
}
