import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assets, FAKE_ASSETS, monster } from './visual-fixtures.mjs';

// Observe actual spans through the public drawing path, before occlusion.
function render(state = {}, time = 0) {
  const spans = [];
  const ctx = {
    save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, drawImage() {},
    fillRect(x, y, w, h) {
      spans.push({ color: this.fillStyle, x, y, w, h });
    },
  };
  const actor = monster(1, 'goblin_king', { x: 0, y: 0, ...state });
  assets.drawMonsterSprite(ctx, FAKE_ASSETS.sprites, actor, { time, camX: 0, camY: 0 });
  return spans;
}

function part(spans, color, w, h) {
  const span = spans.find(s => s.color === color && s.w === w && s.h === h);
  assert.ok(span, color);
  return span;
}

function delta(child, parent) {
  return [child.x - parent.x, child.y - parent.y];
}

function fists(spans) {
  const hands = spans.filter((s, i) => s.color === '#140f27' && s.w === 6 &&
    spans[i + 1]?.x === s.x - 1 && spans[i + 1]?.y === s.y + 1 &&
    spans[i + 2]?.color === '#d4812f' && spans[i + 3]?.color === '#f0c75a' && spans[i + 3]?.w === 4);
  assert.equal(hands.length, 2);
  return hands;
}

test('crown, head and cape travel with the cuirass while the boots stay planted', () => {
  const poses = [{}, { attackT: 0.3 }, { attackT: 0.2 }, { hurtT: 0.2 }];
  const centers = poses.map(state => {
    const spans = render(state);
    const torso = part(spans, '#34314e', 24, 18);
    const crown = spans.find(s => s.color === '#140f27' && s.w === 3 && s.y < -55);
    const jaw = part(spans, '#342038', 10, 1);
    assert.deepEqual(delta(crown, torso), [11, -30]);
    assert.deepEqual(delta(jaw, torso), [7, -7]);
    assert.deepEqual(delta(part(spans, '#621437', 24, 4), torso), [0, -1]);
    assert.deepEqual(bootTops(spans), [-8, -8]);
    return torso.x;
  });
  assert.equal(new Set(centers).size, poses.length);
});

function bootTops(spans) {
  return spans.filter(s => s.color === '#140f27' && s.w === 9 && s.h === 1 &&
    s.y >= -12 && s.y <= -6).map(s => s.y);
}

test('passing steps alternate the lifted boot without lifting the support boot', () => {
  const walk = i => bootTops(render({ moving: true, animT: (i + 0.5) / 8 }));
  assert.deepEqual(walk(1), [-8, -10]);
  assert.deepEqual(walk(3), [-10, -8]);
  assert.deepEqual(walk(0), [-10, -6]);
  assert.deepEqual(walk(2), [-6, -10]);
});

test('profile puts the free hand behind the cuirass and mirrors the whole chain', () => {
  const right = render({ dir: 'right', castT: 0.2 });
  const left = render({ dir: 'left', castT: 0.2 });
  const [free, armed] = fists(right);
  const body = part(right, '#34314e', 24, 18);
  assert.ok(right.indexOf(free) < right.indexOf(body) && right.indexOf(body) < right.indexOf(armed));
  assert.deepEqual(left, right.map(s => ({ ...s, x: -s.x - s.w })));
  for (const dir of ['up', 'down']) {
    const spans = render({ dir });
    const cape = part(spans, '#621437', 24, 4);
    const torso = part(spans, '#34314e', 24, 18);
    assert.equal(spans.indexOf(cape) > spans.indexOf(torso), dir === 'up');
  }
});

test('windup bends the elbow and warns on the hammer, impact reverses the shaft', () => {
  const warning = render({ bossTelegraph: 0.2 });
  const grip = fists(warning)[1];
  const elbow = part(warning, '#565778', 6, 3);
  assert.deepEqual(delta(elbow, grip), [2, 12]);
  const steel = part(warning, '#d0eaea', 1, 1);
  assert.deepEqual(delta(part(warning, '#ff364b', 10, 2), steel), [-4, 11]);
  assert.ok(steel.y < grip.y);
  const impact = render({ attackT: 0.2 });
  assert.ok(part(impact, '#d0eaea', 1, 1).y > fists(impact)[1].y);
  assert.ok(!impact.some(s => s.color === '#ff364b'));
  assert.ok(!render({ bossTelegraph: 0.2, flashT: 0.1 }).some(s => s.color === '#ff364b'));
});

test('spell center stays fixed to the free fist through all four stages', () => {
  const heights = [0.41, 0.3, 0.2, 0.05].map(castT => {
    const spans = render({ castT });
    const focus = part(spans, '#ffffff', 3, 3);
    assert.deepEqual(delta(focus, fists(spans)[0]), [0, -6]);
    return focus.y;
  });
  assert.equal(new Set(heights).size, 4);
  assert.ok(!render({ hurtT: 0.2 }).some(s => s.color === '#ff5fd2'));
});
