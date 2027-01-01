// tools/workbench/live/two-handed/factory.mjs
// 武器工厂 P0-1 接线：使用角色原有普通骨架，实时重定向双手握持。
import { REFERENCE_HEIGHT, TEMPLATES, TEMPLATE_IDS, getAsset } from '../../../../art-source/weapons/swords/two-handed.mjs';
import { solveTwoHandedPose } from '../../../../art-source/animation/combat/two-handed/rig.mjs';
import { anglePainter } from './angles.mjs';
import { sampleBasicMotion, ACTION_NAMES, BASE_ACTIONS, getDirection } from '../../../../art-source/animation/combat/two-handed/motion.mjs';
import { computeCameraFraming } from './framing.mjs';
import { heroSheets, resident } from '../actors.js';
import { sampleActorRig, drawSkin } from '../../../../src/animation/index.ts';

const VIEWS = ['down', 'se', 'right', 'ne', 'up', 'nw', 'left', 'sw'];
const VIEW_TO_DIRECTION = Object.freeze({
  down: 's',
  se: 'se',
  right: 'e',
  ne: 'ne',
  up: 'n',
  nw: 'nw',
  left: 'w',
  sw: 'sw',
});

const ACTION_LABELS = Object.freeze({
  idle: '待机',
  guard: '战斗戒备',
  run: '跑步',
  sprint: '加速跑',
  turn: '转身',
  jumpStart: '起跳',
  airborne: '腾空',
  land: '落地',
  recover: '收势',
});

const ARM_LAYER = /^(near|far)-(sleeve|glove)$/;
const BLADE_LAYER = /(blade|sword|weapon)/i;
const LEG_LAYER = /(thigh|boot|leg|foot|shoe)/i;

function isArmLayer(name) {
  return ARM_LAYER.test(String(name ?? ''));
}

function isBladeLayer(name) {
  return BLADE_LAYER.test(String(name ?? ''));
}

function isLegLayer(name) {
  return LEG_LAYER.test(String(name ?? ''));
}

function plainBody(body) {
  const copy = { ...body };
  delete copy.production;
  delete copy.clips;
  return copy;
}

function actorPose(view, action, phase, basic) {
  const viewIndex = VIEWS.indexOf(view);
  const aimAngle = ((2 - viewIndex) * Math.PI) / 4;
  const jump = basic.jumpPhase;
  return {
    dir: 'down',
    aimAngle,
    phase,
    stride: phase,
    time: basic.time,
    moving: action === 'run' || action === 'sprint',
    sprint: action === 'sprint',
    weapon: 'iron_sword',
    ...(action === 'guard' ? { defense: { kind: 'guard', progress: 0.4 } } : {}),
    ...(jump === undefined ? {} : { jump }),
  };
}

function visibleBounds(layers) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const layer of layers || []) {
    if (isBladeLayer(layer.name) || !layer.part) continue;
    const p = layer.part, c = Math.cos(layer.rotation), s = Math.sin(layer.rotation);
    for (const [rx, ry] of [
      [-p.pivotX, -p.pivotY],
      [p.width - p.pivotX, -p.pivotY],
      [-p.pivotX, p.height - p.pivotY],
      [p.width - p.pivotX, p.height - p.pivotY],
    ]) {
      const qx = layer.scaleX * rx, qy = layer.scaleY * ry;
      const x = layer.x + c * qx - s * qy, y = layer.y + s * qx + c * qy;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (!Number.isFinite(minX)) return null;
  return { height: maxY - minY, centerX: (minX + maxX) / 2, bottom: maxY };
}

function scaleAssetFor(asset, k) {
  const scalePoint = (point) => ({ x: point.x * k, y: point.y * k });
  return {
    ...asset,
    anchors: {
      mainGrip: scalePoint(asset.anchors.mainGrip),
      offGrip: scalePoint(asset.anchors.offGrip),
      bladeRoot: scalePoint(asset.anchors.bladeRoot),
      bladeTip: scalePoint(asset.anchors.bladeTip),
      pommel: scalePoint(asset.anchors.pommel),
    },
    totalLength: asset.totalLength * k,
    gripLength: asset.gripLength * k,
    bladeLength: asset.bladeLength * k,
    bladeSpan: asset.bladeSpan * k,
    handSpacing: asset.handSpacing * k,
    tipLateral: asset.tipLateral * k,
  };
}

function angleBetween(from, to) {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

function distance(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function finitePoint(point) {
  return point && Number.isFinite(point.x) && Number.isFinite(point.y);
}

function jointPair(live, prefix) {
  const joints = live.joints || {};
  if (prefix === 'near') {
    return {
      shoulder: joints.nearShoulder,
      elbow: joints.nearElbow,
      hand: joints.nearHand,
    };
  }
  return {
    shoulder: joints.farShoulder,
    elbow: joints.farElbow,
    hand: joints.farHand,
  };
}

function solvedPair(solved, prefix, mainNear) {
  const useMain = prefix === 'near' ? mainNear : !mainNear;
  const joint = useMain ? solved.joints.main : solved.joints.off;
  return {
    shoulder: joint.shoulder,
    elbow: joint.elbow,
    hand: joint.wrist,
  };
}

function armLayersFor(live, prefix, oldJoints, newJoints) {
  const sleeve = (live.layers || []).find((layer) => layer.name === `${prefix}-sleeve`);
  const glove = (live.layers || []).find((layer) => layer.name === `${prefix}-glove`);
  if (!sleeve && !glove) return [];
  if (
    !finitePoint(oldJoints.shoulder) ||
    !finitePoint(oldJoints.elbow) ||
    !finitePoint(oldJoints.hand) ||
    !finitePoint(newJoints.shoulder) ||
    !finitePoint(newJoints.elbow) ||
    !finitePoint(newJoints.hand)
  ) {
    return [];
  }
  const result = [];
  if (sleeve) {
    const delta =
      angleBetween(newJoints.shoulder, newJoints.elbow) -
      angleBetween(oldJoints.shoulder, oldJoints.elbow);
    result.push({
      ...sleeve,
      x: sleeve.x + (newJoints.shoulder.x - oldJoints.shoulder.x),
      y: sleeve.y + (newJoints.shoulder.y - oldJoints.shoulder.y),
      rotation: sleeve.rotation + delta,
    });
  }
  if (glove) {
    const delta =
      angleBetween(newJoints.elbow, newJoints.hand) -
      angleBetween(oldJoints.elbow, oldJoints.hand);
    result.push({
      ...glove,
      x: glove.x + (newJoints.elbow.x - oldJoints.elbow.x),
      y: glove.y + (newJoints.elbow.y - oldJoints.elbow.y),
      rotation: glove.rotation + delta,
    });
  }
  return result;
}

function drawLayerSet(ctx, live, layers) {
  if (!layers.length) return;
  drawSkin(ctx, {
    ...live,
    layers,
    echoes: [],
    trail: 0,
    flash: false,
  });
}

function drawBody(ctx, live, torsoShift) {
  const layers = (live.layers || [])
    .filter((layer) => !isArmLayer(layer.name) && !isBladeLayer(layer.name))
    .map((layer) => {
      if (isLegLayer(layer.name)) return layer;
      if (!torsoShift || (torsoShift.x === 0 && torsoShift.y === 0)) return layer;
      return {
        ...layer,
        x: layer.x + torsoShift.x,
        y: layer.y + torsoShift.y,
      };
    });
  drawSkin(ctx, {
    ...live,
    layers,
    echoes: [],
    trail: 0,
    flash: false,
  });
}

function drawShadow(ctx, basic, k, calibration) {
  const shadow = basic.shadow;
  const alpha = Math.max(0, Math.min(1, shadow.alpha * 0.55));
  ctx.save();
  ctx.fillStyle = `rgba(6,13,31,${alpha.toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(
    calibration.centerX + shadow.x * k,
    calibration.bottom + shadow.y * k,
    Math.max(1, shadow.rx * k),
    Math.max(0.5, shadow.ry * k),
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.restore();
}

function cameraFor(cache, assetId, templateId, direction) {
  const key = `${assetId}|${templateId}|${direction}`;
  if (cache.has(key)) return cache.get(key);
  const camera = computeCameraFraming({
    assetId,
    templateId,
    direction,
    actions: ACTION_NAMES,
    samples: 10,
    characterHeight: REFERENCE_HEIGHT,
    padding: 12,
  });
  cache.set(key, camera);
  return camera;
}

export async function twoHandedPlayer(d, ui, makeDirections) {
  const asset = getAsset(d.value);
  const drawBlade=anglePainter(asset);
  const cast = d.cast ?? [];
  const templateOptions = Object.fromEntries(
    [TEMPLATE_IDS.heavy, TEMPLATE_IDS.wind].map((id) => [id, TEMPLATES[id].name]),
  );
  const templateSel = ui.select('攻击招式', templateOptions, 'comboTemplate');
  templateSel.value = d.templateId ?? asset.defaultTemplateId;
  const actionSel = ui.select('基础动作', ACTION_LABELS, 'twoHandedAction');
  const picker = cast.length
    ? ui.select('试用角色', ['主角', ...cast.map((a) => a.name)], 'wielder')
    : null;

  const sheets = plainBody(await heroSheets());
  const bodies = [
    sheets,
    ...(await Promise.all(
      cast.map(async (a) => {
        const body = await resident(a.cell);
        return plainBody(body);
      }),
    )),
  ];

  const render = makeDirections(ui);
  const cameraCache = new Map();
  const calibrationCache = new Map();
  const state = {
    templateId: templateSel.value,
    action: actionSel.value,
  };

  function calibrate(index, body, cell, baseScale) {
    const key = `${index}|${cell}|${baseScale.toFixed(4)}`;
    if (calibrationCache.has(key)) return calibrationCache.get(key);
    const idlePose = {
      dir: 'down',
      aimAngle: 0, weapon: 'iron_sword',
      phase: 0, stride: 0, time: 0, moving: false,
    };
    const rig = sampleActorRig(body, cell, idlePose, { x: 0, y: 0 }, baseScale);
    const bounds = rig?.live ? visibleBounds(rig.live.layers) : null;
    const value =
      bounds && bounds.height > 1e-3
        ? bounds
        : { height: baseScale, centerX: 0, bottom: 0 };
    calibrationCache.set(key, value);
    return value;
  }
  const abort = new AbortController();
  const update = () => {
    state.templateId = templateSel.value;
    state.action = actionSel.value;
    cameraCache.clear();
  };
  templateSel.addEventListener('input', update, { signal: abort.signal });
  actionSel.addEventListener('input', update, { signal: abort.signal });

  function paintTile(ctx, view, size, phase) {
    const direction = VIEW_TO_DIRECTION[view] ?? 's';
    const templateId = state.templateId;
    const action = state.action;
    const dirMeta = getDirection(direction);
    const basic = sampleBasicMotion({
      assetId: asset.id,
      templateId,
      action,
      direction,
      phase,
      characterHeight: REFERENCE_HEIGHT,
      origin: { x: 0, y: 0 },
      unit: 1,
    });

    const index = Number(picker?.value ?? 0);
    const body = bodies[index] ?? sheets;
    const cell = index > 0 ? cast[index - 1]?.cell ?? 0 : 0;
    const baseScale = 2.35 * size;
    const pose = actorPose(view, action, phase, basic);
    let live = sampleActorRig(body, cell, pose, { x: 0, y: 0 }, baseScale)?.live;
    if (!live) {
      const safePose = {
        dir: 'down',
        aimAngle: 0,
        phase: 0,
        stride: 0,
        time: 0,
        moving: false,
        weapon: 'iron_sword',
      };
      live = sampleActorRig(body, cell, safePose, { x: 0, y: 0 }, baseScale)?.live;
    }
    if (!live) return;

    const calibration = calibrate(index, body, cell, baseScale);
    const k = calibration.height / REFERENCE_HEIGHT;
    const scaledAsset = scaleAssetFor(asset, k);
    const roll=VIEWS.indexOf(view)*Math.PI/4;
    scaledAsset.anchors.bladeTip.x*=Math.cos(roll);

    const nearOld = jointPair(live, 'near');
    const farOld = jointPair(live, 'far');
    if (
      !finitePoint(nearOld.shoulder) ||
      !finitePoint(nearOld.elbow) ||
      !finitePoint(nearOld.hand) ||
      !finitePoint(farOld.shoulder) ||
      !finitePoint(farOld.elbow) ||
      !finitePoint(farOld.hand)
    ) {
      return;
    }

    const mainOld = dirMeta.mainNear ? nearOld : farOld;
    const offOld = dirMeta.mainNear ? farOld : nearOld;
    const mainArm = {
      upper: distance(mainOld.shoulder, mainOld.elbow),
      fore: distance(mainOld.elbow, mainOld.hand),
    };
    const offArm = {
      upper: distance(offOld.shoulder, offOld.elbow),
      fore: distance(offOld.elbow, offOld.hand),
    };

    const target = {
      x: calibration.centerX + basic.weaponTarget.x * k,
      y: calibration.bottom + basic.weaponTarget.y * k,
      angle: basic.weaponTarget.angle,
    };
    const solveInput = {
      asset: scaledAsset,
      shoulders: { main: mainOld.shoulder, off: offOld.shoulder },
      arm: {
        main: { upper: mainArm.upper, fore: mainArm.fore },
        off: { upper: offArm.upper, fore: offArm.fore },
      },
      weapon: target,
      height: REFERENCE_HEIGHT * k,
      unit: k,
      torsoLimit: REFERENCE_HEIGHT * 0.07 * k,
    };
    let solved = solveTwoHandedPose(solveInput);
    let reachable =
      solved.errors.satisfied &&
      solved.joints.main.reachable &&
      solved.joints.off.reachable;
    if (!reachable) {
      solved = solveTwoHandedPose({
        ...solveInput,
        torsoLimit: REFERENCE_HEIGHT * 0.18 * k,
      });
      reachable =
        solved.errors.satisfied &&
        solved.joints.main.reachable &&
        solved.joints.off.reachable;
    }

    const nearNew = solvedPair(solved, 'near', dirMeta.mainNear);
    const farNew = solvedPair(solved, 'far', dirMeta.mainNear);
    const nearArm = armLayersFor(live, 'near', nearOld, nearNew);
    const farArm = armLayersFor(live, 'far', farOld, farNew);
    const torsoShift = solved.adjustments.torsoShift;

    const camera = cameraFor(cameraCache, asset.id, templateId, direction);
    const camCenterX = calibration.centerX + ((camera.minX + camera.maxX) / 2) * k;
    const camW = Math.max(1e-6, (camera.maxX - camera.minX) * k);
    const topExtent = Math.max(1e-6, -camera.minY * k);
    const bottomExtent = Math.max(0, camera.maxY * k);
    const tileWidth = size === 2 ? 536 : 132;
    const topBudget = size === 2 ? 290 : 135;
    const bottomBudget = size === 2 ? 50 : 34;
    const fit = Math.max(
      1e-4,
      Math.min(
        tileWidth / camW,
        topBudget / topExtent,
        bottomExtent > 1e-6 ? bottomBudget / bottomExtent : Infinity,
      ),
    );

    const paintWeapon = () => drawBlade(ctx, solved, roll);
    const paintNearArm = () => drawLayerSet(ctx, live, nearArm);
    const paintFarArm = () => drawLayerSet(ctx, live, farArm);
    const weaponBehind = dirMeta.occlusion.weaponPass === 'behind-torso';
    const backView = dirMeta.view === 'back';

    ctx.save();
    ctx.scale(fit, fit);
    ctx.translate(-camCenterX, -calibration.bottom);

    drawShadow(ctx, basic, k, calibration);
    if (weaponBehind) paintWeapon();
    if (backView) {
      paintFarArm();
      paintNearArm();
      drawBody(ctx, live, torsoShift);
    } else {
      paintFarArm();
      drawBody(ctx, live, torsoShift);
      if (!weaponBehind) paintWeapon();
      paintNearArm();
    }
    ctx.restore();

    if (!reachable) {
      ctx.save();
      ctx.fillStyle = '#ff8080';
      ctx.font = '10px sans-serif';
      ctx.fillText('握持不可达', -42, size === 2 ? 48 : 32);
      ctx.restore();
    }
  }

  return {
    source: '双手刀剑候选 · 实时渲染',
    get duration() {
      return BASE_ACTIONS[state.action]?.duration ?? 1.8;
    },
    get summary() {
      const template = TEMPLATES[state.templateId];
      return `${asset.name} · ${template?.name ?? state.templateId} · 双手占用（无盾）`;
    },
    paint(ctx, t) {
      render(ctx, (view, size) => paintTile(ctx, view, size, t));
    },
    dispose() {
      abort.abort();
      cameraCache.clear();
      calibrationCache.clear();
    },
  };
}
