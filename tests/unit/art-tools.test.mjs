import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkTownRoutes } from '../../tools/maps/town-routes.mjs';
import { makeBuf } from '../../scripts/pixel-buffer.mjs';
import { bakeFrame, editableMask } from '../../scripts/ai-art/actor-bake.mjs';

test('all scheduled NPCs can walk from their spawns through every stop in each town', () => {
  const rows = checkTownRoutes();
  assert.deepEqual(rows.filter((row) => row.blockedAt), []);
  for (const layout of ['base', 'streets', 'full']) {
    const town = rows.filter((row) => row.layout === layout);
    for (const [id, count] of Object.entries({ balo: 3, tom: 5, pip: 3, bain: 3 })) {
      const route = town.filter((row) => row.id === id);
      assert.equal(route.length, count);
      route.forEach(({ index, from }, i) => {
        assert.equal(index, i);
        if (i > 0) assert.deepEqual(from, route[i - 1].to);
      });
    }
  }
});

test('a shortcut through a storefront blocks a radius-four walker between open endpoints', () => {
  const rows = checkTownRoutes({ tom: { stops: [[166, 151], [166, 151]] } });
  for (const row of rows) {
    if (row.index === 1 || row.layout === 'base') {
      assert.equal(row.blockedAt, null);
      continue;
    }
    assert.deepEqual(row.from, { x: 2664, y: 2576 });
    assert.deepEqual(row.to, { x: 2664, y: 2424 });
    // At y=2564 the top sample is still on the open side of the tile boundary.
    assert.deepEqual(row.blockedAt, { x: 2664, y: 2563 });
  }
});

test('missing spawns and invalid waypoints cannot silently pass', () => {
  assert.throws(() => checkTownRoutes({ missing: { stops: [[0, 0]] } }), /Missing NPC spawn/);
  assert.throws(() => checkTownRoutes({ tom: { stops: [] } }), /Empty route/);
  assert.throws(() => checkTownRoutes({ tom: { stops: [[NaN, 0]] } }), /waypoint/);
});

test('the last cell pixel is editable but a patch extending one pixel beyond it is rejected', () => {
  const region = { x: 95, y: 95, width: 1, height: 1 };
  const definition = {
    frameId: 'uniform/up/walk/0',
    protectedHead: { x: 10, y: 4, width: 76, height: 40 },
    masks: { legs: region },
  };
  const input = {
    definition,
    image: makeBuf(96, 96),
    pose: { dir: 'up', time: 0, phase: 0, moving: false, stride: 0 },
    anchors: { cast: { x: 0, y: 95 } },
    patches: [
      { frameId: definition.frameId, part: 'legs', region, sourceId: 'edge' },
      { frameId: definition.frameId, part: 'legs', region: { ...region, width: 2 }, sourceId: 'wide' },
    ],
  };
  const pixel = makeBuf(1, 1);
  pixel.data.set([1, 2, 3, 4]);
  const sources = new Map([['edge', pixel], ['wide', makeBuf(2, 1)]]);
  const { frame, mask, output } = bakeFrame(input, sources);
  assert.deepEqual(frame.cast, input.anchors.cast);
  assert.deepEqual(frame.applied, ['edge']);
  assert.deepEqual(frame.rejected, ['wide']);
  assert.deepEqual(mask, editableMask(definition));
  assert.equal(mask.data.filter(Boolean).length, 4);
  assert.deepEqual(output.data.slice(-4), pixel.data);
  assert.throws(() => bakeFrame({ ...input, anchors: { cast: { x: 96, y: 0 } } }, sources), /attachment/);
  assert.throws(() => bakeFrame({ ...input, pose: { ...input.pose, dir: 'left' } }, sources), /view/);
});
