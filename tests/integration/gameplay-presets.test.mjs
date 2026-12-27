import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'vite';
import { load } from './load.mjs';

test('catalog graphs cannot modify awards or movement in another run', async t => {
  const data = await load('data');
  const world = await load('world');
  const seen = new Set();
  function visit(value, path) {
    if (!value || typeof value !== 'object' || seen.has(value)) return;
    seen.add(value);
    assert.equal(Object.isFrozen(value), true, path);
    for (const [k, child] of Object.entries(value)) visit(child, path + '.' + k);
  }
  for (const [key, value] of Object.entries(data)) visit(value, key);
  function run() {
    const owner = world.createOccupation();
    t.after(owner.dispose);
    owner.capture('camp', 24);
    return () => [world.strongholdIncome(owner.view.camp, 25).reward.coin, owner.view.camp.stability];
  }
  const first = run(), second = run(), expected = first();
  assert.ok(expected.every(n => n > 0));
  assert.equal(Reflect.set(data.YIELD_AMOUNT[1], 'coin', 777), false);
  assert.equal(Reflect.set(data.STABILITY_MAX, 1, 222), false);
  assert.equal(Reflect.set(data.DIR_VEC.left, 0, 9), false);
  assert.deepEqual(data.DIR_VEC.left, [-1, 0]);
  for (const read of [first, second, run()]) assert.deepEqual(read(), expected);
});

test('frozen roster refuses input accessors that can still change allegiance after freezing', async () => {
  const { createProjectileRoster } = await load('combat');
  const { createCpuArena } = await load('memory');
  const owner = createProjectileRoster(createCpuArena(4096), 2);
  const good = { x: 1, y: 2, vx: 2, vy: 0, life: 1, trail: 0, owner: 'player' };
  const bad = { ...good, get owner() { throw Error('getter should never run'); } };
  assert.throws(() => owner.attach(bad), /accessor/);
  assert.equal(owner.size(), 0);
  assert.equal(owner.attach(good).owner, 'player');
  owner.releaseAll();
});

async function measure(change){
 const server=await createServer({configFile:false,envFile:false,server:{middlewareMode:true,watch:null,hmr:false},optimizeDeps:{noDiscovery:true},plugins:change?[{
 name:'fixture-art-settings',enforce:'pre',
 load(id){
 if(!id.endsWith('/src/data/effects/presets.ts'))return null
 return `export * from './presets.ts?original'
 import {SPELL_EFFECTS as a} from './presets.ts?original'
 export const SPELL_EFFECTS={...a,fire:{...a.fire,charge:{...a.fire.charge,duration:0.24},flight:{...a.fire.flight,duration:0.1}}}`
 }
 }]:[]})
 try{
 const load=name=>server.ssrLoadModule('/src/'+name+'.ts')
 const {createAttackResolution}=await load('application/sessions/attackResolution')
 const {ACTIVE_SKILL_BY_ID,SPELL_EFFECTS}=await load('data/index')
 const {createFlight,createProjectileRoster,createCombat}=await load('combat/index')
 const {createCpuArena}=await load('memory/index')
 const roster=createProjectileRoster(createCpuArena(4096),16),flight=createFlight()
 const m={id:1,x:140,y:0,dead:false,kind:'slime',hp:80};let events=0
 const combat=createCombat({tick:()=>state.simTick,identify:x=>x.id,damage:(x,v)=>{x.hp-=v;return v}})
 combat.events.onHit(()=>events++)
 const state={simTick:0,player:{x:0,y:0},activeMonsters:()=>[m],lockTarget:null,aimVec:()=>({x:1,y:0}),rng:{combat:()=>.8},fireballDamage:()=>9,entities:{
 spawnProjectiles:(n,make)=>[roster.attach(make(0))],monsterId:x=>x.id,advanceProjectile:roster.advance,contactProjectile:roster.contact
 },get projectiles(){return flight.read()},flight,audio:{play(){}},activeCollision:()=>({isSolidAt:()=>false}),heroCastOrigin:()=>({x:0,y:0}),burst(){},combatEvents:combat}
 const attack=createAttackResolution(state)
 attack.castFireball()
 const info={presetCharge:SPELL_EFFECTS.fire.charge.duration,windup:ACTIVE_SKILL_BY_ID.fire.windup,life:state.projectiles[0].life}
 for(let i=1;i<=85&&state.projectiles.length;i++){state.simTick=i;attack.updateProjectiles(1/60)}
 return {...info,hp:m.hp,events,end:state.simTick}
 }finally{await server.close()}
}

test('altering only art timing does not move launch, retirement or the single hit', async () => {
  const normal = await measure(false);
  const changed = await measure(true);
  assert.notEqual(normal.presetCharge, changed.presetCharge);
  assert.deepEqual(normal, { presetCharge: 0.08, windup: 0.08, life: 1.15, hp: 71, events: 1, end: 33 });
  assert.deepEqual(changed, { ...normal, presetCharge: 0.24 });
});
