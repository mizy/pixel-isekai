import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ASSET_IDS,
  TEMPLATE_IDS,
  DIRECTIONS,
  ACTION_NAMES,
  sampleBasicMotion,
} from '../../tools/workbench/live/two-handed/index.mjs';

const close = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

function actorLift(basic) {
  return basic.jumpPhase === undefined ? 0 : Math.sin(Math.PI * basic.jumpPhase);
}

function weaponLift(basic) {
  return basic.jumpApex > 0 ? basic.root.rise / basic.jumpApex : 0;
}

function sample(assetId, templateId, direction, action, phase) {
  return sampleBasicMotion({
    assetId,
    templateId,
    action,
    direction,
    phase,
    characterHeight: 86,
  });
}

test('jump sequence is a single continuous arc shared by actor and weapon timing', () => {
  const assets = [ASSET_IDS.greatsword, ASSET_IDS.dao];
  const templates = [TEMPLATE_IDS.heavy, TEMPLATE_IDS.wind];
  for (const assetId of assets) {
    for (const templateId of templates) {
      for (const direction of DIRECTIONS) {
        for (const phase of [0, 0.25, 0.5, 0.75, 1]) {
          const start = sample(assetId, templateId, direction, 'jumpStart', phase);
          assert.equal(start.jumpPhase, 0);
          assert.equal(start.root.rise, 0);
          assert.equal(actorLift(start), 0);
          assert.equal(weaponLift(start), 0);

          const land = sample(assetId, templateId, direction, 'land', phase);
          assert.equal(land.jumpPhase, 1);
          assert.equal(land.root.rise, 0);
          assert.ok(close(actorLift(land), 0));
          assert.ok(close(weaponLift(land), 0));
        }

        const takeoffEnd = sample(assetId, templateId, direction, 'jumpStart', 1);
        const airborneStart = sample(assetId, templateId, direction, 'airborne', 0);
        assert.equal(takeoffEnd.jumpPhase, airborneStart.jumpPhase);
        assert.equal(takeoffEnd.root.rise, airborneStart.root.rise);
        assert.equal(actorLift(takeoffEnd), actorLift(airborneStart));
        assert.equal(weaponLift(takeoffEnd), weaponLift(airborneStart));

        const airborneEnd = sample(assetId, templateId, direction, 'airborne', 1);
        const landStart = sample(assetId, templateId, direction, 'land', 0);
        assert.equal(airborneEnd.jumpPhase, landStart.jumpPhase);
        assert.equal(airborneEnd.root.rise, landStart.root.rise);
        assert.equal(actorLift(airborneEnd), actorLift(landStart));
        assert.equal(weaponLift(airborneEnd), weaponLift(landStart));
        assert.ok(close(actorLift(airborneEnd), 0));
        assert.ok(close(weaponLift(airborneEnd), 0));

        let previousLift = -1;
        for (let i = 0; i <= 20; i++) {
          const p = i / 20;
          const frame = sample(assetId, templateId, direction, 'airborne', p);
          assert.ok(frame.jumpPhase >= 0 && frame.jumpPhase <= 1);
          assert.ok(close(frame.jumpPhase, p));
          assert.ok(close(actorLift(frame), weaponLift(frame)));
          assert.ok(frame.root.rise >= -1e-9 && frame.root.rise <= frame.jumpApex + 1e-6);
          if (p <= 0.5) assert.ok(frame.root.rise + 1e-9 >= previousLift);
          else assert.ok(frame.root.rise <= previousLift + 1e-9);
          previousLift = frame.root.rise;
        }

        const apex = sample(assetId, templateId, direction, 'airborne', 0.5);
        assert.ok(close(apex.jumpPhase, 0.5));
        assert.ok(close(apex.root.rise, apex.jumpApex, 1e-6));
        assert.ok(close(actorLift(apex), 1));
        assert.ok(close(weaponLift(apex), 1, 1e-6));
      }
    }
  }
});

test('non-jump actions do not receive jump phase and jump shadows stay grounded', () => {
  const nonJump = ACTION_NAMES.filter((action) => !['jumpStart', 'airborne', 'land'].includes(action));
  for (const action of nonJump) {
    const frame = sample(ASSET_IDS.greatsword, TEMPLATE_IDS.heavy, 's', action, 0.3);
    assert.equal(frame.jumpPhase, undefined);
    assert.equal(frame.root.rise, 0);
  }

  for (const direction of DIRECTIONS) {
    const ground = sample(ASSET_IDS.greatsword, TEMPLATE_IDS.heavy, direction, 'idle', 0);
    for (const [action, phases] of [
      ['jumpStart', [0, 0.5, 1]],
      ['airborne', [0, 0.25, 0.5, 0.75, 1]],
      ['land', [0, 0.5, 1]],
    ]) {
      for (const phase of phases) {
        const frame = sample(ASSET_IDS.greatsword, TEMPLATE_IDS.heavy, direction, action, phase);
        assert.equal(frame.shadow.x, ground.shadow.x);
        assert.equal(frame.shadow.y, ground.shadow.y);
      }
    }
  }
});

function seamSnapshot(frame) {
  const point = (p) => [p.x, p.y];
  return {
    wrists: [point(frame.hands.main), point(frame.hands.off)],
    tip: point(frame.tip),
    shoulders: [
      point(frame.anchors.shoulders.main),
      point(frame.anchors.shoulders.off),
    ],
    feet: [
      point(frame.anchors.feet.left),
      point(frame.anchors.feet.right),
    ],
    head: point(frame.anchors.head),
    hips: [
      point(frame.anchors.hips.center),
      point(frame.anchors.hips.left),
      point(frame.anchors.hips.right),
    ],
    angle: frame.weapon.angle,
    rise: frame.root.rise,
    support: frame.anchors.support,
    planted: [...frame.anchors.planted],
  };
}

function assertSeamClose(actual, expected, label) {
  const visit = (a, b, path) => {
    if (typeof a === 'number') {
      assert.ok(Number.isFinite(a) && Number.isFinite(b), `${label}${path} finite`);
      assert.ok(Math.abs(a - b) <= 1e-9, `${label}${path}: ${a} vs ${b}`);
      return;
    }
    if (Array.isArray(a)) {
      assert.equal(a.length, b.length, `${label}${path} length`);
      a.forEach((value, index) => visit(value, b[index], `${path}[${index}]`));
      return;
    }
    if (a && typeof a === 'object') {
      assert.deepEqual(Object.keys(a), Object.keys(b));
      for (const key of Object.keys(a)) visit(a[key], b[key], path+'.'+key);
      return;
    }
    assert.equal(a, b, `${label}${path}`);
  };
  visit(actual, expected, '');
}

test('jump takeoff and landing seams are continuous for every asset, template and direction', () => {
  for (const assetId of [ASSET_IDS.greatsword, ASSET_IDS.dao]) {
    for (const templateId of [TEMPLATE_IDS.heavy, TEMPLATE_IDS.wind]) {
      for (const direction of DIRECTIONS) {
        const base = { assetId, templateId, direction, characterHeight: 86 };
        const takeoffTail = sampleBasicMotion({ ...base, action: 'jumpStart', phase: 1 });
        const airborneHead = sampleBasicMotion({ ...base, action: 'airborne', phase: 0 });
        assert.equal(takeoffTail.jumpPhase, airborneHead.jumpPhase);
        assertSeamClose(
          seamSnapshot(takeoffTail),
          seamSnapshot(airborneHead),
          `takeoff ${assetId}/${templateId}/${direction}`,
        );

        const airborneTail = sampleBasicMotion({ ...base, action: 'airborne', phase: 1 });
        const landHead = sampleBasicMotion({ ...base, action: 'land', phase: 0 });
        assert.equal(airborneTail.jumpPhase, landHead.jumpPhase);
        assertSeamClose(
          seamSnapshot(airborneTail),
          seamSnapshot(landHead),
          `landing ${assetId}/${templateId}/${direction}`,
        );
      }
    }
  }
});

test('jump seam blending preserves takeoff and landing buffers with grounded shadows', () => {
  for (const direction of DIRECTIONS) {
    const base = {
      assetId: ASSET_IDS.greatsword,
      templateId: TEMPLATE_IDS.heavy,
      direction,
      characterHeight: 86,
    };
    const start = sampleBasicMotion({ ...base, action: 'jumpStart', phase: 0 });
    const startCompressed = sampleBasicMotion({ ...base, action: 'jumpStart', phase: 0.45 });
    assert.ok(startCompressed.anchors.hips.center.y > start.anchors.hips.center.y + 1);

    const land = sampleBasicMotion({ ...base, action: 'land', phase: 0 });
    const landCompressed = sampleBasicMotion({ ...base, action: 'land', phase: 0.18 });
    const landEnd = sampleBasicMotion({ ...base, action: 'land', phase: 1 });
    assert.ok(landCompressed.anchors.hips.center.y > land.anchors.hips.center.y + 1);
    assert.ok(landCompressed.anchors.hips.center.y > landEnd.anchors.hips.center.y + 1);
    assert.equal(land.shadow.x, landEnd.shadow.x);
    assert.equal(land.shadow.y, landEnd.shadow.y);
  }
});
