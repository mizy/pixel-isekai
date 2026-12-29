import { isDeepStrictEqual } from 'node:util';
import { decode } from '../../tools/replay/decoder.mjs';
import { chars, data } from '../simulation/rules.mjs';

// Side attacks deliberately miss the locked center. Only the hero's stick
// changes between trials. Both files come straight from the fixed-step engine.
export function creatureDuels(simulator, item) {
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
  if (item.kind === 'ink_moth') {
    const center = play();
    const duel = play(wingInput(center));
    checkWingPair(center, duel);
    return { center, duel };
  }
  if (item.kind !== 'ruin_acolyte') return { duel: play() };
  const distance = Math.hypot(dx, dy);
  if (!distance) throw Error('Invalid acolyte lock');
  const center = play();
  const duel = play([
    [10, dy / distance, -dx / distance],
    [34, 0, 0],
  ]);
  checkShardPair(center, duel);
  return { center, duel };
}

const firstLock = (replay) => replay.events.find((e) => e.kind === 'lock' && e.actor === 1 && e.target === 0);

function wingInput(center) {
  const lock = firstLock(center);
  if (!lock) throw Error('Missing ink_moth lock');
  const [hero, moth] = decode(center).seek(lock.tick);
  const zone = data.wildZone(moth.kind, moth);
  if (zone.shape !== 'wings') throw Error('Expected locked wings');
  // The disks sit beside the body, not beside the target. Walk up the
  // safe axis to the valley fixture's 5 px gap, then strafe into one wing.
  const dx = moth.x - hero.x,
    dy = moth.y - hero.y,
    distance = Math.hypot(dx, dy);
  const sx = zone.centers[0].x - moth.x,
    sy = zone.centers[0].y - moth.y,
    spread = Math.hypot(sx, sy);
  const step = chars.playerStep(
    1,
    0,
    { sprint: true, boots: 0, stepBonus: 0, attacking: false },
    1 / center.hz,
  ).vx;
  const start = lock.tick + 4,
    turn = start + Math.round((distance - 5) / step);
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
      throw Error(kind === 'ruin_acolyte' ? 'Unsafe acolyte center' : 'Unsafe ink_moth center');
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
  return { control, moved, lock, hit };
}

export function checkWingPair(center, duel) {
  const { control, moved, lock, hit } = pairedTrial(center, duel, 'ink_moth');
  const [start, source] = control.seek(lock.tick);
  const zone = data.wildZone('ink_moth', source);
  if (source.targetX !== start.x || source.targetY !== start.y || data.wildContact(zone, start))
    throw Error('Invalid ink_moth lock');
  const commands = duel.events.filter((e) => e.kind === 'move' && e.actor === 0);
  const [approach, strafe, release] = commands;
  if (
    commands.length !== 3 ||
    approach.tick <= lock.tick ||
    strafe.tick <= approach.tick ||
    release.tick <= strafe.tick ||
    release.tick >= hit.tick ||
    !isDeepStrictEqual(
      commands.map((e) => [e.tick, ...e.value]),
      duel.spec.units[0].input,
    )
  )
    throw Error('Missing post-lock wing movement');
  for (let tick = 0; tick <= hit.tick; tick++) {
    const [, a] = control.seek(tick),
      [hero, b] = moved.seek(tick);
    if (center.frames[tick].clock !== tick || duel.frames[tick].clock !== tick)
      throw Error('Mismatched wing clock');
    if (
      (tick < approach.tick && (hero.x !== start.x || hero.y !== start.y)) ||
      a.x !== b.x ||
      a.y !== b.y ||
      a.dir !== b.dir ||
      a.targetX !== b.targetX ||
      a.targetY !== b.targetY ||
      a.castT !== b.castT ||
      a.attackT !== b.attackT
    )
      throw Error('Mismatched wing lock');
  }
  // The impact frame already includes knockback. Test the last settled feet
  // before the first strike changes to recovery on the production clock.
  const [feet, before] = moved.seek(hit.tick - 1);
  const [middle] = moved.seek(strafe.tick - 1);
  const [stopped] = moved.seek(release.tick);
  if (
    !(before.attackT > 0.1) ||
    moved.seek(hit.tick)[1].attackT !== 0.1 ||
    data.wildContact(zone, middle) ||
    !data.wildContact(zone, feet) ||
    feet.hp !== start.hp ||
    stopped.x !== feet.x ||
    stopped.y !== feet.y
  )
    throw Error('No hit in duel ink_moth');
}

export function checkShardPair(center, duel) {
  const { lock, hit } = pairedTrial(center, duel, 'ruin_acolyte');
  const launch = center.events.find((e) => e.kind === 'launch' && e.actor === 1 && e.value === 'shard');
  if (!launch || lock.tick >= 10 || launch.tick <= 34) throw Error('Missing locked shard volley');
  const shots = center.frames[launch.tick].shots;
  if (
    shots.length !== 2 ||
    shots.some((s) => s[2] !== 'shard' || s[3] !== 1) ||
    !isDeepStrictEqual(shots, duel.frames[launch.tick].shots)
  )
    throw Error('First locked shard trajectories differ');
  if (hit.tick <= launch.tick) throw Error('No hit in duel ruin_acolyte');
}
