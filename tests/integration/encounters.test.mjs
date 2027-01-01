import { bindFlight } from '../integration/test-flight.mjs';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { runnerImport } from 'vite';

const load = async path => (await runnerImport(resolve('src', path + '.ts'), { configFile: false })).module;
const { createDrops } = await load('loot/index');
const combat = await load('combat/index');
const { createMonsterRoster, spawnMonster, createPlayerMotion } = await load('characters/index');
const { createCpuArena } = await load('memory/index');
const { createBattleControls } = await load('application/sessions/battleControls');
const { createInjuryAndLoot } = await load('application/sessions/injuryAndLoot');
const { createSkillPhases } = await load('application/sessions/skillPhases');
const { createAttackResolution } = await load('application/sessions/attackResolution');
const { createDungeonEncounter } = await load('application/sessions/dungeonEncounter');
const noop = () => {};
const origin = Object.freeze({ x: 0, y: 10 });

test('lock respects facing, elite priority, retention, exact ranges and scene membership', () => {
  const rules = { range: 60, cancel: 80, hold: 1.25, switchWeight: 8 };
  const step = (list, current = null, remaining = 0) =>
    combat.stepLock(origin, [1, 0], list, m => m, current, remaining, 0.25, rules);
  const behind = { x: -16, centerY: 0 };
  const front = { x: 25, centerY: 0 };
  const elite = { x: 30, centerY: 0, elite: true };
  assert.deepEqual(step([]), { target: null, remaining: 0, acquired: false });
  assert.equal(step([behind, front]).target, front);
  assert.equal(step([behind, front, elite]).target, elite);
  assert.equal(step([behind, front, elite], behind).target, behind);
  const edge = { x: 60, centerY: 0 };
  assert.equal(step([edge]).target, edge);
  edge.x = 80;
  assert.deepEqual(step([edge, front], edge, 1), { target: edge, remaining: 0.75, acquired: false });
  assert.equal(step([edge], edge, 0.25).target, null);
  edge.x++;
  assert.equal(step([edge, front], edge, 1).target, front);
  assert.equal(step([behind], front, 1).target, behind);
  front.dead = true;
  assert.equal(step([front], front, 1).target, null);
});

test('controls turn toward a live lock and return to facing without replaying acquisition', () => {
  const sounds = [];
  const m = { x: 12, y: 8, dead: false };
  const s = { player: { ...origin, dir: 'down' }, monsters: [m], actions: combat.createBattleActions(), get lockT() { return this.actions.remaining; }, get lockTarget() { return this.actions.target; },
    audio: { play: sound => sounds.push(sound) } };
  s.world = {isSolidAt: () => false};
  s.pages = {blocked: () => false};
  s.motion = createPlayerMotion(createCpuArena(512)).reset(origin);
  Object.defineProperties(s.player, {
    dir: { get: () => s.motion.read('dir') },
    heading: { get: () => s.motion.read('heading') },
  });
  Object.assign(s, createBattleControls(s));
  assert.deepEqual(s.aimVec(), { x: 0, y: 1, hasTarget: false });
  s.updateAutoLock(0);
  s.updateAutoLock(0.01);
  s.faceLock();
  assert.equal(s.player.dir, 'right');
  assert.deepEqual(s.aimVec(), { x: 1, y: 0, hasTarget: true });
  assert.deepEqual(sounds, ['lock']);
  s.monsters = [];
  s.updateAutoLock(0);
  assert.deepEqual(s.aimVec(), { x: 1, y: 0, hasTarget: false });
  assert.equal(combat.lockDirection(origin, { x: 120, centerY: 0 }, 80), null);
  assert.equal(combat.lockAim(combat.lockDirection(origin, { x: 0, centerY: 0 }, 80), [0, 1]).hasTarget, false);
});

test('sword and area casts each settle duplicate live candidates once, ignoring dead entries', () => {
  const m = { x: 10, y: 8, dead: false };
  const hits = [];
  const s = {
    player: { ...origin, level: 1, attackStage: 2, attackElapsed: 0.2 }, actions: combat.createBattleActions(), get comboHits() { return this.actions.hits; }, skillRank: () => 1,
    activeCollision: () => ({isSolidAt: () => false}),
    activeMonsters: () => [m, m, { ...m, dead: true }], monsterCenterY: () => 0,
    weaponDef: () => ({ reach: 1, crit: 0, knockback: 1, comboScale: [1, 1, 1] }),
    aimVec: () => ({ x: 1, y: 0 }), particles: {setDetail: noop, spawn: noop}, rng: { effects: () => 0, combat: () => 0.079 }, swordDamage: () => 10,
    spawnSlashArc: noop, burst: noop, addHitstop: noop, addShake: noop, addFloater: noop,
    audio: { play: noop }, damageMonster: (...args) => hits.push(args),
  };
  createAttackResolution(s).applySwordHit();
  createSkillPhases(s).executeCrescent();
  assert.deepEqual(hits.map(([target, , source]) => [target, source]), [[m, 'sword'], [m, 'skill']]);
  assert.equal(hits[0][3].crit, true);
  assert.equal(hits[0][3].stun, 0.45);
  assert.equal(s.comboHits, 1);
  assert.equal(s.actions.swingContactAt, 0.2);
  s.actions.beginSwing();
  s.activeCollision = () => ({isSolidAt: x => x > 3 && x < 7});
  createAttackResolution(s).applySwordHit();
  createSkillPhases(s).executeCrescent();
  assert.equal(hits.length, 2, 'wall shields both attacks');
  assert.equal(s.comboHits, 1);
  assert.equal(s.actions.swingContactAt, null);
});

test('impact preserves immunity, normal knockback, stun and ward thresholds', () => {
  const target = Object.freeze({ x: 3, y: 14, role: 'normal', stunT: 1 });
  const impact = combat.monsterImpact(target, origin, 'skill', { kb: 20, stun: 0.5 }, false);
  assert.equal(Math.hypot(impact.displacement.dx, impact.displacement.dy), 20);
  assert.equal(impact.stunT, 1);
  assert.equal(impact.defeat, null);
  const boss = combat.monsterImpact({ ...target, role: 'boss', kind: 'goblin_king' },
    origin, 'fire', { crit: true, stun: 1 }, true);
  assert.deepEqual([boss.displacement, boss.stunT, boss.defeat], [null, null, 'boss']);
  const hurt = level => combat.playerImpact({ ...origin, level }, 2, target, { lethal: false });
  assert.equal(hurt(1).timers.invulnT, 0);
  assert.equal(hurt(2).timers.invulnT, 0);
  assert.equal(Math.hypot(hurt(2).displacement.dx, hurt(2).displacement.dy), 9);
  assert.equal(combat.barrierImpact(1).invulnT, 1);
});

test('a lethal fire hit commits defeat and loot before one compatible event, rejecting retries', () => {
  const roster = createMonsterRoster(createCpuArena(4096), 2);
  let drops = 0;
  const rng = { behavior: () => 0, effects: () => 0, dropPhase: () => 0, loot: () => { drops++; return 0; } };
  const m = roster.attach({ ...spawnMonster(rng, 'slime', 10, 8, 'normal'), hp: 5 });
  const rewards = [];
  const s = {
    player: origin, entities: { damageMonster: roster.damage, defeatMonster: roster.defeat },
    rng, audio: { play: noop }, addFloater: noop, spawnSlashArc: noop, burst: noop,
    activeCollision: () => ({ moveWithCollision: noop }), gainExp: n => rewards.push(n),
    grantReward: noop, drops: createDrops(), get pickups() { return this.drops.read(); }, story: { recordKill: () => false }, quests: { defeat: noop },
  };
  Object.assign(s, createInjuryAndLoot(s));
  const owner = combat.createCombat({
    identify: () => 7, tick: () => 4, damage: (target, amount) => s.damageMonster(target, amount, 'fire'),
  });
  const events = [];
  const record = event => events.push([event.targetId, event.damage, m.dead, rewards.length, drops]);
  owner.events.onHit(record);
  owner.events.onFireHit(record);
  const fire = shot => owner.resolveFire(shot, m, origin, 5);
  const shot = {};
  assert.equal(fire(shot), true);
  assert.ok(drops > 0);
  const initial = drops;
  assert.equal(fire(shot), false);
  assert.equal(fire({}), false);
  s.killMonster(m);
  assert.deepEqual(events, [[7, 5, true, 1, initial]]);
  assert.deepEqual(rewards, [m.exp]);
  assert.equal(drops, initial);
  owner.destroy();
  roster.releaseAll();
});

function encounter(overrides = {}) {
  const calls = [];
  const boss = { x: 100, y: 100, hp: 100, maxHp: 100, bossPhase: 1, speed: 44,
    bossActive: true, attackCd: 0, animT: 0, dmg: 16, ...overrides };
  const roster = createMonsterRoster(createCpuArena(256), 1);
  roster.attach(boss);
  const s = {
    dungeon: { boss, monsters: [boss], data: { rooms: [{}, {}, { x: 0 }], width: 500, height: 500,
      bossSpawn: { x: 100, y: 100 }, moveWithCollision: noop } },
    player: { x: 170, y: 100 }, audio: { play: noop }, addFloater: noop, burst: noop,
    damagePlayer: amount => calls.push(amount), projectiles: [], entities: { projectile: shot => shot, monsterActions: roster.actions },
    rng: { behavior: () => { calls.push('behavior'); return 0.5; },
      combat: () => { calls.push('combat'); return 0; } },
    createMonster: (kind, x, y, role) => ({ kind, x, y, role }),
  };
  bindFlight(s);
  Object.assign(s, createDungeonEncounter(s));
  return { s, boss, calls, roster };
}

test('boss activation is strict, phases are inclusive and a shift interrupts windup once', () => {
  const { s, boss, calls, roster } = encounter({ bossActive: false, hp: 66, bossMove: 'slam', bossTelegraph: 0.1 });
  const update = busy => s.updateBoss(boss, 0.1, busy);
  s.player.x = 16;
  update(false);
  s.player.x = 440;
  update(false);
  s.player.x = 120;
  update(true);
  assert.equal(boss.bossActive, false);
  update(false);
  assert.deepEqual([boss.bossPhase, boss.bossActT, boss.bossMove, boss.bossTelegraph], [2, 0.9, null, 0]);
  assert.equal(s.dungeon.monsters.length, 3);
  roster.damage(boss, boss.hp - 33.01);
  update(true);
  assert.equal(boss.bossPhase, 2);
  roster.damage(boss, boss.hp - 33);
  update(true);
  update(true);
  assert.equal(boss.bossPhase, 3);
  assert.equal(s.dungeon.monsters.length, 4);
  assert.deepEqual(calls, ['behavior', 'behavior', 16, 'behavior']);
  assert.equal(combat.nextBossPhase(1, 0.2), 2);
  assert.equal(combat.nextBossPhase(1, 0.66001), 1);
});

test('move priority, reach and random thresholds retain strict edges', () => {
  const { boss } = encounter();
  const act = (phase, distance, roll) => combat.bossAction({ ...boss, bossPhase: phase },
    { x: boss.x + distance, y: boss.y }, 1, roll);
  assert.equal(act(3, 53, 0).move.bossMove, 'slam');
  assert.equal(act(3, 54, 0).move.bossMove, 'volley');
  assert.equal(act(3, 64, 0.45).move.bossMove, 'charge');
  assert.equal(act(3, 64, 0.72).dx, 56);
  assert.equal(act(1, 91, 0.54).move.bossActT, 1.3);
  assert.equal(act(1, 92, 0).kind, 'walk');
  assert.equal(act(1, 30, null).attack.damage, 16);
  assert.equal(combat.bossMoveEffect('slam', 2, origin, { x: 48, y: 10 }).damage, null);
  assert.equal(combat.bossMoveEffect('slam', 3, origin, { x: 48, y: 10 }).damage, 18);
  assert.equal(combat.bossMoveEffect('summon', 3, origin, origin), null);
});

test('charge locks direction once, hits once while busy and advances through the last frame', () => {
  const { s, boss, calls } = encounter({ bossPhase: 3 });
  s.updateBoss(boss, 0.1, false);
  assert.equal(boss.bossMove, 'charge');
  s.updateBoss(boss, 0.45, true);
  assert.equal(boss.bossChargeT, 0.42);
  for (let i = 0; i < 5; i++) s.updateBoss(boss, 0.1, true);
  assert.equal(boss.x, 195);
  assert.equal(boss.bossActT, 0.7);
  assert.deepEqual(calls, ['behavior', 14]);
});

test('telegraph expiry fires one volley, no repeated or postmortem shots', () => {
  const { s, boss, calls, roster } = encounter({ bossPhase: 2, bossMove: 'volley', bossTelegraph: 0.5 });
  s.updateBoss(boss, 0.25, true);
  assert.equal(calls.length, 0);
  s.updateBoss(boss, 0.25, true);
  s.execBossMove(boss);
  roster.release(boss);
  boss.bossMove = 'volley';
  roster.attach(boss);
  assert.equal(roster.defeat(boss, true), true);
  s.execBossMove(boss);
  assert.deepEqual(calls, Array(8).fill('combat'));
  assert.equal(s.projectiles.length, 8);
  assert.deepEqual(s.projectiles[0], {
    x: 116, y: 84, vx: 98, vy: 0, life: 2.2, trail: 0, owner: 'enemy', kind: 'orb', dmg: 8,
  });
});

test('rewrite uses foot distance for stun and chest distance for enemy projectiles', () => {
  const point = x => ({ x, y: 10 });
  assert.equal(combat.rewriteImpact(origin, point(74), false, 1, 2.6), null);
  assert.deepEqual(combat.rewriteImpact(origin, point(73), false, 1, 2.6), { interrupt: false, stun: 2.6 });
  assert.equal(combat.rewriteImpact(origin, point(120), true, 1, 2.6), null);
  assert.deepEqual(combat.rewriteImpact(origin, point(119), true, 1, 2.6), { interrupt: true, stun: 1.1 });
  assert.equal(combat.rewriteClears(origin, { x: 0, y: -89 }, true), true);
  assert.equal(combat.rewriteClears(origin, { x: 90, y: 0 }, true), false);
  assert.equal(combat.rewriteClears(origin, origin, false), false);
});

test('dungeon melee cooldown advances during busy frames and requires aggro and vulnerability', () => {
  const enemy = Object.freeze({ ...origin, attackCd: 0.25, speed: 40, dmg: 8, aggroR: 60 });
  const turn = (x, dt, invulnT = 0, busy = false) =>
    combat.dungeonTurn(enemy, { x, y: 10, invulnT }, dt, busy);
  assert.deepEqual(turn(17, 0.25, 0, true), { kind: 'idle', attackCd: 0 });
  assert.equal(turn(17, 0.25, 1.5).kind, 'idle');
  assert.equal(turn(60, 0.25).kind, 'idle');
  assert.equal(turn(18, 0.25).dx, 10);
  assert.equal(turn(17, 0.24).attack, null);
  assert.deepEqual(turn(17, 0.25).attack, { duration: 0.4, damage: 8 });
  assert.equal(turn(17, 0.25).attackCd, 1.15);
});

test('long thrust reaches the target but existing wall collision still blocks it', async () => {
  const { WEAPON_BY_ID } = await load('data/index');
  const front = { x: 50, y: 8, dead: false }, side = { x: 15, y: 20, dead: false };
  const hits=[];
  const s = {
    player: { ...origin, level: 2, attackStage: 0, attackElapsed: 0.15 }, actions: combat.createBattleActions(),
    activeCollision: () => ({isSolidAt: x => x > 23 && x < 30}),
    activeMonsters: () => [front, side], monsterCenterY: m => m.y - 8,
    aimVec: () => ({x:1,y:0}), weaponDef: () => WEAPON_BY_ID.traveler_spear,
    particles: {setDetail: noop, spawn: noop}, rng: { effects: () => 0, combat: () => 1 }, swordDamage: () => 6,
    spawnSlashArc: noop, burst: noop, addHitstop: noop, addShake: noop, addFloater: noop,
    audio: { play: noop }, damageMonster: (...args) => { hits.push(args); return 1; },
  };
  const attacks = createAttackResolution(s);
  attacks.applySwordHit();
  assert.equal(hits.length, 0);
  s.activeCollision = () => ({isSolidAt: () => false});
  attacks.applySwordHit();
  assert.deepEqual(hits.map(a => a[0]), [front]);
});

test('改写屏障按命中帧与当前武器改变范围，仍受墙体、去重和段数限制', async () => {
  const { WEAPON_BY_ID, resolveWeaponStats, defaultWeaponLevels } = await load('data/index');
  const spear = resolveWeaponStats('traveler_spear', defaultWeaponLevels(), 'wind3');
  const blades = WEAPON_BY_ID.gale_dualblade;
  const front = { x: 24, y: 8 }, far = { x: 70, y: 8 }, rear = { x: -32, y: 8 };
  const side = { x: 38, y: 18 }, edge = { x: 88, y: 8 }, hits = [], arcs = [];
  let weapon = spear;
  const s = {
    player: { ...origin, attackStage: 0, attackElapsed: 0.2, barrierT: 1 },
    actions: combat.createBattleActions(),
    activeCollision: () => ({isSolidAt: () => false}),
    activeMonsters: () => [front, far, far, rear, side, edge, {...front, dead:true}],
    monsterCenterY: m => m.y - 8, weaponDef: () => weapon,
    aimVec: () => ({ x: 1, y: 0 }), rng: { combat: () => 1 }, swordDamage: () => 10,
    spawnSlashArc: (...args) => arcs.push(args), burst: noop, addHitstop: noop, addShake: noop,
    addFloater: noop, damageMonster: (m, dmg) => hits.push({m,dmg}),
  };
  const attack = createAttackResolution(s);
  const strike = (stage, shield) => {
    hits.length = 0;
    s.player.barrierT = shield;
    s.player.attackStage = stage;
    attack.applySwordHit();
    return hits.map(hit => hit.m);
  };
  assert.deepEqual(strike(0,0),[front]);
  const plain = hits[0].dmg;
  assert.deepEqual(strike(0,1),[front,far]);
  assert.equal(hits[0].dmg,plain);
  assert.equal(arcs.at(-1)[3],36*1.90+18);
  assert.deepEqual(strike(1,1),[front,far,edge]);
  assert.deepEqual(strike(2,1),[front,side]);
  assert.deepEqual(strike(0,combat.barrierImpact(0).barrierT),[front]);
  weapon = blades;
  assert.ok(!strike(0,1).includes(rear));
  assert.ok(!strike(1,1).includes(rear));
  assert.deepEqual(strike(2,1),[front,rear,side]);
  assert.equal(arcs.at(-1)[8],'ring');
  assert.deepEqual(strike(2,0),[front,side]);
  weapon = WEAPON_BY_ID.iron_sword;
  assert.deepEqual(strike(2,1),strike(2,0));
  s.activeCollision = () => ({isSolidAt:x=>x>40 || x < -20});
  weapon = blades;
  assert.deepEqual(strike(2,1),[front,side]);
  weapon = spear;
  assert.deepEqual(strike(0,1),[front]);
});

test('重砸公开半径与结算一致，纵向旧椭圆外仍可命中，圆周安全', () => {
  const boss = Object.freeze({ x: 128, y: 256 });
  for (const [phase, radius, damage] of [[1,48,15],[2,48,15],[3,54,18]]) {
    assert.equal(combat.bossSlamHitRadius(phase), radius);
    const hit = (dx,dy) => combat.bossMoveEffect('slam',phase,boss,{x:boss.x+dx,y:boss.y+dy}).damage;
    assert.equal(hit(0,40), damage);
    for (const [x,y] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      assert.equal(hit(x*(radius-0.001),y*(radius-0.001)), damage);
      assert.equal(hit(x*radius,y*radius), null);
      assert.equal(hit(x*(radius+0.001),y*(radius+0.001)), null);
    }
    assert.equal(hit(0.7*radius,0.7*radius), damage);
    assert.equal(hit(0.71*radius,0.71*radius), null);
  }
});

test('charge warning matches each production clock tick through recovery and never retargets', async () => {
  const { createClock } = await load('application/index');
  const { s, boss, calls } = encounter({ bossPhase: 3 });
  const clock = createClock();
  const tick = () => clock.advance(1 / 60, dt => {
    assert.equal(dt, 1 / 60);
    s.updateBoss(boss, dt, false);
  });
  tick();
  assert.equal(boss.bossMove, 'charge');
  assert.equal(boss.bossChargeX, 190);
  const { width, height } = s.dungeon.data;
  const preview = combat.bossChargePreview(boss, width, height);
  assert.equal(preview.radius, 23);
  assert.equal(preview.centers.length, 26);
  assert.equal(preview.extent, 106);
  assert.equal(boss.x, 100);
  // First contact only at the 26th center, past the nominal 0.42s endpoint.
  s.player.x = 205;
  s.player.y = 102;
  for (let i = 0; i < 30 && boss.bossTelegraph > 0; i++) tick();
  assert.equal(boss.bossChargeT, 0.42);
  assert.equal(boss.x, 100);
  for (const [i, center] of preview.centers.entries()) {
    tick();
    assert.deepEqual(center, { x: boss.x, y: boss.y });
    assert.equal(boss.bossChargeT > 0, i < 25);
    if (i < 25) assert.deepEqual(calls, ['behavior']);
  }
  assert.deepEqual(calls, ['behavior', 14]);
  assert.equal(boss.bossActT, 0.7);
  assert.ok(Math.abs(boss.x - (100 + 26 * 190 / 60)) < 1e-10);
});

test('locked diagonal charge slides along either wall, retains repeated corner samples and fits its extent', () => {
  for (const [x,y,vx,vy] of [[469,200,114,152],[41,50,-114,-152],[300,277,152,114],[455,260,152,114]]) {
    const origin = Object.freeze({ x, y, bossChargeX: vx, bossChargeY: vy });
    const { centers, radius, extent } = combat.bossChargePreview(origin, 512, 320);
    let a=x,b=y;
    for (const point of centers) {
      a = Math.max(34, Math.min(478, a + vx * (1 / 60)));
      b = Math.max(34, Math.min(286, b + vy * (1 / 60)));
      assert.deepEqual(point, {x:a, y:b});
      assert.ok(Math.max(Math.abs(a-x), Math.abs(b-y)) + radius <= extent);
    }
    assert.equal(centers.length, 26);
    if (x===41) assert.deepEqual(centers.slice(-2), [{x:34,y:34},{x:34,y:34}]);
    if (x===469) assert.ok(centers[5].x===478 && centers[5].y<centers[25].y);
  }
});

test('charge checks the moved center only, excludes the perimeter and suppresses second damage', () => {
  const b = { x:100, y:100, bossChargeT:0.42, bossChargeX:190, bossChargeY:0 };
  const { centers:[first], radius } = combat.bossChargePreview(b, 512, 320);
  const damage = (p, hit=false) =>
    combat.stepCharge({ ...b, bossHitPlayer:hit }, p, 512, 320, 1/60).damage;
  assert.equal(damage({x:78,y:100}), null);
  assert.equal(damage({x:first.x,y:first.y+radius-0.001}), 14);
  assert.equal(damage({x:first.x,y:first.y+radius}), null);
  assert.equal(damage({x:first.x,y:first.y+radius+0.001}), null);
  assert.equal(damage(first,true), null);
});

test('实战弓箭与火球按各自射程索敌，背向也转身，墙后与超距脱锁',()=>{
  let wall=false;
  const enemy={x:-168,y:8,dead:false};
  const s={player:{...origin,dir:'right'},monsters:[enemy],weaponDef:()=>({family:'bow'}),
    actions:combat.createBattleActions(),get lockT(){return this.actions.remaining},
    get lockTarget(){return this.actions.target},world:{isSolidAt:()=>wall},
    pages:{blocked:()=>false},audio:{play(){}}};
  Object.assign(s,createBattleControls(s));
  s.updateAutoLock(0);assert.equal(s.aimVec().x,-1);
  enemy.x=-169;s.updateAutoLock(.01);assert.equal(s.lockTarget,null);
  s.pendingSkill={id:'fire'};enemy.x=-235;s.updateAutoLock(.01);assert.equal(s.lockTarget,enemy);
  wall=true;s.updateAutoLock(.01);assert.equal(s.lockTarget,null);
  wall=false;enemy.x=-236;s.updateAutoLock(.01);assert.equal(s.lockTarget,null);
});
