import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load } from './load.mjs';
import { layout } from '../../tools/maps/layout.mjs';
import { read } from '../../tools/scenes/store.mjs';
import { buildKit } from '../../tools/scenes/kit.mjs';
const { joinSpaceEdges, createEntityFrame, compileDistrict, createWorldSpace, createSpaceStream, terrainMask } =
  await load('world');
const { TILE } = await load('data');
const assets = [];
await buildKit({}, new Map(), assets);
import { makeAsset } from '../../tools/scenes/art.mjs';
for (const { types } of read('tools/scenes/library.json').groups)
  for (const type of types) assets.push((await makeAsset(type, 1, 73)).record);
const request = read('tools/maps/kit-street.json');
const plans = layout(request, assets);
const sources = compileDistrict(plans);
const byId = (id) => sources.find((s) => s.plan.id === id);
const center = ([x, y]) => ({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE });

test('自由组合、跨空间关系、半径边界和确定性输出，不保留可写引用', () => {
  const home = { id: 'home', space: 'street', x: 63, y: 0, traits: { house: true } };
  const npc = {
    id: 'nico',
    space: 'garden',
    x: 63,
    y: 0,
    traits: { resident: true, garden: true },
    links: { home: 'home' },
  };
  const targets = Array.from({ length: 10000 }, (_, i) => ({
    id: 'm' + i,
    space: 'garden',
    x: 64 + i * 16,
    y: 0,
    traits: { threat: true },
  }));
  const input = [home, npc, ...targets];
  const frame = createEntityFrame(7, input);
  assert.deepEqual(
    frame.nearby('nico', 17, { threat: true }).map((o) => o.id),
    ['m0', 'm1'],
  );
  assert.deepEqual(frame.nearby('nico', 0, {}), []);
  assert.deepEqual(frame.select({ garden: true, resident: true }), [frame.get('nico')]);
  assert.deepEqual(frame.rows, createEntityFrame(7, input.reverse()).rows);
  npc.links.home = 'other';
  home.traits.house = false;
  assert.equal(frame.related('nico', 'home').traits.house, true);
  assert.throws(() => {
    frame.get('home').traits.house = false;
  });
  assert.throws(() => createEntityFrame(1, [npc]));
  assert.throws(() => createEntityFrame(1, [home, home]));
  assert.throws(() => createEntityFrame(1, [{ ...home, traits: { nested: {} } }]));
});

test('按游戏碰撞从街口步行至五户，跨桥，逐户进入后回到各自门前', async () => {
  const stream = createSpaceStream(async (id) => structuredClone(byId(id)), 2);
  let at = await stream.open('street');
  const [street] = sources;
  for (const gate of street.gates) {
    const { space } = at;
    const goal = center(gate.at);
    const road = space.move(at.point, 0, space.entry.y - at.point.y);
    const aligned = space.move(road, goal.x - road.x, 0);
    const door = space.move(aligned, 0, goal.y - aligned.y);
    assert.deepEqual(door, goal);
    const house = space.frame.get('street/' + gate.to);
    assert.equal(house.traits.enterable, true);
    assert.ok(space.paintOrder(house.y - 1).front.includes(house));
    assert.ok(space.paintOrder(house.y).behind.includes(house));
    assert.equal(await stream.cross(space, road), undefined);
    at = await stream.cross(space, door);
    assert.equal(at.space.id, gate.to);
    assert.equal(await stream.cross(space, door), undefined);
    assert.equal(at.space.move(at.point, 0, TILE).y < at.point.y + TILE, true);
    at = await stream.cross(at.space, at.point);
    assert.deepEqual(at.point, goal);
    assert.equal(await stream.cross(space, door), undefined);
    assert.equal(stream.cached().length, 2);
  }
  assert.ok(at.space.terrain(55, 25).water && at.space.terrain(55, 25).road);
  assert.equal(at.space.circleBlocked(...Object.values(center([55, 24])), 5), true);
  assert.equal(at.space.circleBlocked(...Object.values(center([55, 25])), 5), false);
  stream.dispose();
  assert.equal(stream.current(), undefined);
});

test('分区按需加载，取消、销毁、加载失败不覆盖当前空间', async () => {
  let release;
  const stream = createSpaceStream(async (id) => {
    if (id === 'bad') throw Error('bad');
    if (id === 'grain')
      await new Promise((resolve) => {
        release = resolve;
      });
    return byId(id);
  }, 1);
  await stream.open('street');
  await assert.rejects(stream.open('bad'));
  assert.equal(stream.current().id, 'street');
  const late = stream.open('grain');
  await stream.open('rosa');
  release();
  assert.equal(await late, undefined);
  assert.deepEqual(stream.cached(), ['rosa']);
  const pending = stream.open('grain');
  stream.dispose();
  release();
  assert.equal(await pending, undefined);
  assert.equal(await stream.open('street'), undefined);
  assert.deepEqual(stream.cached(), []);
});

test('拒绝错户、断流、孤立支路和不连续山体', () => {
  const bad = structuredClone(plans);
  bad[1].returnTo = bad[2].returnTo;
  assert.throws(() => compileDistrict(bad), /return/);
  const street = structuredClone(plans[0]);
  street.stream.splice(4, 1);
  assert.throws(() => createWorldSpace(street), /stream/);
  assert.equal(
    terrainMask(63, 0, (x, y) => x === 64 && y === 0),
    2,
  );
  const extended = {
    ...request,
    ranges: [['item-0', 'item-1', 'item-2', 'item-3']],
    paths: [
      [
        [75, 25],
        [75, 33],
      ],
    ],
  };
  assert.equal(layout(extended, assets)[0].rows[33][75], '=');
  assert.throws(
    () =>
      layout(
        {
          ...request,
          paths: [
            [
              [75, 32],
              [75, 33],
            ],
          ],
        },
        assets,
      ),
    /未连接/,
  );
  assert.throws(() => layout({ ...request, ranges: [['item-0', 'item-3']] }, assets), /断开/);
});

test('相邻野外分区保留道路、水道、山脊，拒绝接缝错位，反向穿越不串区', async () => {
  const zone = (id, x, mask) => ({
    plan: {
      id,
      w: 4,
      h: 4,
      rows: ['####', '====', '....', '####'],
      placed: [],
      start: [1, 1],
      stream: [{ x, y: 3, mask, bridge: false }],
    },
    gates: [],
  });
  const left = zone('a', 3, 6),
    right = zone('b', 0, 12);
  const pair = joinSpaceEdges(left, right, 'east');
  assert.equal(left.gates.length, 0);
  const stream = createSpaceStream(async (id) => pair.find((s) => s.plan.id === id), 1);
  const start = await stream.open('a');
  const next = await stream.cross(start.space, center([3, 1]));
  assert.equal(next.space.id, 'b');
  assert.deepEqual(next.point, center([0, 1]));
  assert.equal((await stream.cross(next.space, next.point)).space.id, 'a');
  stream.dispose();
  for (const change of [(p) => (p.rows[0] = '.###'), (p) => (p.rows[1] = '.==='), (p) => (p.stream = [])]) {
    const bad = structuredClone(right);
    change(bad.plan);
    assert.throws(() => joinSpaceEdges(left, bad, 'east'), /seam/);
  }
});

test('居民归属按房屋实例绑定，身份与职责不占用静态美术层', () => {
  const residents = [{ id: 'clerk', home: 'grain', work: 'guild' }];
  const [plan] = layout({ ...request, residents }, assets);
  const { frame, paintOrder } = createWorldSpace(plan);
  const id = 'street/resident/clerk';
  assert.equal(frame.related(id, 'home').id, 'street/grain');
  assert.equal(frame.related(id, 'work').id, 'street/guild');
  assert.equal(paintOrder(0).front.length, plan.placed.length);
  assert.throws(() => layout({ ...request, residents: [{ id: 'clerk', home: 'unknown' }] }, assets), /resident/);
  assert.throws(() => layout({ ...request, residents: [...residents, ...residents] }, assets), /entity/);
});
