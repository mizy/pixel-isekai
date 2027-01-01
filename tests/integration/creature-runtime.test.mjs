import {creaturePacks,serveCreatures} from '../creature-assets.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadConfigFromFile, runnerImport } from 'vite';
import { FAKE_ASSETS, playerAt, monster, queryOf, snapshotOf } from './visual-fixtures.mjs';
import { validateCreature } from '../../scripts/art-factory/creatures.mjs';
import { digest } from '../../scripts/art-factory/checks.mjs';

const ports = (await runnerImport(resolve('tests/integration/creature-ports.ts'), { configFile: false }))
  .module;
// The Node runner does not inline the production Vite define for optional sheets.
const { config } = await loadConfigFromFile({ command: 'build', mode: 'production' });
const registry = creaturePacks();
test('every registered rig has a valid hierarchy and matches the staged texture bytes', () => {
  for (const [kind, entry] of Object.entries(registry)) {
    validateCreature(entry.rig);
    assert.equal(digest(readFileSync('public/assets/monsters/rigs/' + entry.file)), entry.hash, kind);
  }
});

async function load(t, bad, runtime = ports, entries = registry) {
  serveCreatures(t,entries);
  for (const [key, value] of Object.entries({
    __FIELD_BOSS_SHEETS__: JSON.parse(config.define.__FIELD_BOSS_SHEETS__),
    document: { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) },
    Image: function () {
      return {
        removeAttribute() {},
        set src(path) {
          this.url = path;
          if (path.endsWith('dawn-hero.webp')) return this.onerror();
          if (path.includes('/rigs/')) {
            const bytes = readFileSync('public/assets/monsters/rigs/' + path.split('/').pop());
            this.naturalWidth = path.includes(bad) ? 1 : bytes.readUInt32BE(16);
            this.naturalHeight = bytes.readUInt32BE(20);
          }
          this.onload();
        },
      };
    },
  })) {
    const prev = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => (prev ? Object.defineProperty(globalThis, key, prev) : delete globalThis[key]));
  }
  return (await runtime.loadAssets()).sprites;
}
const frame = (m, sprites) =>
  ports
    .buildWorldSceneInput(queryOf(snapshotOf([m])), { ...FAKE_ASSETS, sprites })
    .sprites.filter((s) => s.id.startsWith('monster:1'));
test('GPU and Canvas use the same mirrored live parts at contact and the overlay never redraws them', async (t) => {
  const sprites = await load(t);
  for (const kind of ['cave_bat', 'cave_scorpion'])
    for (const dir of ['down', 'up', 'left', 'right']) {
      const m = monster(1, kind, {
        dir,
        attackT: 0.1,
        targetX: dir === 'left' ? 112 : dir === 'right' ? 148 : 130,
        targetY: dir === 'down' ? 158 : dir === 'up' ? 122 : 140,
      });
      const skin = ports.creatureSkin(sprites, kind);
      assert.ok(skin);
      assert.ok(Object.isFrozen(skin.rig.views.right[0]));
      const layers = ports.creatureLayers(skin.rig, ports.creaturePose(skin.rig, m, 2.5));
      const gpu = frame(m, sprites).sort((a, b) => (a.id < b.id ? -1 : 1));
      assert.equal(gpu.length, layers.length);
      const images = [];
      const ctx = { drawImage: (...args) => images.push(args) };
      for (const k of ['translate', 'rotate', 'scale', 'fillRect', 'save', 'restore']) ctx[k] = () => {};
      const opts = { camX: 0, camY: 0, time: 2.5 };
      ports.paintMonsterAction(ctx, null, m, opts);
      assert.equal(images.length, 0);
      ports.paintMonsterAction(ctx, sprites, m, opts);
      assert.equal(images.length, layers.length);
      layers.forEach((n, i) => {
        const p = gpu[i];
        assert.equal(p.texture.source, skin.image);
        assert.deepEqual(images[i].slice(0, 3), [skin.image, n.part.x, n.part.y]);
        assert.deepEqual(
          [p.x, p.y, p.rotation, p.mirrorX, p.sortY],
          [m.x + n.x, m.y + n.y, n.rotation, n.mirrorX, m.y],
        );
      });
    }
});
test('a truncated sheet falls back locally without disabling other rigs', async (t) => {
  const sprites = await load(t, 'cave_bat');
  assert.equal(ports.creatureSkin(sprites, 'cave_bat'), undefined);
  assert.equal(frame(monster(1, 'cave_bat'), sprites)[0].texture.source, sprites.cave_bat);
  assert.ok(frame(monster(1, 'cave_scorpion'), sprites).length > 1);
});
// Higher-rank actors share a base species. A new base rig must never replace
// their own rig or the legacy sheet they use until it becomes available.
for (const broken of [undefined, 'forest_wolf', 'slime', 'goblin', 'broken_thread_knight', 'bandit_leader']) {
  test('同屏普通怪、精英与首领按独立身份选图，Canvas 与 GPU 一致 · ' + (broken ?? '完整'), async (t) => {
    const sprites = await load(t, broken && '/rigs/' + broken + '-');
    const basic = ['forest_wolf', 'slime', 'goblin'];
    const roster = [
      ...basic.map(kind => [kind, {}, kind]),
      ['forest_wolf', { elite: true, name: '裂爪灰狼' }, 'rift_claw_wolf'],
      ['forest_wolf', { elite: true, name: '未登记精英' }, undefined],
      ['goblin', { elite: true, name: '山贼头目' }, 'bandit_leader'],
      ['goblin', { elite: true, name: '森林巨哥布林' }, 'forest_giant_goblin'],
      ['goblin', { elite: true, name: '残线守卫' }, 'valley_guard'],
      ['forest_wolf', { elite: true, wolfKing: true }, 'wolf_king', 'wolf_king'],
      ...['slime_king', 'moon_water_demon'].map(id => ['slime', { elite: true, fieldBoss: id }, id, id]),
      ...['stone_guardian', 'broken_thread_knight', 'faceless_puppet', 'chroma_devourer', 'unfinished_self']
        .map(id => ['goblin', { elite: true, fieldBoss: id }, id, id]),
    ].map(([kind, flags, identity, fallback = kind], i) => [
      monster(i + 1, kind, { ...flags, x: 50 + (i % 4) * 100, y: 50 + Math.floor(i / 4) * 60 }),
      identity, fallback,
    ]);
    const snapshot = snapshotOf(roster.map(([m]) => m));
    const gpu = ports.buildWorldSceneInput(queryOf(snapshot), { ...FAKE_ASSETS, sprites }).sprites;
    for (const [m, identity, fallback] of roster) {
      const id = 'monster:' + m.id;
      assert.equal(snapshot.actors.find(a => a.id === id).creature, identity);
      const skin = identity && ports.creatureSkin(sprites, identity);
      const registered = basic.includes(identity) || Object.hasOwn(registry, identity);
      assert.equal(!!skin, identity !== broken && registered, id);
      const image = skin ? skin.image : sprites[fallback];
      const expectedFile = skin ? 'rigs/' + registry[identity].file : fallback + '.png';
      assert.ok(image?.url.endsWith('/monsters/' + expectedFile), id);
      const parts = gpu.filter(p => p.id === id || p.id.startsWith(id + ':'));
      const layers = skin ? registry[identity].rig.views.down.filter(b => b.part).length : 1;
      assert.equal(parts.length, layers, id);
      assert.ok(parts.every(p => p.texture.source === image), id);
      const drawn = [];
      const ctx = { drawImage: img => drawn.push(img) };
      for (const k of ['translate', 'rotate', 'scale', 'fillRect', 'save', 'restore']) ctx[k] = () => {};
      ports.paintMonsterAction(ctx, sprites, m, { camX: 0, camY: 0, time: 2.5 });
      assert.equal(drawn.length, parts.length, id);
      assert.ok(drawn.every(src => src === image), id);
    }
  });
}

test('骑士第 57 步断刃与锁定直刺同向，左右镜像只做一次，握柄和收招不漂移', async (t) => {
  const sprites = await load(t);
  const skin = ports.creatureSkin(sprites, 'broken_thread_knight');
  assert.ok(skin);
  const rig = skin.rig;
  const close = (a, b) => assert.ok(Math.abs(a-b)<1e-9, a+' ≠ '+b);
  for (const [dx,dy] of [[0,80],[0,-80],[80,0],[-80,0],[37,-34],[-37,-34],[40,40],[-40,40],
    [32,40],[-32,40],[41,40],[-41,40],[40,-40],[-40,-40],[-80,-1],[-80,1]]) {
    const dir = Math.abs(dx)>Math.abs(dy) ? (dx<0?'left':'right') : dy<0?'up':'down';
    const m = monster(1,'goblin',{dir,elite:true,fieldBoss:'broken_thread_knight',
      targetX:130+dx,targetY:140+dy,attackT:.1});
    const pose = ports.creaturePose(rig,m,0);
    close(pose.frame,12);
    const gpu = frame(m,sprites);
    const layer = id => gpu.find(p => p.id.endsWith(':'+id));
    const blade = layer('blade'), hilt = layer('hilt'), hand = layer('RHand');
    const dist = Math.hypot(dx,dy);
    close(Math.sin(blade.rotation),dx/dist);
    close(-Math.cos(blade.rotation),dy/dist);
    close(Math.hypot(hilt.x-hand.x,hilt.y-hand.y),.05);
    close(Math.hypot(blade.x-hilt.x,blade.y-hilt.y),4.45);
    const angles = [];
    const ctx = { rotate: a => angles.push(a) };
    for (const k of ['translate','scale','drawImage','fillRect','save','restore']) ctx[k]=()=>{};
    ports.paintMonsterAction(ctx,sprites,m,{camX:0,camY:0,time:0});
    close(angles[gpu.indexOf(blade)],blade.rotation);
    for (const change of [{attackT:.4},{attackT:0,stunT:.35},{attackT:0,castT:.5}]) {
      const p = ports.creaturePose(rig,{...m,...change},0);
      // Windup shows the diagonal. The thrust uses the cardinal body and turns the hilt independently.
      const sector=Math.round(Math.atan2(Math.abs(dy),Math.abs(dx))*4/Math.PI);
      const diagonal=change.castT&&sector===1;
      const facing=diagonal?{dir:dx<0?'left':'right',diagonal:dy>0?'se':'ne'}:{dir};
      assert.deepEqual(ports.creatureLayers(rig,p),ports.creatureLayers(rig,{clip:p.clip,...facing,frame:p.frame}));
    }
  }
});

test('snapshot cache observes a new lock even at identical position and animation time', () => {
  const read = ports.createSnapshotReader(),
    m = monster(1, 'cave_scorpion', { targetX: 148, attackT: 0.1 });
  const source = {
    sceneId: 'world',
    tick: 1,
    time: 0,
    camera: { x: 0, y: 0 },
    viewport: { width: 480, height: 270 },
    player: playerAt(),
    npcs: [],
    monsters: [m],
    monsterId: () => 1,
    projectiles: [],
  };
  const first = read(source).actors[1];
  assert.equal(read(source).actors[1], first);
  m.targetX = 112;
  assert.equal(read(source).actors[1].lockX, -18);
  assert.equal(first.lockX, 18);
});

test('production snapshot and canvas share boss clocks, including unregistered optional clips and hammer fallback', async t => {
  // Use a separate Vite module graph and the existing test texture. Do not
  // expose a skin setter or register this timing probe in the game library.
  const entry = registry.broken_thread_knight;
  const rig = structuredClone(entry.rig);
  const add = (id, from) => rig.clips.push({ ...rig.clips.find(c => c.id === from), id });
  for (const id of ['ring_windup','phase2_windup','volley_windup']) add(id,'windup');
  for (const id of ['slam_attack','volley_attack','phase2_bow_attack','charge_attack','stagger']) add(id,'attack');
  add('echo','idle');
  const ids = ['goblin_king','stone_guardian','chroma_devourer','unfinished_self','faceless_puppet'];
  const entries = Object.fromEntries(ids.map(k => [k,{ ...entry,rig }]));
  const { module: runtime } = await runnerImport(resolve('tests/integration/creature-ports.ts'), {
    configFile:false,
    plugins:[{name:'clock-probe', enforce:'pre', load(id) {
      if(id.endsWith('/src/assets/atlases/creatures.json')) return JSON.stringify(entries);
    }}],
  });
  const sprites = await load(t, null, runtime, entries);
  const reader = runtime.createSnapshotReader();
  const king = monster(1,'goblin_king');
  const field = fieldBoss => monster(1,'goblin',{fieldBoss,elite:true});
  const statue=field('stone_guardian'), self=field('unfinished_self'), beast=field('chroma_devourer');
  const source = {
    sceneId:'world',tick:1,time:2.5,camera:{x:0,y:0},viewport:{width:480,height:270},
    player:playerAt(),npcs:[],monsterId:()=>1,projectiles:[],
  };
  let previous;
  for (const [m, changes, clip, frame] of [
    [king,{bossMove:'volley',bossTelegraph:.25},'volley_windup',8],
    [king,{bossTelegraph:.125},'volley_windup',12],
    [king,{bossTelegraph:0,bossMove:null,wildReaction:'volley_attack',reactionAge:.125},'volley_attack',8],
    [king,{wildReaction:undefined,reactionAge:undefined,bossSlamT:.125},'slam_attack',8],
    [king,{bossSlamT:0,bossChargeT:.105},'charge_attack',12],
    [statue,{castT:.5,targetX:statue.x+18,targetY:statue.y},'ring_windup',8],
    [statue,{targetX:statue.x+17.9},'windup',8],
    [self,{attackT:.1,bossPhase:1,imitation:'弓'},'attack',12],
    [self,{bossPhase:2},'phase2_bow_attack',12],
    [self,{imitation:'剑'},'attack',12],
    [beast,{bossPhase:2,castT:.5},'phase2_windup',8],
    [beast,{castT:0,wildReaction:'stagger',reactionAge:.5,stunT:.5},'stagger',8],
    [monster(1,'goblin'),{echo:true},'echo',null],
  ]) {
    for (const [key,value] of Object.entries(changes))
      Object.defineProperty(m,key,{configurable:true,enumerable:false,value});
    const snap=reader({...source,monsters:[m]}), actor=snap.actors[1];
    assert.notEqual(actor,previous);
    previous=actor;
    assert.equal(reader({...source,monsters:[m]}).actors[1], actor);
    const skin=runtime.creatureSkin(sprites,actor.creature);
    assert.ok(skin,actor.creature);
    const pose=runtime.creaturePose(skin.rig,m,source.time);
    assert.equal(pose.clip,clip);
    if(frame!=null)assert.ok(Math.abs(pose.frame-frame)<1e-6,clip+' frame '+pose.frame);
    const expected=runtime.creatureLayers(skin.rig,pose);
    const gpu=runtime.buildWorldSceneInput(queryOf(snap),{...FAKE_ASSETS,sprites}).sprites
      .filter(s=>s.id.startsWith('monster:1')).sort((a,b)=>a.id<b.id?-1:1);
    const angles=[], draws=[];
    const ctx={globalAlpha:1,rotate:r=>angles.push(r),drawImage:i=>draws.push(i)};
    for (const k of ['scale','translate','save','restore','fillRect']) ctx[k]=()=>{};
    const opts={camX:0,camY:0,time:source.time};
    runtime.paintMonsterAction(ctx,sprites,m,opts);
    assert.equal(gpu.length,expected.length);
    assert.equal(draws.length,expected.length);
    for(const [i,layer] of expected.entries()){
      assert.equal(draws[i],skin.image);
      assert.equal(gpu[i].texture.source,skin.image);
      assert.equal(angles[i],layer.rotation);
      assert.equal(gpu[i].rotation,layer.rotation);
      assert.equal(gpu[i].alpha??1,m.echo ? .48 : 1);
    }
  }
  const slam=monster(2,'goblin_king',{bossSlamT:.25});
  const opts={camX:0,camY:0,time:0};
  const ops=[];
  const canvas=new Proxy({globalAlpha:1},{get:(c,key)=>c[key]??(()=>ops.push(key))});
  runtime.paintMonsterAction(canvas,null,slam,opts,runtime.creatureSkin(sprites,'goblin_king'));
  assert.equal(ops.length,0,'GPU overlay cannot draw a second hammer');
  runtime.paintMonsterAction(canvas,null,slam,opts);
  assert.ok(ops.includes('fillRect'),'missing king layer preserves the original hammer');
});

test('登记图集按实际长度退场，缺少死亡动作时沿用原命中反馈', async t => {
  const sprites=await load(t);
  for(const [id,entry] of Object.entries(registry)){
    const clip=entry.rig.clips.find(c=>c.id==='death'&&!c.loop);
    const named={rift_claw_wolf:'裂爪灰狼',bandit_leader:'山贼头目',valley_guard:'残线守卫',forest_giant_goblin:'森林巨哥布林'};
    const field={stone_guardian:'goblin',broken_thread_knight:'goblin',slime_king:'slime',moon_water_demon:'slime',
      faceless_puppet:'goblin',chroma_devourer:'goblin',unfinished_self:'goblin'};
    const actor=monster(1,field[id]??(named[id]?(id==='rift_claw_wolf'?'forest_wolf':'goblin'):id==='wolf_king'?'forest_wolf':id),{
      ...(named[id]&&{elite:true,name:named[id]}),...(field[id]&&{fieldBoss:id}),wolfKing:id==='wolf_king',
    });
    const take=ports.departure(actor,ports.creatureSkin(sprites,id));
    if(!clip){ assert.equal(take,undefined,id);continue; }
    assert.equal(take.creature,id);
    const end=clip.frames/clip.fps;
    const start=ports.sampleDeparture(take,0),last=ports.sampleDeparture(take,end-1/clip.fps);
    assert.deepEqual([start.frame,start.alpha],[0,1]);
    assert.ok(last.frame>clip.frames-1.001&&last.alpha>0&&last.alpha<.1,id);
    assert.equal(ports.sampleDeparture(take,end),undefined);
    assert.equal(ports.sampleDeparture(take,-1),undefined);
  }
});

test('同帧退场的姿态独立于来源对象，主画布与深度渲染读取同一快照', async t=>{
  const sprites=await load(t);
  const fox=monster(1,'forest_wolf',{dir:'left'});
  const dead=monster(2,'goblin',{x:151,dir:'up'});
  const takes=[fox,dead].map(m=>ports.departure(m,ports.creatureSkin(sprites,m.kind)));
  const sample=time=>takes.map((take,id)=>({id,...ports.sampleDeparture(take,time)}));
  const early=sample(0);
  Object.assign(dead,{kind:'slime',dir:'right',x:111});
  const exits=sample(.5);
  assert.equal(early[1].frame,0);
  const late=exits[1];
  assert.deepEqual([late.creature,late.x,late.dir],['goblin',151,'up']);
  assert.ok(late.frame>0&&late.alpha>0&&late.alpha<1);
  assert.equal('hp' in late,false);
  const snapshot={...snapshotOf([]),exits};
  const gpu=ports.buildWorldSceneInput(queryOf(snapshot),{...FAKE_ASSETS,sprites}).sprites
    .filter(p=>p.id.startsWith('exit:'+late.id+':')).sort((a,b)=>a.id<b.id?-1:1);
  const drawn=[],stack=[];
  const ctx={globalAlpha:1,save(){stack.push(this.globalAlpha)},restore(){this.globalAlpha=stack.pop()},
    scale(){},translate(){},rotate(){},drawImage(...args){drawn.push([this.globalAlpha,...args])}};
  ports.paintDeparture(ctx,sprites,late);
  assert.equal(ctx.globalAlpha,1);
  assert.ok(gpu.length>1);
  assert.deepEqual(drawn.map(row=>row.slice(0,4)),gpu.map(p=>[p.alpha,p.texture.source,p.texture.frame.x,p.texture.frame.y]));
  assert.ok(gpu.every(p=>p.sortY===late.y&&!p.additive));
  assert.deepEqual(exits,sample(.5));
});

test('主画布和深度渲染按同一受击时钟逐层叠亮，退场不带亮层',async t=>{
  const sprites=await load(t);
  for(const flashT of [0,.08]){
    const m=monster(1,'goblin',{hurtT:.1,flashT});
    const parts=frame(m,sprites);
    const drawn=[],stack=[];
    const ctx={globalCompositeOperation:'source-over',globalAlpha:1,
      save(){stack.push([this.globalCompositeOperation,this.globalAlpha])},
      restore(){[this.globalCompositeOperation,this.globalAlpha]=stack.pop()},
      scale(){},translate(){},rotate(){},fillRect(){},drawImage(){drawn.push([this.globalCompositeOperation,this.globalAlpha])}};
    ports.paintMonsterAction(ctx,sprites,m,{time:0,camX:0,camY:0});
    assert.ok(parts.some(p=>p.additive)===!!flashT);
    assert.deepEqual(drawn,parts.map(p=>[p.additive?'lighter':'source-over',p.alpha??1]));
    assert.deepEqual([ctx.globalCompositeOperation,ctx.globalAlpha],['source-over',1]);
  }
});

test('正式索引只登记当前纹理，包缺失、错配或摘要过期时不加载其他版本',async t=>{
  const {readdirSync}=await import('node:fs');
  const {loadCreatureSheets,creatureSkin}=await import('./load.mjs').then(m=>m.load('assets'));
  const index=JSON.parse(readFileSync('src/assets/atlases/creatures.json'));
  assert.deepEqual(readdirSync('public/assets/monsters/rigs').filter(f=>/\.(png|webp)$/.test(f)).sort(),
    Object.values(index).map(e=>e.file).sort());
  for(const [id,{hash,file}] of Object.entries(registry))assert.deepEqual(index[id],{file,hash});
  const entries={};
  serveCreatures(t,entries);
  let calls=0;
  for(const pack of [null,registry.slime,{...registry.goblin,hash:'expired'}]){
    entries.goblin=pack;
    const loaded=await loadCreatureSheets('/assets/',async()=>{calls++;return null},'goblin');
    assert.equal(creatureSkin(loaded,'goblin'),undefined);
  }
  assert.equal(calls,0);
});
