import { ACTION_NAMES, BASE_ACTIONS, sampleBasicMotion } from '../../../../art-source/animation/combat/two-handed/motion.mjs';
export function computeCameraFraming(options = {}) {
  const actions = options.actions ?? ACTION_NAMES;
  const samples = options.samples ?? 24;
  const pad = options.padding ?? 8;
  if (!Number.isFinite(samples) || samples < 2) throw new RangeError('samples must be >= 2');
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let frames = 0;
  const include = (point) => {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
      throw new RangeError('non-finite frame point');
    }
    if (point.x < minX) minX = point.x;
    if (point.x > maxX) maxX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.y > maxY) maxY = point.y;
  };
  for (const action of actions) {
    if (!BASE_ACTIONS[action]) throw new RangeError(`unknown base action: ${action}`);
    for (let i = 0; i < samples; i++) {
      const phase = i / samples;
      const frame = sampleBasicMotion({ ...options, action, phase });
      frames++;
      include(frame.origin);
      include(frame.rig.weapon.tip);
      include(frame.rig.weapon.pommel);
      include(frame.rig.weapon.mainGrip);
      include(frame.rig.weapon.offGrip);
      include(frame.rig.joints.main.elbow);
      include(frame.rig.joints.main.wrist);
      include(frame.rig.joints.off.elbow);
      include(frame.rig.joints.off.wrist);
      include(frame.anchors.head);
      include(frame.anchors.hips.center);
      include(frame.anchors.feet.left);
      include(frame.anchors.feet.right);
      include({ x: frame.shadow.x - frame.shadow.rx, y: frame.shadow.y - frame.shadow.ry });
      include({ x: frame.shadow.x + frame.shadow.rx, y: frame.shadow.y + frame.shadow.ry });
      include({ x: frame.origin.x, y: frame.origin.y - (frame.height + frame.jumpApex) });
    }
  }
  return Object.freeze({
    minX: minX - pad,
    maxX: maxX + pad,
    minY: minY - pad,
    maxY: maxY + pad,
    width: maxX - minX + 2 * pad,
    height: maxY - minY + 2 * pad,
    frames,
    samples,
  });
}
