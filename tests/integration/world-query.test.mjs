import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './load.mjs';

const { createWorldQuery, createDungeonQuery } = await load('world');
const { PLACES, TILE, WORLD } = await load('data');
const center = (tile) => (tile + 0.5) * TILE;
const point = ({ tx, tz }) => ({ x: center(tx), y: center(tz) });

test('无 DOM 构建主世界，出生点、传送落点和交互范围来自实际布局', () => {
  assert.equal(typeof document, 'undefined');
  assert.equal(typeof Image, 'undefined');
  const world = createWorldQuery();
  assert.equal(world.width, WORLD);
  assert.equal(world.height, WORLD);
  assert.deepEqual(world.playerSpawn, point(PLACES.spawn));
  assert.deepEqual(world.portal, point(PLACES.portal));
  for (const { x, y } of [world.playerSpawn, world.portal]) {
    assert.equal(world.circleBlocked(x, y, 6), false);
  }
  const portal = world.objectInteractables.find(o => o.id === 'portal');
  const distance = Math.hypot(portal.x - world.portal.x, portal.y - world.portal.y);
  assert.ok(distance > 0 && distance < portal.r);
  const fountain = point(PLACES.fountain);
  assert.equal(world.isSolidAt(fountain.x, fountain.y), true);
  assert.equal(world.isSolidAt(-0.01, world.playerSpawn.y), true);
  assert.equal(world.isSolidAt(WORLD, world.playerSpawn.y), true);
  assert.equal(world.tileKindAt(-1, 0), 'void');
  assert.equal('solid' in world || 'miniCanvas' in world || 'moveWithCollision' in world, false);
  assert.throws(() => { world.playerSpawn.x = 0; }, TypeError);
  assert.throws(() => { portal.r = 0; }, TypeError);
});

test('北门与木桥均保留三格净宽，探针触及右边界即受阻', () => {
  const world = createWorldQuery();
  for (const row of [130, 131, 174]) {
    const y = center(row);
    for (const tx of [157, 158, 159, 160, 161]) {
      assert.equal(world.isSolidAt(center(tx), y), tx === 157 || tx === 161);
    }
    assert.equal(world.circleBlocked(center(159), y, 1.5 * TILE - 0.01), false);
    assert.equal(world.circleBlocked(center(159), y, 1.5 * TILE), true);
  }
  assert.equal(world.tileKindAt(158, 174), 'bridge');
  assert.equal(world.tileKindAt(157, 174), 'water');
});

test('基础城镇、街区与完整城墙的占地相互隔离', () => {
  const full = createWorldQuery();
  const streets = createWorldQuery('streets');
  const base = createWorldQuery('base');
  const occupied = (tx, tz) =>
    [base, streets, full].map(q => q.isSolidAt(center(tx), center(tz)));
  assert.deepEqual(occupied(142, 153), [false, true, true]);
  assert.deepEqual(occupied(142, 154), [false, false, false]);
  assert.deepEqual(occupied(137, 131), [false, false, true]);
  assert.deepEqual(occupied(157, 130), [false, true, true]);
  assert.deepEqual(occupied(159, 131), [false, false, false]);
});

test('地牢无画布查询入口、出口、王座和石廊凹角', () => {
  const dungeon = createDungeonQuery();
  assert.equal('staticCanvas' in dungeon || 'solid' in dungeon, false);
  for (const { x, y } of [dungeon.spawn, dungeon.exit, dungeon.bossSpawn]) {
    assert.equal(dungeon.circleBlocked(x, y, 6), false);
  }
  assert.equal(dungeon.roomAt(dungeon.spawn.x, dungeon.spawn.y), '入口大厅');
  assert.equal(dungeon.roomAt(dungeon.bossSpawn.x, dungeon.bossSpawn.y), '王座石室');
  assert.equal(dungeon.roomAt(center(12), center(10)), '石廊');
  assert.equal(dungeon.isSolidAt(center(12), center(10)), false);
  assert.equal(dungeon.isSolidAt(center(12), center(8)), true);
  // 只有右上角探针进入石墙，四条边的中点仍在通道或大厅内。
  const x = 11 * TILE - 4, y = 9 * TILE + 4;
  assert.equal(dungeon.circleBlocked(x, y, 4), false);
  assert.equal(dungeon.circleBlocked(x, y, 5), true);
  assert.equal(dungeon.isSolidAt(0, dungeon.height), true);
  assert.equal(dungeon.isSolidAt(dungeon.width, dungeon.spawn.y), true);
  assert.throws(() => { dungeon.rooms[0].name = ''; }, TypeError);
});

test('晨星镇四边逐格闭合，四扇三格城门与原道路相通，桥和水渠保留', () => {
  const world = createWorldQuery();
  const blocked = (x,z) => world.circleBlocked(center(x), center(z), 6);
  for (const z of [131,183]) for (let x=128;x<=188;x++) {
    const gate = x>=158 && x<=160;
    assert.equal(blocked(x,z),!gate, [x,z].join(','));
    if (gate) for (let dz=-2;dz<=2;dz++) assert.equal(blocked(x,z+dz),false);
  }
  for (const x of [128,188]) for (let z=131;z<=183;z++) {
    const gate = z>=160 && z<=162;
    assert.equal(blocked(x,z),!gate, [x,z].join(','));
    if (gate) for (let dx=-2;dx<=2;dx++) assert.equal(blocked(x+dx,z),false);
  }
  assert.equal(blocked(159,174),false);
  assert.equal(blocked(157,174),true);
  assert.equal(blocked(184,141),false);
});
