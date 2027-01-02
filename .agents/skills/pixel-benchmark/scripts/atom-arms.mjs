import { coverage, distance, union, size } from './atom-layers.mjs';
const round = (x) => (Number.isFinite(x) ? +x.toFixed(3) : null);
function centre(mask) {
  let x = 0,
    y = 0;
  for (const p of mask) {
    x += (p % size) + 0.5;
    y += Math.floor(p / size) + 0.5;
  }
  return { x: x / mask.size, y: y / mask.size };
}
// Touching diagonal pixels are connected, as in the silhouette flood fill.
function connected(palm, sleeve) {
  if (!sleeve?.size) return false;
  for (const p of palm)
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = (p % size) + dx;
        if (x >= 0 && x < size && sleeve.has(p + dx + dy * size)) return true;
      }
  return false;
}
export function armReview(frame, dir, running) {
  const torso = union(frame, 'body', 'skirt');
  const elbowOf = (side) =>
    frame.layers.find((l) => l.group === side + 'Forearm')?.layer ??
    frame.layers.find((l) => l.group === side + 'Sleeve-cuff')?.layer ??
    frame.layers.find((l) => l.group === side + 'Hand')?.layer;
  const problems = [],
    arms = {};
  const oblique = !['up', 'down'].includes(dir);
  for (const side of ['far', 'near']) {
    const a = side + 'Arm',
      b = side + 'Hand',
      arm = union(frame, a, side + 'Sleeve'),
      forearm = side + 'Forearm',
      cuff = side + 'Sleeve-cuff',
      palmLayer = side + '-palm',
      hand = union(frame, b, cuff, palmLayer, forearm);
    const shoulder = frame.layers.find((l) => l.group === a)?.layer,
      elbow = elbowOf(side);
    const flag = (reason, bone = b) =>
      problems.push({
        bone,
        reason,
        severity: [
          'check-depth-at-crossing',
          'short-upper-arm',
          'short-forearm',
          'trailing-elbow-wrist',
          'receding-hand-over-sleeve',
          'buried-forearm',
        ].includes(reason)
          ? 'review'
          : 'error',
      });
    if (!arm?.size || !hand?.size || !shoulder || !elbow) {
      flag('missing-limb');
      continue;
    }
    const sleeve = frame.groups[forearm] ?? frame.groups[cuff] ?? frame.groups[b];
    const palmMask = frame.groups[forearm] || frame.groups[cuff] ? frame.groups[b] : frame.groups[palmLayer];
    if (palmMask && !connected(palmMask, sleeve)) flag('open-wrist');
    const length = Math.hypot(shoulder.x - elbow.x, shoulder.y - elbow.y);
    const palm = centre(hand),
      vx = palm.x - elbow.x,
      vy = palm.y - elbow.y;
    const forward = dir.endsWith('w') || dir === 'left' ? -1 : 1;
    const dx = (forward * (elbow.x - shoulder.x)) / length;
    const reach = (2 * Math.hypot(vx, vy)) / length;
    const flex = (Math.atan2(forward * vx, vy) * 180) / Math.PI;
    const jointGap = Math.max(distance(hand, elbow.x, elbow.y), distance(arm, elbow.x, elbow.y));
    const shoulderGap = Math.max(
      distance(arm, shoulder.x, shoulder.y),
      distance(torso, shoulder.x, shoulder.y),
    );
    const common = coverage(arm, hand),
      overlap = common / Math.min(arm.size, hand.size);
    const visible = (mask) =>
      [...mask].filter((p) => [b, cuff, palmLayer, forearm].includes(frame.layers[frame.owner[p] - 1]?.group)).length;
    const visibleHand = visible(hand) / hand.size;
    const torsoOverlap = coverage(hand, torso);
    const inFront = visible([...hand].filter((p) => torso.has(p)));
    const jointFront = visible([...hand].filter((p) => arm.has(p)));
    // The two hands share a motion cycle. At a crossing neither is known to be behind.
    const opposite = elbowOf(side === 'far' ? 'near' : 'far');
    const scaleRatio = opposite ? Math.abs(elbow.scaleY / opposite.scaleY) : 1;
    const away = dir === 'up' && running && scaleRatio < 0.94;
    const ambiguous = dir === 'up' && running && Math.abs(scaleRatio - 1) <= 0.06;
    if (ambiguous && inFront >= 3 && inFront / torsoOverlap > 0.4) flag('check-depth-at-crossing');
    const upperCross = coverage(arm, torso);
    const upperFront = [...arm].filter(
      (p) => torso.has(p) && [a, side + 'Sleeve'].includes(frame.layers[frame.owner[p] - 1]?.group),
    ).length;
    if (length < 3 || jointGap > Math.max(2, length * 0.28)) flag('elbow-pivot');
    if (shoulderGap > Math.max(3, length * 0.58)) flag('shoulder-pivot', a);
    if (!common && jointGap > 1.5) flag('open-elbow');
    if (overlap > 0.52) flag('buried-forearm');
    if (away && jointFront >= 3 && jointFront / common > 0.5) flag('receding-hand-over-sleeve');
    if ((away || (oblique && side === 'far')) && inFront >= 3 && inFront / torsoOverlap > 0.4)
      flag('hand-over-torso');
    if (oblique && side === 'far' && upperFront >= 3 && upperFront / upperCross > 0.4)
      flag('far-arm-over-torso', a);
    if (oblique && side === 'near' && upperCross > arm.size * 0.24 && upperFront === 0 && visibleHand < 0.5)
      flag('near-arm-behind', a);
    if (
      running &&
      ['se', 'sw', 'left', 'right'].includes(dir) &&
      side === 'near' &&
      dx < -0.65 &&
      flex < 12 &&
      visibleHand > 0.5
    )
      flag('trailing-elbow-wrist');
    if (running && dir === 'down' && reach > 1.85 && overlap > 0.15) flag('short-upper-arm', a);
    if (!oblique && !away && reach < 0.65 && visibleHand > 0.65) flag('short-forearm');
    arms[side] = {
      length: round(length),
      reach: round(reach),
      flex: round(flex),
      jointGap: round(jointGap),
      shoulderGap: round(shoulderGap),
      overlap: round(overlap),
      visibleHand: round(visibleHand),
      torsoOverlap,
      inFront,
      jointFront,
      common,
      away,
      scaleRatio: round(scaleRatio),
    };
  }
  return { arms, problems };
}
