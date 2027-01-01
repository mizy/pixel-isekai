import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ASSET_IDS,
  TEMPLATE_IDS,
  EMPTY_FEEDBACK_STATE,
  sampleBasicMotion,
  hitStopFor,
  resolveHit,
  sampleBladeTrail,
} from '../../tools/workbench/live/two-handed/index.mjs';

test('hit stop, one-shot hit resolution and blade trail from real motion', () => {
  assert.equal(hitStopFor(TEMPLATE_IDS.heavy, 'normal'), 65);
  assert.equal(hitStopFor(TEMPLATE_IDS.heavy, 'finisher'), 110);
  assert.equal(hitStopFor(TEMPLATE_IDS.heavy, 'charged'), 90);
  assert.equal(hitStopFor(TEMPLATE_IDS.wind, 'normal'), 45);
  assert.equal(hitStopFor(TEMPLATE_IDS.wind, 'finisher'), 85);
  assert.throws(() => hitStopFor('bad', 'normal'), RangeError);
  assert.throws(() => hitStopFor(TEMPLATE_IDS.heavy, 'mystery'), RangeError);

  const empty = resolveHit(EMPTY_FEEDBACK_STATE, {
    templateId: TEMPLATE_IDS.heavy,
    kind: 'finisher',
    attackId: 'a1',
    targetId: 't1',
    contact: false,
  });
  assert.equal(empty.applied, false);
  assert.equal(empty.hitStopMs, 0);
  const base = { templateId: TEMPLATE_IDS.heavy, kind: 'normal', attackId: 'swing1', targetId: 'dummy1', nowMs: 100 };
  const first = resolveHit(EMPTY_FEEDBACK_STATE, { ...base, contact: true, source: 'blade' });
  assert.equal(first.applied, true);
  assert.equal(first.hitStopMs, 65);
  const wave = resolveHit(first.state, { ...base, contact: true, source: 'shockwave' });
  assert.equal(wave.applied, false);
  assert.equal(wave.reason, 'duplicate');
  assert.equal(wave.hitStopMs, 0);
  const secondTarget = resolveHit(first.state, { ...base, targetId: 'dummy2', contact: true });
  assert.equal(secondTarget.applied, true);
  assert.equal(secondTarget.hitStopMs, 65);
  const finisher = resolveHit(first.state, { ...base, kind: 'finisher', targetId: 'dummy2', contact: true });
  assert.equal(finisher.hitStopMs, 110);
  const charged = resolveHit(EMPTY_FEEDBACK_STATE, { ...base, kind: 'charged', contact: true });
  assert.equal(charged.hitStopMs, 90);
  const wind = resolveHit(EMPTY_FEEDBACK_STATE, {
    ...base,
    templateId: TEMPLATE_IDS.wind,
    kind: 'finisher',
    contact: true,
  });
  assert.equal(wind.hitStopMs, 85);
  const off = resolveHit(EMPTY_FEEDBACK_STATE, {
    ...base,
    contact: true,
    effectsEnabled: false,
    soundEnabled: false,
    shakeEnabled: false,
  });
  assert.equal(off.applied, first.applied);
  assert.equal(off.hitStopMs, first.hitStopMs);
  assert.equal(off.events.sound, null);
  assert.equal(off.events.shake, 0);
  assert.equal(off.events.flash, 0);
  assert.ok(first.events.sound && first.events.shake > 0 && first.events.flash > 0);

  const frames = [];
  for (let i = 0; i < 8; i++) {
    frames.push(
      sampleBasicMotion({
        assetId: ASSET_IDS.dao,
        templateId: TEMPLATE_IDS.wind,
        action: 'turn',
        direction: 'e',
        phase: i / 8,
      }),
    );
  }
  const trail = sampleBladeTrail(frames, { segments: 3 });
  assert.equal(trail.length, 8);
  for (const point of trail[0].points) {
    const { root, tip } = trail[0];
    const cross = Math.abs((tip.x - root.x) * (point.y - root.y) - (tip.y - root.y) * (point.x - root.x));
    assert.ok(cross < 1e-6);
    assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y));
  }
  const sweep = Math.hypot(trail[7].tip.x - trail[0].tip.x, trail[7].tip.y - trail[0].tip.y);
  assert.ok(sweep > 1);
  assert.equal(sampleBladeTrail([], { segments: 3 }).length, 0);
  const idleFrames = [0, 1].map((i) =>
    sampleBasicMotion({ assetId: ASSET_IDS.dao, action: 'guard', direction: 'e', phase: i / 8 }),
  );
  const idleTrail = sampleBladeTrail(idleFrames);
  assert.equal(idleTrail.length, 2);
  const hold = Math.hypot(
    idleTrail[1].tip.x - idleTrail[0].tip.x,
    idleTrail[1].tip.y - idleTrail[0].tip.y,
  );
  assert.ok(sweep > hold);
});
