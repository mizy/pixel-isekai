import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { runnerImport } from 'vite';

const load = async path => (await runnerImport(resolve(path), { configFile: false })).module;
const { createPlayerMotion, PLAYER_MOTION_FIELDS } = await load('src/characters/index.ts');
const { createCpuArena } = await load('src/memory/index.ts');
const combat = await load('src/combat/index.ts');
const { createSkillPhases } = await load('src/application/sessions/skillPhases.ts');

const origin = Object.freeze({ x: 0, y: 10 });
const aim = Object.freeze({ x: 1, y: 0 });
const monster = (x, kind = 'normal') => ({ x, centerY: 0, kind });

test('jump stops short of live targets, clamps travel and preserves fractional weapon rounding', () => {
  const power = Object.freeze({ rank: 2, level: 4, atkBonus: 2.5 });
  const plan = target => combat.planJumpSlash(origin, aim, target, power);
  assert.deepEqual(plan(monster(50)), {
    t: 0.2, total: 0.2, sx: 0, sy: 10, tx: 30, ty: 10, dmg: 20, radius: 44,
  });
  assert.equal(plan(monster(10)).tx, 0);
  assert.equal(plan(monster(120)).tx, 78);
  assert.equal(plan({ ...monster(10), dead: true }).tx, 78);
  assert.equal(plan(null).tx, 78);
  assert.equal(combat.jumpApproach(origin, origin).steps, 1);
  assert.equal(combat.planCrescent({ ...power, atkBonus: -100 }, 1).dmg, 1);
  assert.equal(combat.planStarlight(1, 4).charges, 1);
});

test('each area excludes the exact outer edge and dead targets, including bosses', () => {
  const center = { x: 0, y: 0 };
  for (const [area, normal, bossEdge] of [
    [{ kind: 'gust' }, 24, 34],
    [{ kind: 'jump_slash', radius: 40 }, 46, 58],
    [{ kind: 'starlight', radius: 57 }, 57, 73],
    [{ kind: 'crescent', radius: 62, aim }, 68, 80],
  ]) {
    for (const boss of [false, true]) {
      const edge = boss ? bossEdge : normal;
      const hit = (x, dead = false) => combat.inSkillArea(area, center, { x, centerY: 0, boss, dead });
      assert.equal(hit(edge - 0.01), true);
      assert.equal(hit(edge), false);
      assert.equal(hit(0, true), false);
    }
  }
  const crescent = { kind: 'crescent', radius: 62, aim };
  assert.equal(combat.inSkillArea(crescent, center, monster(-22)), false);
  assert.equal(combat.inSkillArea(crescent, center, monster(-21.99)), true);
  assert.equal(combat.inSkillArea(crescent, center, { x: -10, centerY: 30 }), true);
  assert.equal(combat.inSkillArea(crescent, center, { x: -12, centerY: 30 }), false);
});

function fixture(monsters = []) {
  const log = [];
  const record = name => (...args) => log.push([name, ...args]);
  const player = { ...origin, level: 4, invulnT: 0, attackT: 0, attackCd: 0, recoverT: 0 };
  const motion = createPlayerMotion(createCpuArena(512)).reset(origin);
  for (const key of PLAYER_MOTION_FIELDS) Object.defineProperty(player, key, {
    get: () => motion.read(key), set: value => motion.debugSet(key, value), enumerable: true,
  });
  const actions = combat.createBattleActions();
  const casting = combat.createCasting();
  const session = {
    sceneGeneration: () => 1,
    actions,
    get lockTarget() { return actions.target; },
    get jBuffered() { return actions.buffered; },
    get jump() { return actions.jump; },
    get dash() { return actions.dash; },
    casting, get pendingSkill() { return casting.read(); },
    motion, player, weaponDef: () => ({ atkBonus: 2, knockback: 1.5 }), skillRank: () => 2,
    aimVec: () => aim, monsterCenterY: m => m.centerY, activeMonsters: () => monsters,
    activeCollision: () => ({
      moveWithCollision(p, dx, dy, radius) {
        record('move')(dx, dy, radius);
        p.x += dx;
        p.y += dy;
      },
    }),
    audio: { play: record('sound') }, addFloater: record('floater'), damageMonster: record('damage'),
    spawnSlashArc: record('arc'), burst: record('burst'), addHitstop: record('stop'),
    addShake: record('shake'), addToast: record('toast'), updateAutoLock: record('lock'),
    equipment: { sword: true }, startSwing: record('swing'), applySwordHit: record('hit'),
    particles: { spawn: record('particle') }, rng: { effects: () => 1 },
  };
  Object.assign(session, createSkillPhases(session));
  return { session, player, log, names: () => log.map(([name]) => name) };
}

test('windup clears before execution, then jump lands against a wall in the same tick', () => {
  const near = monster(-49);
  const locked = monster(33);
  const active = [near, monster(51), monster(61, 'goblin_king'), locked];
  const { session, player, log, names } = fixture(active);
  const dead = { ...monster(4), dead: true };
  session.actions.lock(locked);
  session.casting.begin({ id: 'jump_slash', target: dead, t: 0.25, recover: 0.4 });
  session.executeSkill = (id, target) => {
    assert.equal(session.pendingSkill, null);
    assert.equal(id, 'jump_slash');
    assert.equal(target, dead);
    session.startJumpSlash(target);
    assert.equal(session.jump.tx, 13);
    active.pop(); // The locked enemy leaves before the landing.
    assert.equal(player.invulnT, 0);
    session.skillRank = () => 3;
  };
  session.activeCollision = () => ({
    moveWithCollision(p, dx, dy, radius) {
      assert.equal(session.jump, null);
      assert.equal(session.player.recoverT, 0.4);
      log.push(['move', dx, dy, radius]);
    },
  });
  session.updateCombat(0.05);
  assert.deepEqual(names(), ['lock']);
  session.updateCombat(0.2);
  assert.deepEqual(names(), [
    'lock', 'lock', 'sound', 'floater', 'move', 'move', 'move', 'damage', 'damage',
    'arc', 'burst', 'stop', 'shake', 'sound',
  ]);
  assert.deepEqual(log[4], ['move', 13 / 3, 0, 5]);
  assert.deepEqual(log[7], ['damage', near, 19, 'skill', { kb: 18, stun: 0.45, heavy: true, color: '#ffd27a' }]);
  assert.equal(log[8][1].x, 61);
  assert.deepEqual(log[10], ['burst', 0, 6, '#7fe7ff', 18]);
  assert.equal(player.recoverT, 0.16);
  session.landJumpSlash();
  assert.equal(log.length, 14);
});

test('gust deduplicates contacts and moves the full final frame before expiring', () => {
  const first = monster(58);
  const last = monster(116);
  const { session, player, log, names } = fixture([first, first, last]);
  player.invulnT = 1;
  player.attackT = 0.5;
  const samples = [1, 0.6, 0.5, 0.5];
  session.rng.effects = () => samples.shift();
  session.startGust();
  assert.equal(player.invulnT, 1);
  assert.equal(player.attackT, 0);
  session.updateCombat(0.1);
  assert.ok(session.actions.hasContact(first));
  session.updateCombat(0.1);
  assert.equal(player.x, 116);
  assert.equal(session.dash, null);
  assert.deepEqual(names(), ['sound', 'lock', 'move', 'damage', 'burst', 'lock', 'move', 'damage', 'burst', 'particle']);
  assert.deepEqual(log[7], ['damage', last, 10, 'skill', { kb: 5, color: '#a6ffd0' }]);
  assert.equal(log[9][1].x, 116);
  assert.equal(samples.length, 0);
});

test('shield and crescent apply distinct impact and feedback to live targets', () => {
  const front = monster(30);
  const { session, player, log } = fixture([{ ...monster(5), dead: true }, front, monster(-30)]);
  session.executeStarlight();
  assert.equal(player.starlightCharges, 2);
  assert.equal(player.starlightT, 6.6);
  assert.deepEqual(log[0], ['damage', front, 13, 'skill', { kb: 14, stun: 0.35, color: '#9be6ff' }]);
  assert.match(log.at(-2)[1], /震退 2 个目标/);
  log.length = 0;
  session.executeCrescent();
  assert.deepEqual(log[0], ['damage', front, 22, 'skill', { kb: 24, stun: 0.5, heavy: true, color: '#bfe9ff' }]);
  assert.equal(log[1][0], 'arc');
  assert.deepEqual(log.at(-2), ['sound', 'heavy']);
  log.length = 0;
  session.activeMonsters = () => [monster(-30)];
  session.aimVec = () => ({ x: 0.6, y: 0.8 });
  session.executeCrescent();
  assert.deepEqual(log[1], ['burst', 28 * 0.6, 24 * 0.8, '#dff6ff', 6]);
  assert.deepEqual(log.filter(([key]) => key === 'sound'), [['sound', 'swing3']]);
});

test('hit and cancel thresholds are inclusive, with a single hit before buffered swing', () => {
  const swing = { elapsed: 0.25, hitAt: 0.25, hitDone: false };
  assert.equal(combat.swordHitDue(swing), true);
  const chain = (changes, stage = 0, contactAt = 0.25) => combat.canChainSwing({
    active: true, swing: { ...swing, ...changes }, stage, contactAt, grace: 0.125,
  });
  assert.equal(chain({ elapsed: 1 }), false);
  assert.equal(chain({ hitDone: true, elapsed: 0.374 }), false);
  assert.equal(chain({ hitDone: true, elapsed: 0.375 }), true);
  assert.equal(chain({ hitDone: true, elapsed: 1 }, 0, null), false);
  assert.equal(chain({ hitDone: true, elapsed: 1 }, 2), false);
  assert.equal(chain({ hitDone: true, elapsed: 0.5 }, 1, 0.4), false);
  assert.equal(chain({ hitDone: true, elapsed: 0.525 }, 1, 0.4), true);
  const { session, player, names, log } = fixture();
  session.weaponDef = () => null;
  session.applySwordHit = () => { log.push(['hit']); session.actions.hit(player.attackElapsed); };
  session.actions.buffer(true);
  Object.assign(player, { attackT: 1, attackElapsed: 0, attackStage: 0, attackHitAt: 0.25, attackHitDone: false });
  session.updateCombat(0.125);
  assert.equal(player.attackHitDone, false);
  session.updateCombat(0.5);
  assert.deepEqual(names(), ['lock', 'lock', 'hit']);
  assert.equal(session.jBuffered, true);
  session.updateCombat(0.1);
  assert.deepEqual(names(), ['lock', 'lock', 'hit', 'lock', 'swing']);
  assert.equal(session.jBuffered, false);
  session.updateCombat(0.1);
  assert.equal(names().filter(name => name === 'hit').length, 1);
});

test('buffered whiff and confirmed finisher retain full duration before the next swing', () => {
  for (const stage of [0, 2]) {
    const { session, player, log, names } = fixture();
    session.weaponDef = () => null;
    session.actions.beginSwing();
    session.applySwordHit = () => {
      log.push(['hit']);
      if (stage === 2) session.actions.hit(player.attackElapsed);
    };
    Object.assign(player, { attackT: 0.5, attackElapsed: 0, attackStage: stage, attackHitAt: 0.1, attackHitDone: false });
    session.actions.buffer(true);
    const tick = dt => { session.motion.advanceTimers(dt); session.updateCombat(dt); };
    tick(0.1);
    tick(0.15);
    assert.equal(names().includes('swing'), false);
    assert.equal(session.jBuffered, true);
    tick(0.24);
    assert.equal(names().includes('swing'), false);
    tick(0.02);
    assert.equal(names().filter(n => n === 'swing').length, 1);
    assert.equal(session.jBuffered, false);
    session.actions.beginSwing();
    assert.equal(session.actions.swingContactAt, null);
  }
});

test('idle buffer survives cooldown, recovery, pending cast and missing sword', () => {
  const { session, player, names } = fixture();
  session.actions.buffer(true);
  player.attackCd = 0.1;
  session.updateCombat(0);
  player.attackCd = 0;
  player.recoverT = 0.1;
  session.updateCombat(0);
  player.recoverT = 0;
  session.casting.begin({ t: 1 });
  session.updateCombat(0);
  session.casting.cancel();
  session.equipment.sword = false;
  session.updateCombat(0);
  assert.equal(session.jBuffered, true);
  session.equipment.sword = true;
  session.updateCombat(0);
  assert.deepEqual(names(), ['lock', 'lock', 'lock', 'lock', 'lock', 'swing']);
  assert.equal(session.jBuffered, false);
});

test('冰环按落点检墙、边界外无伤、重复对象只一次、各类首领免冻', () => {
  const enemy = { x:47.99, y:10 };
  const bosses = [{kind:'goblin_king'}, {wolfKing:true}, {fieldBoss:'slime_king'}].map(b=>({...b,x:20,y:10}));
  const { session, log } = fixture([enemy, enemy, {x:48,y:10}, {x:-12,y:10}, {...enemy,dead:true}, ...bosses]);
  session.activeCollision = () => ({isSolidAt:x=>x < -5});
  session.suppressImpacts = true;
  session.executeFrost();
  assert.deepEqual(log.map(([,m,dmg,source,o])=>[m,dmg,source,o.stun,o.kb]),[
    [enemy,9,'ice',1.6,0], ...bosses.map(m=>[m,9,'ice',0,0]),
  ]);
});

test('跳斩分步推进，空中不结算，落地只打一次，取消后不补位', () => {
  const target=monster(78);
  const {session,player,names}=fixture([target,target]);
  session.startJumpSlash(target);
  let previous=0;
  for(let i=0;i<16 && session.jump;i++){
    session.updateCombat(1/60);
    assert.ok(player.x>=previous && player.x-previous<8);
    if(i===5) assert.ok(Math.abs(player.x-29)<1e-6);
    if(session.jump) assert.ok(!names().includes('damage'));
    previous=player.x;
  }
  assert.equal(player.x,58);
  session.updateCombat(1/60);
  assert.equal(names().filter(n=>n==='damage').length,1);
  session.startJumpSlash(null);
  session.updateCombat(0.06);
  const mid=player.x;
  session.cancelJump();
  session.updateCombat(0.3);
  assert.equal(player.x,mid);
  assert.equal(names().filter(n=>n==='damage').length,1);
});

test('防围攻按目标独立，星辉余韵三级 21 帧到期，清场释放来源',()=>{
  const a=combat.createBattleActions(), b=combat.createBattleActions(), source={}, other={}, token={};
  assert.equal(a.firstContact(token),true);
  assert.equal(a.firstContact(token),false);
  assert.equal(b.firstContact(token),true);
  a.injuredBy(source,3);
  for(let i=0;i<20;i++)a.advanceProtection(1/60);
  assert.ok(a.crowdProtected(other) && !b.crowdProtected(other));
  a.advanceProtection(1/60);
  assert.equal(a.crowdProtected(other),false);
  a.injuredBy(source,3);
  a.dispose();
  assert.equal(a.crowdProtected(other),false);
  assert.equal(a.firstContact({}),false);
});

test('空跳最后一帧补攻击只走剩余行程，不会瞬移整段',()=>{
  const {session,player}=fixture();
  session.activeCollision=()=>({
    isSolidAt:()=>false,
    moveWithCollision(p,dx,dy){p.x+=dx;p.y+=dy;},
  });
  assert.ok(session.startJump());
  session.updateCombat(combat.JUMP_SECONDS - 0.01);
  assert.ok(session.armJumpAttack());
  session.updateCombat(1/60);
  assert.ok(player.x>0 && player.x<4);
  assert.equal(player.invulnT,0);
});

test('凌空箭雨后跳，命中前方落点，重复输入、墙壁、取消和重置均不重复结算',()=>{
  const front={...monster(138),y:10},rear={...monster(-16),y:10};
  for(const mode of ['clear','wall','cancel','reset']){
    const {session,player,log}=fixture([front,rear,front]);
    session.weaponDef=()=>({family:'bow',atkBonus:1});
    session.activeCollision=()=>({
      isSolidAt:x=>mode==='wall'&&x>56,
      moveWithCollision(p,dx,dy){p.x+=dx;p.y+=dy},
    });
    assert.ok(session.startJump());
    session.updateCombat(.17);
    assert.ok(session.armJumpAttack());
    assert.equal(session.armJumpAttack(),false);
    if(mode==='cancel')session.cancelJump();
    if(mode==='reset')session.actions.reset();
    for(let i=0;i<50;i++)session.updateCombat(1/60);
    assert.deepEqual(log.filter(([id])=>id==='damage').map(row=>row[1]),mode==='clear'?[front]:[]);
    if(mode==='clear'){
      assert.ok(player.x<0);
      const arc=log.find(row=>row[0]==='arc');
      assert.equal(arc.at(-1),'volley');
      assert.deepEqual(arc.slice(1,3),[front.x,front.y]);
    }
  }
});

test('箭雨遵守飞行时间和遮挡，落地只命中一次，离场清除',()=>{
  const target={...monster(72),y:10};
  for(const mode of ['clear','wall','reset']){
    const {session,log}=fixture([target,target]);
    session.activeCollision=()=>({isSolidAt:x=>mode==='wall'&&x>30});
    session.actions.launchRain({x:72,y:0,fromX:0,fromY:10,damage:19,radius:59},.18);
    session.updateCombat(.17);
    assert.equal(log.some(([id])=>id==='damage'),false);
    if(mode==='reset')session.actions.reset();
    session.updateCombat(.02);session.updateCombat(.1);
    assert.equal(log.filter(([id])=>id==='damage').length,mode==='clear'?1:0);
  }
});

test('贯星箭八向贯穿只结算一次，不命中侧后方或墙后目标',async()=>{
  const {createWeaponStrikes}=await load('src/application/sessions/attackResolution.ts');
  const {WEAPON_BY_ID}=await load('src/data/index.ts');
  for(let i=0;i<8;i++){
    const x=Math.cos(i*Math.PI/4),y=Math.sin(i*Math.PI/4);
    const at=(d,side=0)=>({x:x*d-y*side,y:10+y*d+x*side,centerY:y*d+x*side});
    const first=at(26),next=at(95);
    const {session,player,log}=fixture([first,first,next,at(60,31),at(-21),at(166)]);
    Object.assign(session,{
      aimVec:()=>({x,y}),weaponDef:()=>WEAPON_BY_ID.hunting_bow,
      activeCollision:()=>({isSolidAt:(a,b)=>a*x+(b-10)*y>120}),
      swordDamage:()=>18,rng:{combat:()=>.99},
    });
    player.attackStage=2;
    session.actions.holdAttack('hunting_bow',false,0);
    session.actions.advanceHold(1);
    session.actions.beginSwing();
    createWeaponStrikes(session).applySwordHit();
    assert.deepEqual(log.filter(([id])=>id==='damage').map(row=>row[1]),[first,next]);
  }
});
