import assert from 'node:assert/strict';

export function auditLocomotion({ locomotion, clips }, cast, types) {
  assert.deepEqual(Object.keys(locomotion).sort(), types.map((t) => t.id).sort());
  assert(!Object.keys(clips).some((key) => /-(idle|walk|run)$/.test(key)), '基础动作重复发布');
  return types.map(({ id, comparison }) => {
    const actor = comparison === 'hero' ? 'hero-four' : comparison;
    const { bones, motions, skins, slots } = locomotion[id];
    assert.equal(cast[actor].body, id, actor);
    assert.deepEqual(cast[actor].slots, slots, actor);
    let count = 0;
    for (const dir of ['down', 'se', 'right', 'ne', 'up']) {
      const rest = motions[dir + '-idle'][0].map((r) => r[0]).sort((a, b) => a - b);
      for (const key of ['body', 'head', 'nearArm', 'farArm', 'nearHand', 'farHand', 'nearShoe', 'farShoe'])
        assert(
          rest.some((i) => bones[i] === key),
          [id, dir, key].join('/'),
        );
      for (const [action, n] of Object.entries({ idle: 40, walk: 20, run: 14 })) {
        const frames = motions[dir + '-' + action];
        assert.equal(frames.length, n);
        for (const frame of frames) {
          assert.deepEqual(
            frame.map((r) => r[0]).sort((a, b) => a - b),
            rest,
            '骨点丢失或重复',
          );
          for (const row of frame) {
            assert(row.length === 7 && row.every(Number.isFinite));
            assert(
              skins.some((s) => s.tiles[row[0]]),
              '挂点缺少图块',
            );
          }
          count++;
        }
      }
    }
    return { body: id, actor, frames: count, skins: skins.length };
  });
}
