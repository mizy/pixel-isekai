import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './load.mjs';
import { survey, changes } from '../../tools/maps/audit.mjs';

const data = await load('data');
const { readMapPlan, chapterOnePlan: plan, createWorldQuery, connectedTiles } = await load('world');
const at = (x, z) => z * data.MAP_TILES + x;
const build = features => readMapPlan({...plan, features});
const inspect = p => survey(createWorldQuery('full',p),p,data,connectedTiles);
const actual = inspect(plan);

test('第一章四门、锚点、实体和水妖战净空全部可达，无孤立格', () => {
  assert.ok(actual.spawn);
  assert.deepEqual(actual.report.errors, []);
  assert.deepEqual(actual.report.warnings, []);
  assert.equal(actual.report.accessible + actual.report.blocked, data.MAP_TILES ** 2);
  for (const [x,z] of [[128,161],[188,161],[159,131],[159,183]]) {
    assert.equal(actual.labels[at(x,z)],actual.spawn);
  }
  for (const [x,z] of [[128,158],[188,158],[155,131],[155,183]])
    assert.equal(actual.labels[at(x,z)],0);
});

test('月影湖、东西支流、灌溉渠与南部河网连通，山系有完整主脊', () => {
  const main = actual.wet[at(4,297)];
  assert.ok(main);
  for (const [x,z] of [[192,56],[118,16],[192,153],[192,181],[255,30],[379,318],[126,379]])
    assert.equal(actual.wet[at(x,z)],main);
  for (const f of plan.features.filter(f=>f.kind==='ridge')) {
    const group = actual.rock[at(...f.path[0])];
    assert.ok(group);
    for (const p of f.path) assert.equal(actual.rock[at(...p)],group,f.id);
  }
  const anchors=new Set(plan.features.filter(f=>f.kind==='ridge')
    .flatMap(f=>f.path.map(p=>actual.rock[at(...p)])));
  assert.equal(actual.report.ranges,anchors.size);
  const query=createWorldQuery();
  assert.ok(Object.isFrozen(query.buildings[0]));
  assert.ok(actual.report.patrols>0);
  assert.equal(query.reliefAt(data.MAP_TILES+118,5),0);
  assert.equal(query.reliefAt(-1,0),0);
});

test('候选隔离且可重放，差异覆盖庭院作物与通行格', () => {
  const replay=inspect(readMapPlan(JSON.parse(JSON.stringify(plan))));
  assert.equal(changes(actual,replay).some(Boolean),false);
  const gardens=inspect(build(plan.features.filter(f=>f.kind!=='garden')));
  assert.ok(changes(actual,gardens).some(Boolean));
  const original=inspect(build([]));
  assert.ok(original.report.isolated>0);
  assert.ok(changes(actual,original).some(Boolean));
  assert.equal(actual.report.isolated,0);
});

test('断开的支流、穿墙街巷、覆盖山脊的河道均定位到具体格子', () => {
  const features=[
    {id:'detached',kind:'river',radius:1,path:[[151,259],[152,259]]},
    {id:'wall',kind:'lane',radius:1,path:[[126,155],[130,155]]},
    {id:'cut',kind:'river',radius:1,path:[[107,8],[107,11]]},
  ];
  const {errors}=inspect(build([...plan.features,...features])).report;
  const found=(message)=>errors.find(e=>e.message.includes(message));
  assert.equal(found('未汇入月影河 · detached')?.x,151);
  assert.equal(found('轴线断开 · wall')?.x,128);
  assert.equal(found('轴线断开 · headwater')?.z,8);
});

test('拒绝越界、重复、非有限尺度、未知操作和错区候选', () => {
  const f=plan.features[0];
  assert.throws(()=>build([f,f]),/地图操作/);
  for (const invalid of [{path:[]},{path:[[384,1]]},{kind:'script'},{radius:NaN},{radius:41}])
    assert.throws(()=>build([{...f,...invalid}]));
  assert.throws(()=>readMapPlan({...plan,region:'other'}));
  assert.throws(()=>readMapPlan({...plan,schema:2}));
  assert.ok(Object.isFrozen(plan.features[0].path[0]));
});
