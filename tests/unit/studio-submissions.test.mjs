import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { submissions, readCandidate } from '../../tools/workbench/submissions.mjs';
import { load } from '../../tools/workbench/frames.mjs';

test('候选仅开放清单内文件，隔离无效条目、重复版本、越界路径和软链接', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'studio-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const batch = join(dir, 'D02');
  mkdirSync(batch);
  writeFileSync(join(dir, 'outside.png'), 'outside');
  writeFileSync(join(batch, 'portrait.png'), 'art');
  symlinkSync('../outside.png', join(batch, 'link.png'));
  const good = {
    name: '罗兰',
    factory: 'actor',
    target: 'roland',
    kind: 'portrait',
    version: 'v1',
    image: 'portrait.png',
  };
  writeFileSync(
    join(batch, 'studio.json'),
    JSON.stringify([
      good,
      good,
      { ...good, version: 'v2', image: 'link.png' },
      { ...good, version: 'v3', image: '../outside.png' },
      { ...good, version: 'v4', image: 'absent.png' },
      { ...good, version: 'v5', factory: 'unknown' },
    ]),
  );
  const result = submissions(dir);
  assert.deepEqual(
    result.items.map((i) => i.run),
    ['candidate/D02/actor/roland/v1'],
  );
  assert.equal(result.errors.length, 5);
  assert.equal(result.files.size, 1);
  const path = result.items[0].preview.image;
  assert.equal(readCandidate(result.files, path).toString(), 'art');
  assert.equal(readCandidate(result.files, '/candidate/D02/studio.json'), undefined);
  rmSync(join(batch, 'portrait.png'));
  symlinkSync('../outside.png', join(batch, 'portrait.png'));
  assert.equal(readCandidate(result.files, path), undefined);
});

test('支线按阶段和事件推进，拒绝死路和无效跳转，完成后不重复触发', async () => {
  const { sideRoute } = await load('quests');
  const route = {
    minStage: 2,
    start: 'a',
    steps: [
      { id: 'a', text: '领取', next: { take: 'b' } },
      { id: 'b', text: '交付', next: { finish: 'c', retry: 'a' } },
      { id: 'c', text: '完成', next: {}, complete: true },
    ],
  };
  const run = sideRoute(route);
  assert.equal(run.advance('a', 'take', 1).accepted, false);
  assert.equal(run.advance('a', 'finish', 2).accepted, false);
  assert.equal(run.advance('a', 'take', 2).id, 'b');
  assert.equal(run.advance('b', 'finish', 2).completed, true);
  assert.equal(run.advance('c', 'finish', 2).completed, false);
  assert.throws(() => run.step('d'), /未知/);
  for (const next of [{ take: 'd' }, { take: 'c' }, { take: 'a', leave: 'b' }]) {
    const steps = structuredClone(route.steps);
    if (next.leave) steps[1].next = { again: 'b' };
    else steps[0].next = next;
    assert.throws(() => sideRoute({ ...route, steps }), /未知|不可达|无法完成/);
  }
});

test('斜向怪物按锁定攻击选骨架，传统图集保留原方向', async () => {
  const { sampleCreature, creaturePose } = await load('animation');
  const clip = { id: 'attack', frames: 3, fps: 8, loop: false, keys: [] };
  const joint = (x) => [{ id: 'body', parent: null, x, y: 0, angle: 0, z: 0 }];
  const views = { right: joint(2), up: joint(4), down: joint(5) };
  const rig = { density: 1, views, clips: [clip] };
  const actor = {
    kind: 'slime',
    dir: 'down',
    x: 0,
    y: 0,
    targetX: -10,
    targetY: 10,
    castT: 0,
    attackT: 0.1,
    hurtT: 0,
    animT: 0,
  };
  assert.equal(creaturePose(rig, actor, 0).dir, 'down');
  const eight = { ...rig, views: { ...views, se: joint(8), ne: joint(7) } };
  const pose = creaturePose(eight, actor, 0);
  assert.equal(pose.dir, 'left');
  assert.equal(pose.diagonal, 'se');
  assert.equal(Math.abs(sampleCreature(eight, pose)[0].x), 8);
  assert.equal(creaturePose(eight, { ...actor, targetY: -10 }, 0).diagonal, 'ne');
  assert.equal(creaturePose(eight, { ...actor, targetY: 1 }, 0).diagonal, undefined);
});

test('高清武器密度只影响贴图比例，握点剑尖及卸下后的原图保持一致', async (t) => {
  const [{ bindHero,bindResidentLibrary }, { articulateHumanoid }] = await Promise.all([
    load('assets'),
    load('animation'),
  ]);
  const old = globalThis.document;
  const ctx = new Proxy({}, { get: () => () => {} });
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  t.after(() => {
    if (old) globalThis.document = old;
    else delete globalThis.document;
  });
  const source = { width: 384, height: 384 };
  for (const cell of [2, 3]) {
    const skin = bindResidentLibrary(bindHero(source))[cell];
    const solve = (heldArt) =>
      articulateHumanoid(
        skin,
        { phase: 0, dir: 'right', weapon: 'iron_sword', stage: 0, strike: 0, heldArt },
        { x: 0, y: 0 },
        96,
      );
    const equip = (density) =>
      solve({
        density,
        source,
        part: {
          x: 0,
          y: 0,
          width: 12 * density,
          height: 54 * density,
          pivotX: 6 * density,
          pivotY: 46 * density,
          tipLength: 45 * density,
          u: 0,
          v: 0,
        },
      });
    const a = equip(1),
      b = equip(2);
    assert.deepEqual(a.nearHand, b.nearHand);
    assert.deepEqual(a.tip, b.tip);
    const blade = (rig) => rig.layers.find((l) => l.name === 'near-blade');
    assert.equal(blade(b).source, source);
    assert.equal(blade(a).scaleY, blade(b).scaleY * 2);
    assert.equal(blade(solve()).source, undefined);
  }
});

test('左斜向退场保留独立骨架与补偿键，缺少左图时只镜像一次',async()=>{
  const {departure,sampleDeparture,creatureLayers}=await load('animation');
  const joint=x=>[{id:'body',part:'body',parent:null,x,y:0,z:0,angle:0}];
  const clip={id:'death',frames:32,fps:30,loop:false,keys:[
    {frame:0,bone:'body',angle:0,x:2,y:0},
    {frame:0,bone:'body',view:'sw',angle:0,x:-4,y:0},
  ]};
  const rig={parts:{body:{}},views:{right:joint(5),se:joint(8),sw:joint(-11)},clips:[clip]};
  const monster={kind:'cave_bat',dir:'left',x:10,y:10};
  const take=departure(monster,{kind:'cave_bat',rig},'se');
  const pose=sampleDeparture(take,12/30);
  assert.equal(pose.alpha,1);
  assert.equal(creatureLayers(rig,pose)[0].x,-13);
  assert.equal(creatureLayers(rig,pose)[0].mirrorX,false);
  delete rig.views.sw;
  assert.equal(creatureLayers(rig,pose)[0].x,-10);
  assert.equal(creatureLayers(rig,pose)[0].mirrorX,true);
  assert.ok(sampleDeparture(take,31/30).alpha<.01);
  assert.equal(sampleDeparture(take,32/30),undefined);
  assert.equal(departure(monster),undefined);
});
