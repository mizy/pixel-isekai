// Offline ports only. No browser, save writes, global RNG or gameplay modifications.
import { runnerImport } from 'vite';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
async function load(file) {
  return (await runnerImport(resolve('src', file + '.ts'), { configFile: false })).module;
}
export const data = await load('data/index');
export const combat = await load('combat/index');
export const chars = await load('characters/index');
const { createCpuArena } = await load('memory/index');
const { defaultSave, normalizeSave } = await load('saves/index');
export const { createRelics } = await load('application/sessions/relics');
const { createInjuryAndLoot } = await load('application/sessions/injuryAndLoot');
const { SKILL_MAX_RANK, gainExperience, createProgression, planSkillUpgrade } = await load('progression/index');
export const { BOOTS_SPEED_BONUS } = await load('application/sessions/rules');
export const { createEquipment } = await load('equipment/index');
export const { createPlayerCreation, equipmentSpeed } = await load('application/sessions/playerCreation');
const { createPlayerActions } = await load('application/sessions/playerActions');
export const { createBattleControls } = await load('application/sessions/battleControls');
const { createAttackResolution } = await load('application/sessions/attackResolution');
const { createSkillPhases } = await load('application/sessions/skillPhases');
const noop = () => {};
const rng = { effects: () => 0.5, behavior: () => 0.5 };
const save = defaultSave();
export const restoreKit=kit=>normalizeSave({...save,equipment:{...save.equipment,kit}}).equipment.kit;
const cap = normalizeSave({
  ...save,
  player: { ...save.player, level: 1e6 },
  skills: { slash: 99, power: 99, rewrite: 99 },
});
export const levels = cap.player.level;
export const rank = SKILL_MAX_RANK;
for (const k of ['slash', 'power']) assert.equal(cap.skills[k], rank);
assert.equal(cap.skills.rewrite, 0);
assert.equal(cap.skillPoints, save.skillPoints + rank);
export const range = (n) => Array.from({ length: n + 1 }, (_, i) => i);
export const baseBuilds = data.WEAPONS.filter(w=>w.id===data.DEFAULT_WEAPON_ID||data.isForgeWeapon(w.id)).flatMap(({ id }) =>
  range(id === data.DEFAULT_WEAPON_ID ? 0 : data.MAX_REFINE).flatMap((refine) =>
    [undefined, ...(id === 'traveler_spear' ? data.SPEAR_ROLLS.map((r) => r.id) : [])].map((roll) => {
      const stats = data.resolveWeaponStats(id, { ...data.defaultWeaponLevels(), [id]: refine }, roll);
      return { key: [id, refine, roll].filter((v) => v !== undefined).join('/'), id, refine, roll, stats };
    }),
  ),
);
// Enumerate concrete results, not serial numbers: a different slot cannot change attributes.
export const forged = [...new Map(range(2399).map(i => {
  const traits = data.forgeTraits((i + 0.5) / 2400);
  return [[traits.attack, traits.haste, traits.critical].join('-'), traits];
})).entries()];
export const builds = [...baseBuilds, ...baseBuilds.flatMap(({id, refine}) => {
  if (id !== 'iron_sword' && id !== 'gale_dualblade') return [];
  return forged.map(([affix, traits]) => {
    const item = {id, serial:data.COPY_START, rank:refine, traits};
    const copies = {base:{iron_sword:0, gale_dualblade:0}, selected:item.serial, items:[item]};
    const stats = data.resolveWeaponStats(id, {...data.defaultWeaponLevels(), [id]:refine}, undefined, item);
    const label = stats.name + ' · ' + data.forgeQuality(traits) + ' ' + affix;
    return {id, refine, affix, copies, stats, label, key:[id,refine,affix].join('/')};
  });
})];
export function powerOf(build, level, slash, power, kit, growth) {
  return createPlayerActions({
    equipment: { sword: true, kit },
    player: { level, growth },
    skills: { slash, power },
  }).swordDamage(build.stats);
}
export const barrier = (rank, tone) => data.brushTiming(rank, tone).barrier;
export const enemy = (kind) =>
  chars.spawnMonster(
    rng,
    kind === 'wolfKing' ? 'forest_wolf' : kind,
    0,
    0,
    kind === 'goblin_king' ? 'boss' : 'normal',
    kind === 'wolfKing' ? { elite: true, wolfKing: true } : {},
  );
export const scenes = [
  ['close', 'goblin', 16],
  ['king', 'wolfKing', 16],
  ['outside', 'wolfKing', 60],
  ['far', 'wolfKing', 72],
  ['long', 'wolfKing', 90],
  ['boss', 'goblin_king', 48],
  ['rear', 'goblin', -32],
].map(([key, kind, x]) => ({ key, kind, x, hp: enemy(kind).hp }));

// Fixed spacing at impact. Replay actual session methods against one stationary target.
// Zero displacement models maintained separation, not a pathfinding or survival simulation.
export function replay(
  build,
  scene,
  {
    hz = 60,
    brush = -1,
    roll = 0.99,
    level = 1,
    slash = 0,
    power = 0,
    blocked = false,
    seconds = 0,
    relics = [],
    approach = false,
  } = {},
) {
  const arena = createCpuArena(8192);
  const motions = chars.createPlayerMotion(arena),
    cds = combat.createPlayerCooldowns(arena);
  const motion = motions.reset({ x: 0, y: 0 }),
    cooldowns = cds.reset(),
    actions = combat.createBattleActions();
  motion.face('right');
  if (brush >= 0) motion.barrier(barrier(0, data.BRUSH_SKILLS[brush]));
  const target = { ...enemy(scene.kind), x: scene.x };
  const player = {
    level,
    get attackCd() {
      return cooldowns.remaining('attack');
    },
  };
  for (const key of chars.PLAYER_MOTION_FIELDS) Object.defineProperty(player, key, { get: () => motion.read(key) });
  const session = {
    player,
    actions,
    motion,
    cooldowns,
    skills: { slash, power, rewrite: 0 },
    equipment: { sword: true },
    weaponDef: () => build.stats,
    activeMonsters: () => [target],
    aimVec: () => ({ x: 1, y: 0 }),
    activeCollision: () => ({ isSolidAt: () => blocked, moveWithCollision: noop }),
    rng: { ...rng, combat: typeof roll === 'function' ? roll : () => roll },
    audio: { play: noop },
    faceLock: noop,
    casting: { advance: noop },
    sceneGeneration: () => 1,
    updateAutoLock: noop,
    spawnSlashArc: noop,
    addShake: noop,
    burst: noop,
    addFloater: noop,
    particles: { setDetail: noop, spawn: noop },
    get jBuffered() {
      return actions.buffered;
    },
  };
  const controls = createBattleControls(session);
  Object.assign(session, createPlayerActions(session), {
    addHitstop: controls.addHitstop,
    monsterCenterY: controls.monsterCenterY,
  });
  const log = [];
  if (seconds) {
    session.pages = { relics: createRelics((id) => relics.includes(id), noop) };
    session.entities = {
      damageMonster: (_m, amount) => {
        log.push({ frame, amount });
        return true;
      },
    };
    target.hp = 1e9;
    session.projectiles = [];
  }
  const injury = seconds ? createInjuryAndLoot(session) : null;
  if (approach) {
    const space = {
      isSolidAt: () => blocked,
      moveWithCollision: (p, dx, dy) => {
        p.x += dx;
        p.y += dy;
      },
    };
    session.dungeon = { monsters: [target], data: space };
    Object.assign(session, {
      updateAutoLock: controls.updateAutoLock,
      aimVec: controls.aimVec,
      faceLock: controls.faceLock,
      activeCollision: () => space,
    });
    Object.defineProperties(session, {
      lockTarget: { get: () => actions.target },
      lockT: { get: () => actions.remaining },
    });
  }
  const attack = createAttackResolution(session);
  const { updateCombat } = createSkillPhases(session);
  const hits = [],
    dt = 1 / hz;
  let frame = 0,
    cycleStart = 0,
    prefix = 0;
  session.damageMonster = (_m, dmg, _source, options) => {
    if (_source === 'sword') Object.assign(hits.at(-1), { damage: dmg, crit: options.crit });
    return injury ? injury.damageMonster(_m, dmg, _source, options) : dmg;
  };
  session.applySwordHit = () => {
    hits.push({
      frame,
      distance: target.x - player.x,
      stage: player.attackStage,
      shield: player.barrierT > 0,
      damage: 0,
    });
    attack.applySwordHit();
  };
  const start = session.startSwing;
  let complete = false;
  session.startSwing = () => {
    if (player.comboNext === 0 && player.barrierT === 0) {
      if (hits.length > prefix) complete = true;
      else cycleStart = frame;
    }
    if (approach) motion.relocate({ x: 0, y: 0 });
    start();
  };
  try {
    let seenNeutral = brush < 0;
    session.startSwing();
    for (frame = 1; frame <= hz * (seconds || 15); frame++) {
      if (actions.freeze > 0) {
        actions.resume(dt);
        continue;
      }
      motion.advanceTimers(dt);
      cooldowns.advance(dt);
      actions.buffer(true);
      updateCombat(dt);
      if (seconds) {
        attack.updateProjectiles(dt);
        continue;
      }
      if (!seenNeutral) {
        complete = false;
        if (!player.barrierT && player.attackStage === 0 && player.attackElapsed === 0) {
          seenNeutral = true;
          prefix = hits.length;
          cycleStart = frame;
        }
      }
      if (complete) {
        assert.deepEqual(
          hits.slice(prefix).map((h) => h.stage),
          [0, 1, 2],
        );
        return { hits, prefix, cycleStart, period: frame - cycleStart, hz };
      }
    }
    if (seconds) return log;
    throw Error('No repeating combo: ' + build.key);
  } finally {
    injury?.resetDamageFeedback(false);
    actions.dispose();
    motions.dispose();
    cds.dispose();
  }
}

export function checkSave(build) {
  const { id, refine, roll } = build;
  const equipment = {
    ...save.equipment,
    sword: true,
    weapon: id,
    copies: build.copies,
    finds: roll ? { rolls: [roll], selected: roll } : undefined,
  };
  const safe = normalizeSave({ ...save, equipment, ownedWeapons: [id], levels: { [id]: refine } });
  assert.equal(safe.equipment.weapon, id);
  if (build.copies) assert.deepEqual(safe.equipment.copies, build.copies);
  const gear = createEquipment();
  gear.restore(safe);
  const restored = createPlayerCreation(gear.read()).weaponDef();
  assert.deepEqual(restored, build.stats, build.key);
  assert.equal(safe.levels[id] ?? 0, refine);
  assert.equal(safe.equipment.finds?.selected, roll);
}
export function levelBoundary() {
  const state = gainExperience({ level: 1, exp: 0, expNext: 40, maxHp: 60, maxMp: 30 }, 100000);
  const normalized = normalizeSave({ ...save, player: { ...save.player, ...state } });
  const progress = createProgression();
  progress.restore({ ...progress.read(), level: normalized.player.level, exp: normalized.player.exp });
  return [state.level, normalized.player.level, progress.read().level];
}

export function fire(x, level, fireRank, { roll = 1, blocked = false, hz = 60, staff = false, kit, growth } = {}) {
  const roster = combat.createProjectileRoster(createCpuArena(4096), 3),
    flight = combat.createFlight();
  const target = { ...enemy('wolfKing'), x };
  const player = { x: 0, y: 0, level, growth };
  const session = {
    player,
    equipment:{kit},
    skills: { fire: fireRank },
    rng: { ...rng, combat: () => roll },
    heroCastOrigin: () => player,
    aimVec: () => ({ x: 1, y: 0 }),
    activeMonsters: () => [target],
    activeCollision: () => ({ isSolidAt: () => blocked }),
    flight,
    get projectiles() {
      return flight.read();
    },
    entities: {
      canSpawnProjectiles: n => n <= 3,
      monsterId: () => 1,
      advanceProjectile: roster.advance,
      contactProjectile: roster.contact,
      spawnProjectiles: (n, make) => Array.from({ length: n }, (_, i) => roster.attach(make(i))),
    },
    particles: { sampleTrail: noop, setDetail: noop, cancelTrail: noop },
    audio: { play: noop },
    burst: noop,
  };
  let frame = 0,
    hit = null;
  session.combatEvents = {
    resolveFire: (_p, _m, _pos, amount, critical) => {
      hit = { frame, amount, critical };
    },
  };
  Object.assign(session, createPlayerActions(session));
  const attack = createAttackResolution(session);
  if (staff) session.pages = {relics: createRelics(id => id === 'staff', noop)};
  try {
    attack.castFireball();
    if (staff) return flight.read().map(p => p.dmg);
    while (flight.read().length && frame < hz * 3) {
      frame++;
      attack.updateProjectiles(1 / hz);
    }
    return hit;
  } finally {
    roster.releaseAll();
    flight.dispose();
  }
}

export function wardRanks(level) {
  const result = [0];
  let points = level - 1;
  while (points > 0) {
    const next = planSkillUpgrade('ward', {level}, result.at(-1), points, rank);
    if (next.kind !== 'upgrade') break;
    result.push(next.rank);
    points = next.points;
  }
  return result;
}

// A flat lane keeps reach and line of sight independent of ward.
export function kingLane(level, ward) {
  const arena = createCpuArena(8192);
  const roster = chars.createMonsterRoster(arena, 1);
  const wolf = roster.attach(enemy('wolfKing'));
  const commands = roster.actions(wolf);
  const motions = chars.createPlayerMotion(arena);
  const health = chars.createPlayerVitals(arena);
  const vitals = health.reset();
  vitals.restore(level, false, 9999, 0);
  const motion = motions.reset({x:32,y:0});
  const player = {level, get hp() { return vitals.read('hp'); }};
  for (const key of chars.PLAYER_MOTION_FIELDS) Object.defineProperty(player,key,{ get:()=>motion.read(key) });
  const lane = {moveWithCollision(p,x,y) { p.x += x; p.y += y; }};
  const injury = createInjuryAndLoot({
    mode:'play', skills:{ward}, player, motion, vitals, activeCollision:()=>lane,
    audio:{play:noop}, addFloater:noop, burst:noop,
  });
  return {
    wolf, player,
    step(dt) {
      motion.advanceProtection(dt);
      motion.advanceTimers(dt);
      roster.advanceTimers(wolf,dt,'world');
      const turn = chars.monsterTurn(wolf,player,dt,rng,()=>false);
      assert.ok(commands.worldTurn(turn,lane));
      if (turn.hit) injury.damagePlayer(wolf.dmg,wolf);
      return turn.hit;
    },
    shift(dy) { motion.displace(lane,0,dy); },
    dispose() {
      injury.resetDamageFeedback(false);
      roster.revokeActions();
      health.dispose();
      motions.dispose();
    },
  };
}
