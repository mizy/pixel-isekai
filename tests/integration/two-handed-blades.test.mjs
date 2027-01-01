import './two-handed-blades-feedback.cases.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REFERENCE_HEIGHT,
  ASSET_IDS,
  TEMPLATE_IDS,
  TEMPLATE_DEFAULTS,
  DIRECTIONS,
  getAsset,
  getTemplate,
  templatesForAsset,
  resolveAssetTemplate,
  rasterizeLayer,
  composeAssetRgba,
  buildIcon,
  weaponAnchors,
  solveTwoHandedPose,
  BASE_ACTIONS,
  ACTION_NAMES,
  getDirection,
  sampleBasicMotion,
  sampleEightDirections,
  computeCameraFraming,
  paintWeaponLayer,
  paintMotionFrame,
  paintIcon,
} from '../../tools/workbench/live/two-handed/index.mjs';

function makeCtx() {
  const calls = [];
  const stack = [];
  const ctx = {
    fillStyle: '#000000',
    globalAlpha: 1,
    imageSmoothingEnabled: true,
    save() {
      stack.push({ fillStyle: this.fillStyle, globalAlpha: this.globalAlpha });
      calls.push({ op: 'save' });
    },
    restore() {
      const top = stack.pop();
      if (top) {
        this.fillStyle = top.fillStyle;
        this.globalAlpha = top.globalAlpha;
      }
      calls.push({ op: 'restore' });
    },
    translate(x, y) {
      calls.push({ op: 'translate', args: [x, y] });
    },
    rotate(a) {
      calls.push({ op: 'rotate', args: [a] });
    },
    scale(x, y) {
      calls.push({ op: 'scale', args: [x, y] });
    },
    fillRect(x, y, w, h) {
      calls.push({ op: 'fillRect', args: [x, y, w, h], fillStyle: this.fillStyle, alpha: this.globalAlpha });
    },
  };
  return { ctx, calls, stack };
}

function finitePoint(point) {
  assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y), `non-finite point ${point.x},${point.y}`);
}

function topRowCenter(asset) {
  const img = composeAssetRgba(asset);
  for (let y = 0; y < img.height; y++) {
    let sum = 0;
    let count = 0;
    for (let x = 0; x < img.width; x++) {
      if (img.data[(y * img.width + x) * 4 + 3] > 0) {
        sum += x;
        count++;
      }
    }
    if (count > 0) return sum / count;
  }
  return Number.NaN;
}

test('two-handed asset sources, anchors, templates and icons', () => {
  const great = getAsset(ASSET_IDS.greatsword);
  const dao = getAsset(ASSET_IDS.dao);
  assert.equal(great.id, 'iron_greatsword');
  assert.equal(dao.id, 'zhanma_dao');
  assert.notEqual(great.id, dao.id);
  assert.equal(great.defaultTemplateId, TEMPLATE_IDS.heavy);
  assert.equal(dao.defaultTemplateId, great.defaultTemplateId);
  assert.deepEqual([...templatesForAsset(great.id)], [TEMPLATE_IDS.heavy, TEMPLATE_IDS.wind]);
  assert.deepEqual([...templatesForAsset(dao.id)], [TEMPLATE_IDS.heavy, TEMPLATE_IDS.wind]);
  assert.equal(resolveAssetTemplate(great.id).templateId, TEMPLATE_IDS.heavy);
  assert.equal(resolveAssetTemplate(dao.id).templateId, great.defaultTemplateId);
  assert.equal(resolveAssetTemplate(great.id, TEMPLATE_IDS.wind).templateId, TEMPLATE_IDS.wind);
  assert.equal(resolveAssetTemplate(dao.id, TEMPLATE_IDS.heavy).templateId, TEMPLATE_IDS.heavy);
  assert.equal(getTemplate(TEMPLATE_IDS.heavy).comboLength, 3);
  assert.equal(getTemplate(TEMPLATE_IDS.wind).comboLength, 4);
  assert.throws(() => getAsset('nope'), RangeError);
  assert.throws(() => getTemplate('nope'), RangeError);
  assert.throws(() => resolveAssetTemplate(great.id, 'nope'), RangeError);

  const ranges = new Map([
    [great.id, [1.15, 1.45]],
    [dao.id, [1.05, 1.30]],
  ]);
  for (const asset of [great, dao]) {
    const [minLen, maxLen] = ranges.get(asset.id);
    const ratio = asset.totalLength / REFERENCE_HEIGHT;
    assert.ok(ratio >= minLen && ratio <= maxLen, `${asset.id} length ratio ${ratio}`);
    const gripShare = asset.gripLength / asset.totalLength;
    assert.ok(gripShare >= 0.25 && gripShare <= 0.32, `${asset.id} grip share ${gripShare}`);
    const spacingShare = asset.handSpacing / REFERENCE_HEIGHT;
    assert.ok(spacingShare >= 0.12 && spacingShare <= 0.20, `${asset.id} hand spacing ${spacingShare}`);
    for (const point of Object.values(asset.anchors)) finitePoint(point);
    assert.ok(asset.anchors.offGrip.y > 0 && asset.anchors.offGrip.y < asset.anchors.pommel.y);
    assert.ok(asset.anchors.bladeTip.y < 0);
    assert.equal(asset.anchors.pommel.y, asset.gripLength);
    assert.ok(asset.source.layers.length >= 8);
    const full = composeAssetRgba(asset);
    assert.equal(full.width, asset.source.width);
    assert.equal(full.height, asset.source.height);
    assert.equal(full.data[3], 0);
    let opaque = 0;
    for (let i = 3; i < full.data.length; i += 4) if (full.data[i] > 0) opaque++;
    assert.ok(opaque > asset.source.width * 10);
    for (const layer of asset.source.layers) {
      const img = rasterizeLayer(asset, layer.id);
      assert.equal(img.data[3], 0);
      let layerOpaque = 0;
      for (let i = 3; i < img.data.length; i += 4) if (img.data[i] === 255) layerOpaque++;
      assert.ok(layerOpaque > 0, `${asset.id}/${layer.id} empty`);
    }
    const icon = buildIcon(asset, 32);
    assert.equal(icon.width, 32);
    assert.equal(icon.height, 32);
    assert.equal(icon.data[3], 0);
    assert.equal(icon.data[(32 * 32 - 1) * 4 + 3], 0);
    let iconOpaque = 0;
    for (let i = 3; i < icon.data.length; i += 4) if (icon.data[i] > 0) iconOpaque++;
    assert.ok(iconOpaque > 20);
  }

  assert.notEqual(great.source.width, dao.source.width);
  assert.notEqual(great.gripRatio, dao.gripRatio);
  assert.ok(great.source.layers.some((layer) => layer.id === 'blade-fuller'));
  assert.ok(dao.source.layers.some((layer) => layer.id === 'blade-spine'));
  assert.ok(dao.source.layers.some((layer) => layer.id === 'blade-collar'));
  assert.ok(!dao.source.layers.some((layer) => layer.id === 'blade-fuller'));
  const greatTipOffset = topRowCenter(great) - great.source.pivotPx.x;
  const daoTipOffset = topRowCenter(dao) - dao.source.pivotPx.x;
  assert.ok(greatTipOffset > -2 && greatTipOffset < 1);
  assert.ok(daoTipOffset > greatTipOffset + 3);
  assert.notEqual(
    Buffer.from(buildIcon(great, 32).data).toString('base64'),
    Buffer.from(buildIcon(dao, 32).data).toString('base64'),
  );
  const blob = rasterizeLayer(great, 'blade-core');
  const before = blob.data.findIndex((value, index) => index % 4 === 3 && value === 255);
  blob.data[before] = 0;
  const fresh = rasterizeLayer(great, 'blade-core');
  assert.equal(fresh.data[before], 255);
});

test('layered transparent canvas painting and icon painting', () => {
  for (const id of [ASSET_IDS.greatsword, ASSET_IDS.dao]) {
    const asset = getAsset(id);
    const sample = sampleBasicMotion({ assetId: id, action: 'guard', direction: 'e', phase: 0.25 });
    const { ctx, calls, stack } = makeCtx();
    const painted = paintMotionFrame(ctx, sample);
    assert.equal(painted, asset.source.layers.length);
    assert.equal(stack.length, 0);
    assert.equal(calls.filter((c) => c.op === 'save').length, calls.filter((c) => c.op === 'restore').length);
    const rects = calls.filter((c) => c.op === 'fillRect');
    let expected = 0;
    for (const layer of asset.source.layers) expected += layer.rows.length;
    assert.equal(rects.length, expected);
    assert.ok(rects.every((r) => Number.isFinite(r.args[0]) && r.args[2] >= 1 && r.args[3] === 1));
    assert.ok(calls.every((c) => c.op !== 'clearRect'));
    const icon = buildIcon(asset, 32);
    let iconOpaque = 0;
    for (let i = 3; i < icon.data.length; i += 4) if (icon.data[i] > 0) iconOpaque++;
    const iconRun = makeCtx();
    assert.equal(paintIcon(iconRun.ctx, id, 4, 6, { size: 32 }), iconOpaque);
    assert.equal(iconRun.stack.length, 0);
    const iconRects = iconRun.calls.filter((c) => c.op === 'fillRect');
    assert.ok(iconRects.every((r) => r.args[0] >= 4 && r.args[1] >= 6 && r.args[0] < 36 && r.args[1] < 38));
  }
  const scaled = makeCtx();
  paintIcon(scaled.ctx, ASSET_IDS.greatsword, 0, 0, { size: 32, scale: 2 });
  assert.ok(scaled.calls.filter((c) => c.op === 'fillRect').every((r) => r.args[2] === 2 && r.args[3] === 2));
  assert.throws(() => paintWeaponLayer(makeCtx().ctx, ASSET_IDS.greatsword, 'missing', {}), RangeError);
});

test('two assets x two templates x eight directions base actions satisfy grip, rigidity and foot locks', () => {
  assert.equal(DIRECTIONS.length, 8);
  assert.equal(new Set(DIRECTIONS).size, 8);
  const required = ['idle', 'guard', 'run', 'sprint', 'turn', 'jumpStart', 'airborne', 'land', 'recover'];
  assert.deepEqual([...ACTION_NAMES].sort(), [...required].sort());
  for (const action of required) assert.ok(BASE_ACTIONS[action], `missing action ${action}`);
  const max = { grip: 0, arm: 0, blade: 0, footSlide: 0 };
  const where = {};
  const track = (key, value, label) => {
    if (value > max[key]) {
      max[key] = value;
      where[key] = label;
    }
  };
  for (const assetId of [ASSET_IDS.greatsword, ASSET_IDS.dao]) {
    const asset = getAsset(assetId);
    for (const templateId of [TEMPLATE_IDS.heavy, TEMPLATE_IDS.wind]) {
      for (const direction of DIRECTIONS) {
        for (const action of required) {
          const frames = [];
          const samples = 16;
          for (let i = 0; i < samples; i++) {
            const phase = i / samples;
            const frame = sampleBasicMotion({ assetId, templateId, action, direction, phase });
            frames.push(frame);
            assert.equal(frame.assetId, assetId);
            assert.equal(frame.templateId, templateId);
            assert.equal(frame.direction, direction);
            const label = `${assetId}/${templateId}/${direction}/${action}@${phase.toFixed(3)}`;
            const points = [
              frame.rig.weapon.tip,
              frame.rig.weapon.pommel,
              frame.rig.weapon.mainGrip,
              frame.rig.weapon.offGrip,
              frame.rig.joints.main.shoulder,
              frame.rig.joints.main.elbow,
              frame.rig.joints.main.wrist,
              frame.rig.joints.off.shoulder,
              frame.rig.joints.off.elbow,
              frame.rig.joints.off.wrist,
              { x: frame.shadow.x, y: frame.shadow.y },
              frame.anchors.head,
              frame.anchors.feet.left,
              frame.anchors.feet.right,
            ];
            for (const point of points) finitePoint(point);
            for (const layer of frame.rig.layers) {
              assert.ok(
                [layer.x, layer.y, layer.rotation, layer.scaleX, layer.scaleY, layer.part.pivotX, layer.part.pivotY]
                  .every(Number.isFinite),
                `non-finite layer at ${label}`,
              );
              assert.equal(layer.scaleX, layer.scaleY);
              assert.ok(Math.abs(layer.scaleX - asset.source.scale) < 1e-12, `weapon rescaled at ${label}`);
            }
            const wp = weaponAnchors(asset, frame.rig.weapon);
            const gripMain = Math.hypot(
              frame.joints.main.wrist.x - wp.mainGrip.x,
              frame.joints.main.wrist.y - wp.mainGrip.y,
            );
            const gripOff = Math.hypot(
              frame.joints.off.wrist.x - wp.offGrip.x,
              frame.joints.off.wrist.y - wp.offGrip.y,
            );
            const gripError = Math.max(gripMain, gripOff, frame.errors.maxGripError);
            track('grip', gripError, label);
            assert.ok(gripError <= 1, `grip error ${gripError} at ${label}`);
            const armError = Math.max(
              frame.joints.main.lengthErrorUpper,
              frame.joints.main.lengthErrorFore,
              frame.joints.off.lengthErrorUpper,
              frame.joints.off.lengthErrorFore,
            );
            track('arm', armError, label);
            assert.ok(armError <= 1e-4, `arm stretch ${armError} at ${label}`);
            const bladeNow = Math.hypot(
              frame.rig.weapon.tip.x - frame.rig.weapon.bladeRoot.x,
              frame.rig.weapon.tip.y - frame.rig.weapon.bladeRoot.y,
            );
            const bladeError = Math.abs(bladeNow - asset.bladeSpan) / asset.bladeSpan;
            track('blade', bladeError, label);
            assert.ok(bladeError <= 0.01, `blade rigidity ${bladeError} at ${label}`);
          }
          let interval = [];
          const flush = () => {
            if (!interval.length) return;
            const support = interval[0].anchors.support;
            const planted = support === 'both' ? ['left', 'right'] : support === 'none' ? [] : [support];
            for (const name of planted) {
              const anchor = interval[0].anchors.feet[name];
              for (const frame of interval) {
                const slide = Math.hypot(
                  frame.anchors.feet[name].x - anchor.x,
                  frame.anchors.feet[name].y - anchor.y,
                );
                const label = `${assetId}/${templateId}/${direction}/${action}/${name}@${frame.phase.toFixed(3)}`;
                track('footSlide', slide, label);
                assert.ok(slide <= 2, `support foot slide ${slide} at ${label}`);
              }
            }
            interval = [];
          };
          for (const frame of frames) {
            if (!interval.length || interval[0].anchors.support === frame.anchors.support) interval.push(frame);
            else {
              flush();
              interval = [frame];
            }
          }
          flush();
        }
      }
    }
  }
  assert.ok(max.grip <= 1, `max grip error ${max.grip} at ${where.grip}`);
  assert.ok(max.arm <= 1e-4, `max arm error ${max.arm} at ${where.arm}`);
  assert.ok(max.blade <= 0.01, `max blade error ${max.blade} at ${where.blade}`);
  assert.ok(max.footSlide <= 2, `max foot slide ${max.footSlide} at ${where.footSlide}`);
  assert.equal(sampleEightDirections({ assetId: ASSET_IDS.dao, action: 'guard', phase: 0 }).length, 8);
});

test('eight-direction presentation, flipped hands and occlusion, retargeting and camera coverage', () => {
  for (const direction of DIRECTIONS) {
    const meta = getDirection(direction);
    assert.ok(['front', 'back', 'side'].includes(meta.view));
    assert.ok(meta.occlusion && meta.occlusion.weaponPass);
  }
  const east = getDirection('e');
  const west = getDirection('w');
  assert.equal(east.view, 'side');
  assert.equal(west.view, 'side');
  assert.notEqual(east.mainNear, west.mainNear);
  const eastFrame = sampleBasicMotion({ assetId: ASSET_IDS.greatsword, action: 'guard', direction: 'e', phase: 0 });
  const westFrame = sampleBasicMotion({ assetId: ASSET_IDS.greatsword, action: 'guard', direction: 'w', phase: 0 });
  for (const frame of [eastFrame, westFrame]) {
    const wp = weaponAnchors(frame.asset, frame.rig.weapon);
    assert.ok(
      Math.hypot(frame.joints.main.wrist.x - wp.mainGrip.x, frame.joints.main.wrist.y - wp.mainGrip.y) < 1e-6,
      'main hand left the guard grip after flip',
    );
    assert.ok(
      Math.hypot(frame.joints.off.wrist.x - wp.offGrip.x, frame.joints.off.wrist.y - wp.offGrip.y) < 1e-6,
      'off hand left the lower grip after flip',
    );
  }
  assert.ok(eastFrame.anchors.rawShoulders.main.y > eastFrame.anchors.rawShoulders.off.y);
  assert.ok(westFrame.anchors.rawShoulders.main.y < westFrame.anchors.rawShoulders.off.y);
  assert.equal(eastFrame.occlusion.weaponPass, 'front-torso');
  assert.equal(westFrame.occlusion.weaponPass, 'behind-torso');

  for (const direction of DIRECTIONS) {
    const great = sampleBasicMotion({ assetId: ASSET_IDS.greatsword, templateId: TEMPLATE_IDS.heavy, action: 'guard', direction, phase: 0 });
    const dao = sampleBasicMotion({ assetId: ASSET_IDS.dao, templateId: TEMPLATE_IDS.wind, action: 'guard', direction, phase: 0 });
    const delta = great.rig.weapon.angle - dao.rig.weapon.angle;
    const angleDiff = Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta)));
    assert.ok(angleDiff < 1e-9, `shared stance diverged for ${direction}: ${angleDiff}`);
  }

  const air = sampleBasicMotion({ assetId: ASSET_IDS.greatsword, action: 'airborne', direction: 'e', phase: 0.5 });
  const ground = sampleBasicMotion({ assetId: ASSET_IDS.greatsword, action: 'guard', direction: 'e', phase: 0.25 });
  assert.ok(air.root.rise > 0.4 * REFERENCE_HEIGHT * 0.9);
  assert.ok(Math.abs(air.shadow.x - ground.shadow.x) < 1e-9);
  assert.ok(Math.abs(air.shadow.y - ground.shadow.y) < 1e-9);
  assert.ok(air.shadow.alpha < ground.shadow.alpha);

  for (const assetId of [ASSET_IDS.greatsword, ASSET_IDS.dao]) {
    const templateId = TEMPLATE_DEFAULTS[assetId];
    for (const direction of DIRECTIONS) {
      const camera = computeCameraFraming({ assetId, templateId, direction, samples: 24 });
      assert.ok(camera.width > 0 && camera.height > 0);
      for (const action of ['idle', 'guard', 'airborne']) {
        for (let i = 0; i < 8; i++) {
          const frame = sampleBasicMotion({ assetId, templateId, action, direction, phase: i / 8 });
          const inside = (point) =>
            point.x >= camera.minX && point.x <= camera.maxX && point.y >= camera.minY && point.y <= camera.maxY;
          for (const point of [
            frame.rig.weapon.tip,
            frame.anchors.head,
            frame.anchors.feet.left,
            frame.anchors.feet.right,
          ]) {
            assert.ok(inside(point), `camera clipped ${assetId}/${direction}/${action}@${i}`);
          }
          const apexY = frame.origin.y - (frame.height + frame.jumpApex);
          assert.ok(camera.minY <= apexY && camera.maxY >= apexY, 'jump apex outside camera');
        }
      }
    }
  }

  const small = sampleBasicMotion({ assetId: ASSET_IDS.greatsword, action: 'guard', direction: 's', phase: 0.3 });
  const large = sampleBasicMotion({
    assetId: ASSET_IDS.greatsword,
    action: 'guard',
    direction: 's',
    phase: 0.3,
    characterHeight: 104,
    proportions: { shoulderHalfWidth: 0.14, hipHalfWidth: 0.09, upperArm: 0.205, foreArm: 0.195 },
  });
  const smallSep = Math.hypot(
    small.anchors.shoulders.main.x - small.anchors.shoulders.off.x,
    small.anchors.shoulders.main.y - small.anchors.shoulders.off.y,
  );
  const largeSep = Math.hypot(
    large.anchors.shoulders.main.x - large.anchors.shoulders.off.x,
    large.anchors.shoulders.main.y - large.anchors.shoulders.off.y,
  );
  assert.ok(largeSep > smallSep, 'retargeted humanoid shoulders did not scale');
  for (const direction of ['s', 'e', 'sw']) {
    for (const action of ['idle', 'guard', 'run', 'airborne']) {
      for (const [assetId, templateId] of [
        [ASSET_IDS.greatsword, TEMPLATE_IDS.heavy],
        [ASSET_IDS.dao, TEMPLATE_IDS.wind],
      ]) {
        const base = sampleBasicMotion({ assetId, templateId, action, direction, phase: 0.3 });
        const retargeted = sampleBasicMotion({
          assetId,
          templateId,
          action,
          direction,
          phase: 0.3,
          characterHeight: 104,
          proportions: { shoulderHalfWidth: 0.14, hipHalfWidth: 0.09, upperArm: 0.205, foreArm: 0.195 },
        });
        assert.ok(retargeted.errors.maxGripError <= 1);
        assert.ok(retargeted.errors.armLengthError <= 1e-4);
        assert.ok(retargeted.errors.bladeLengthError <= 0.01);
        assert.ok(retargeted.anchors.head.y < base.anchors.head.y);
      }
    }
  }
});

test('reach adjustment moves torso and weapon without stretching; infeasible and invalid inputs fail closed', () => {
  const asset = getAsset(ASSET_IDS.greatsword);
  const shoulders = { main: { x: 0, y: 0 }, off: { x: -18, y: 0 } };
  const arm = { upper: 16, fore: 15 };
  const desired = { x: 96, y: -10, angle: 0.35 };
  const solved = solveTwoHandedPose({ asset, shoulders, arm, weapon: desired, torsoLimit: 6 });
  assert.equal(solved.errors.satisfied, true);
  assert.equal(solved.adjustments.reachAdjusted, true);
  assert.ok(solved.adjustments.weaponShiftDistance > 1);
  assert.ok(solved.adjustments.torsoShiftDistance > 0);
  assert.ok(solved.adjustments.torsoShiftDistance <= 6 + 1e-9);
  for (const hand of ['main', 'off']) {
    const joint = solved.joints[hand];
    assert.ok(Math.hypot(joint.elbow.x - joint.shoulder.x, joint.elbow.y - joint.shoulder.y) <= 16 + 1e-6);
    assert.ok(joint.lengthErrorUpper <= 1e-6 && joint.lengthErrorFore <= 1e-6);
  }
  assert.ok(solved.errors.maxGripError <= 1e-6);
  assert.ok(solved.errors.bladeLengthError <= 0.01);
  assert.ok(solved.layers.every((layer) => layer.scaleX === layer.scaleY && Math.abs(layer.scaleX - asset.source.scale) < 1e-12));
  const shoulderShift = solved.shoulders.main.x - shoulders.main.x;
  assert.ok(shoulderShift > 0);
  assert.ok(Math.abs((solved.shoulders.off.x - shoulders.off.x) - shoulderShift) < 1e-9);

  const bad = solveTwoHandedPose({
    asset,
    shoulders: { main: { x: 0, y: 0 }, off: { x: 240, y: 0 } },
    arm: { upper: 12, fore: 10 },
    weapon: { x: 20, y: 0, angle: 0 },
    torsoLimit: 4,
  });
  assert.equal(bad.errors.satisfied, false);
  assert.equal(bad.errors.reachable, false);
  assert.ok(bad.errors.armLengthError > 1 || bad.errors.residualOff > 0.1);
  assert.ok(bad.layers.every((layer) => layer.scaleX === layer.scaleY && Math.abs(layer.scaleX - asset.source.scale) < 1e-12));

  assert.throws(() => solveTwoHandedPose({ asset, shoulders: { main: { x: NaN, y: 0 }, off: { x: 0, y: 0 } }, arm, weapon: { x: 0, y: 0, angle: 0 } }), RangeError);
  assert.throws(() => solveTwoHandedPose({ asset, shoulders, arm: { upper: 0, fore: 10 }, weapon: { x: 0, y: 0, angle: 0 } }), RangeError);
  assert.throws(() => solveTwoHandedPose({ asset: 'bad', shoulders, arm, weapon: { x: 0, y: 0, angle: 0 } }), RangeError);
  assert.throws(() => solveTwoHandedPose({ asset, shoulders, arm, weapon: { x: Infinity, y: 0, angle: 0 } }), RangeError);
  assert.throws(() => sampleBasicMotion({ assetId: ASSET_IDS.greatsword, action: 'attack', direction: 's' }), RangeError);
  assert.throws(() => sampleBasicMotion({ assetId: ASSET_IDS.greatsword, action: 'idle', direction: 'up' }), RangeError);
  assert.throws(() => sampleBasicMotion({ assetId: 'bad', action: 'idle', direction: 's' }), RangeError);
  assert.throws(() => sampleBasicMotion({ assetId: ASSET_IDS.greatsword, templateId: 'bad', action: 'idle', direction: 's' }), RangeError);
  assert.throws(() => sampleBasicMotion({ assetId: ASSET_IDS.greatsword, action: 'idle', direction: 's', characterHeight: 0 }), RangeError);
});

test('same template shares motion across weapon shapes', () => {
  for (const templateId of Object.values(TEMPLATE_IDS)) {
    for (const direction of DIRECTIONS) for (const action of ACTION_NAMES) {
      const frames = Object.values(ASSET_IDS).map(assetId =>
        sampleBasicMotion({assetId, templateId, direction, action, phase: 0.35}));
      const [a,b] = frames;
      assert.equal(a.stance, b.stance);
      assert.deepEqual(a.weaponTarget, b.weaponTarget);
      assert.deepEqual(a.anchors.feet, b.anchors.feet);
      assert.equal(a.duration, b.duration);
    }
  }
});
