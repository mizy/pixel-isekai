// 八方向通用刚性双臂求解：输入肩、臂长、武器目标，输出关节、武器变换与 drawSkin 兼容层。
import { REFERENCE_HEIGHT, getAsset } from '../../../weapons/swords/two-handed.mjs';

const REACH_MARGIN = 0.02;

function assertFiniteNumber(value, label) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${label} must be a finite number`);
  }
  return value;
}

function assertPoint(point, label) {
  if (!point || typeof point !== 'object') throw new RangeError(`${label} is required`);
  assertFiniteNumber(point.x, `${label}.x`);
  assertFiniteNumber(point.y, `${label}.y`);
  return point;
}

function rotate(angle, lx, ly) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: c * lx - s * ly, y: s * lx + c * ly };
}

function resolveAssetArg(assetOrId) {
  if (typeof assetOrId === 'string') return getAsset(assetOrId);
  if (!assetOrId || !assetOrId.anchors) throw new RangeError('asset is required');
  return assetOrId;
}

export function weaponAnchors(assetOrId, weapon) {
  const asset = resolveAssetArg(assetOrId);
  assertPoint(weapon, 'weapon');
  assertFiniteNumber(weapon.angle, 'weapon.angle');
  const place = (local) => {
    const r = rotate(weapon.angle, local.x, local.y);
    return Object.freeze({ x: weapon.x + r.x, y: weapon.y + r.y });
  };
  const mainGrip = place(asset.anchors.mainGrip);
  const offGrip = place(asset.anchors.offGrip);
  const bladeRoot = place(asset.anchors.bladeRoot);
  const bladeTip = place(asset.anchors.bladeTip);
  const pommel = place(asset.anchors.pommel);
  const bladeSpan = Math.hypot(bladeTip.x - bladeRoot.x, bladeTip.y - bladeRoot.y);
  return Object.freeze({ mainGrip, offGrip, bladeRoot, bladeTip, pommel, bladeSpan });
}

function parseArm(arm, hand) {
  if (!arm) throw new RangeError('arm lengths are required');
  const entry = arm[hand] ?? arm;
  const upper = assertFiniteNumber(entry.upper, `arm.${hand}.upper`);
  const fore = assertFiniteNumber(entry.fore, `arm.${hand}.fore`);
  if (upper <= 0 || fore <= 0) throw new RangeError('arm lengths must be positive');
  return { upper, fore };
}

function projectReach(point, center, radius, minimum) {
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 1e-9) return {x:center.x,y:center.y+minimum};
  if (distance >= minimum && distance <= radius) return { x: point.x, y: point.y };
  const k = (distance < minimum ? minimum : radius) / distance;
  return { x: center.x + dx * k, y: center.y + dy * k };
}

function projectWeaponPosition(desired, mainShoulder, offShoulder, offOffset, mainRadius, offRadius, minMain, minOff, iterations = 64) {
  let p = { x: desired.x, y: desired.y };
  for (let i = 0; i < iterations; i++) {
    const m = projectReach(p, mainShoulder, mainRadius, minMain);
    const offPoint = { x: m.x + offOffset.x, y: m.y + offOffset.y };
    const projectedOff = projectReach(offPoint, offShoulder, offRadius, minOff);
    const next = { x: projectedOff.x - offOffset.x, y: projectedOff.y - offOffset.y };
    if (Math.hypot(next.x - p.x, next.y - p.y) < 1e-7) {
      p = next;
      break;
    }
    p = next;
  }
  return p;
}

function solveArm(shoulder, target, arm, bendHint) {
  const dx = target.x - shoulder.x;
  const dy = target.y - shoulder.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 1e-9) {
    const elbow = { x: shoulder.x, y: shoulder.y + arm.upper };
    const wrist = { x: target.x, y: target.y };
    return {
      shoulder: { x: shoulder.x, y: shoulder.y },
      elbow,
      wrist,
      upper: arm.upper,
      fore: arm.fore,
      reachDistance: 0,
      lengthErrorUpper: 0,
      lengthErrorFore: Math.abs(Math.hypot(wrist.x - elbow.x, wrist.y - elbow.y) - arm.fore),
      reachable: false,
    };
  }
  const maxReach = arm.upper + arm.fore;
  const minReach = Math.abs(arm.upper - arm.fore);
  const d = Math.min(maxReach, Math.max(minReach, distance));
  const ux = dx / distance;
  const uy = dy / distance;
  const along = (arm.upper * arm.upper - arm.fore * arm.fore + d * d) / (2 * d);
  const height = Math.sqrt(Math.max(0, arm.upper * arm.upper - along * along));
  let px = -uy;
  let py = ux;
  if (bendHint !== undefined) {
    if (bendHint < 0) {
      px = -px;
      py = -py;
    }
  } else if (py < 0) {
    px = -px;
    py = -py;
  }
  const elbow = {
    x: shoulder.x + ux * along + px * height,
    y: shoulder.y + uy * along + py * height,
  };
  const wrist = { x: target.x, y: target.y };
  const upperLength = Math.hypot(elbow.x - shoulder.x, elbow.y - shoulder.y);
  const foreLength = Math.hypot(wrist.x - elbow.x, wrist.y - elbow.y);
  return {
    shoulder: { x: shoulder.x, y: shoulder.y },
    elbow,
    wrist,
    upper: arm.upper,
    fore: arm.fore,
    reachDistance: distance,
    lengthErrorUpper: Math.abs(upperLength - arm.upper),
    lengthErrorFore: Math.abs(foreLength - arm.fore),
    reachable: distance <= maxReach + 1e-6 && distance >= minReach - 1e-6,
  };
}

function buildWeaponLayers(asset, weapon, unit, sources) {
  const scale = asset.source.scale * unit;
  return asset.source.layers.map((layer) =>
    Object.freeze({
      name: `two-handed:${asset.id}:${layer.id}`,
      assetId: asset.id,
      layerId: layer.id,
      color: layer.color,
      part: Object.freeze({
        x: 0,
        y: 0,
        width: asset.source.width,
        height: asset.source.height,
        pivotX: asset.source.pivotPx.x,
        pivotY: asset.source.pivotPx.y,
      }),
      ...(sources && sources[layer.id] ? { source: sources[layer.id] } : {}),
      x: weapon.x,
      y: weapon.y,
      rotation: weapon.angle,
      scaleX: scale,
      scaleY: scale,
      alpha: 1,
    }),
  );
}

export function solveTwoHandedPose(input = {}) {
  const asset = typeof input.asset === 'string' ? getAsset(input.asset) : input.asset;
  if (!asset || !asset.anchors) throw new RangeError('asset is required');
  const height = input.height === undefined ? REFERENCE_HEIGHT : assertFiniteNumber(input.height, 'height');
  if (height <= 0) throw new RangeError('height must be positive');
  const unit = input.unit === undefined ? 1 : assertFiniteNumber(input.unit, 'unit');
  if (unit <= 0) throw new RangeError('unit must be positive');
  const shoulders = input.shoulders ?? {};
  const rawMain = assertPoint(shoulders.main, 'shoulders.main');
  const rawOff = assertPoint(shoulders.off, 'shoulders.off');
  const arm = { main: parseArm(input.arm, 'main'), off: parseArm(input.arm, 'off') };
  const weaponInput = input.weapon ?? {};
  const desired = {
    x: assertFiniteNumber(weaponInput.x, 'weapon.x'),
    y: assertFiniteNumber(weaponInput.y, 'weapon.y'),
    angle: assertFiniteNumber(weaponInput.angle, 'weapon.angle'),
  };
  const torsoLimit = input.torsoLimit === undefined
    ? height * 0.07
    : assertFiniteNumber(input.torsoLimit, 'torsoLimit');
  if (torsoLimit < 0) throw new RangeError('torsoLimit must be >= 0');

  const offLocal = {
    x: asset.anchors.offGrip.x - asset.anchors.mainGrip.x,
    y: asset.anchors.offGrip.y - asset.anchors.mainGrip.y,
  };
  const offOffset = rotate(desired.angle, offLocal.x, offLocal.y);
  const mainRadius = arm.main.upper + arm.main.fore - REACH_MARGIN;
  const offRadius = arm.off.upper + arm.off.fore - REACH_MARGIN;
  const minMain = Math.abs(arm.main.upper - arm.main.fore) + REACH_MARGIN;
  const minOff = Math.abs(arm.off.upper - arm.off.fore) + REACH_MARGIN;

  let sm = { x: rawMain.x, y: rawMain.y };
  let so = { x: rawOff.x, y: rawOff.y };
  let torsoShift = { x: 0, y: 0 };
  let finalPos = projectWeaponPosition(desired, sm, so, offOffset, mainRadius, offRadius, minMain, minOff);
  const firstMove = Math.hypot(finalPos.x - desired.x, finalPos.y - desired.y);
  if (firstMove > 0.01 && torsoLimit > 0) {
    const mid = { x: (sm.x + so.x) / 2, y: (sm.y + so.y) / 2 };
    let dirX = finalPos.x - mid.x;
    let dirY = finalPos.y - mid.y;
    const dirLen = Math.hypot(dirX, dirY);
    if (dirLen > 1e-9) {
      dirX /= dirLen;
      dirY /= dirLen;
      const shift = Math.min(torsoLimit, firstMove * 0.65);
      torsoShift = { x: dirX * shift, y: dirY * shift };
      sm = { x: sm.x + torsoShift.x, y: sm.y + torsoShift.y };
      so = { x: so.x + torsoShift.x, y: so.y + torsoShift.y };
      finalPos = projectWeaponPosition(desired, sm, so, offOffset, mainRadius, offRadius, minMain, minOff);
    }
  }

  const finalWeapon = { x: finalPos.x, y: finalPos.y, angle: desired.angle };
  const anchors = weaponAnchors(asset, finalWeapon);
  const q = anchors.offGrip;
  const mainDistance = Math.hypot(finalPos.x - sm.x, finalPos.y - sm.y);
  const offDistance = Math.hypot(q.x - so.x, q.y - so.y);
  const residualMain = Math.max(0, mainDistance - mainRadius, minMain - mainDistance);
  const residualOff = Math.max(0, offDistance - offRadius, minOff - offDistance);
  const satisfied = residualMain <= 0.02 && residualOff <= 0.02;

  const bend = input.bend ?? {};
  const mainJoint = solveArm(sm, anchors.mainGrip, arm.main, bend.main);
  const offJoint = solveArm(so, anchors.offGrip, arm.off, bend.off);
  const gripErrorMain = Math.hypot(
    mainJoint.wrist.x - anchors.mainGrip.x,
    mainJoint.wrist.y - anchors.mainGrip.y,
  );
  const gripErrorOff = Math.hypot(
    offJoint.wrist.x - anchors.offGrip.x,
    offJoint.wrist.y - anchors.offGrip.y,
  );
  const bladeLengthError = Math.abs(anchors.bladeSpan - asset.bladeSpan) / asset.bladeSpan;
  const armLengthError = Math.max(
    mainJoint.lengthErrorUpper,
    mainJoint.lengthErrorFore,
    offJoint.lengthErrorUpper,
    offJoint.lengthErrorFore,
  );
  const weaponShift = { x: finalPos.x - desired.x, y: finalPos.y - desired.y };
  const torsoShiftDistance = Math.hypot(torsoShift.x, torsoShift.y);
  const weaponShiftDistance = Math.hypot(weaponShift.x, weaponShift.y);
  const scale = asset.source.scale * unit;
  const layers = buildWeaponLayers(asset, finalWeapon, unit, input.sources);

  return Object.freeze({
    asset,
    assetId: asset.id,
    height,
    unit,
    weapon: Object.freeze({
      ...finalWeapon,
      mainGrip: anchors.mainGrip,
      offGrip: anchors.offGrip,
      bladeRoot: anchors.bladeRoot,
      tip: anchors.bladeTip,
      pommel: anchors.pommel,
      bladeSpan: anchors.bladeSpan,
      bladeLength: asset.bladeLength,
      scale,
    }),
    anchors,
    joints: Object.freeze({
      main: Object.freeze(mainJoint),
      off: Object.freeze(offJoint),
    }),
    hands: Object.freeze({
      main: Object.freeze({ x: mainJoint.wrist.x, y: mainJoint.wrist.y }),
      off: Object.freeze({ x: offJoint.wrist.x, y: offJoint.wrist.y }),
    }),
    shoulders: Object.freeze({ main: Object.freeze(sm), off: Object.freeze(so) }),
    rawShoulders: Object.freeze({ main: rawMain, off: rawOff }),
    adjustments: Object.freeze({
      torsoShift: Object.freeze(torsoShift),
      weaponShift: Object.freeze(weaponShift),
      torsoShiftDistance,
      weaponShiftDistance,
      reachAdjusted: torsoShiftDistance > 1e-6 || weaponShiftDistance > 1e-6,
    }),
    errors: Object.freeze({
      satisfied,
      reachable: satisfied && mainJoint.reachable && offJoint.reachable,
      residualMain,
      residualOff,
      gripErrorMain,
      gripErrorOff,
      maxGripError: Math.max(gripErrorMain, gripErrorOff),
      armLengthError,
      bladeLengthError,
      weaponScaleError: 0,
    }),
    layers: Object.freeze(layers),
  });
}
