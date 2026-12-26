// Physical bodies only. Columns after the joint names are radius (px),
// relative mass and allowed rotation either side of the sampled local pose (deg).
const bodies = [
  ['hips', 'farHip', 'nearHip', 5, 12, 180],
  ['torso', 'hips', 'chest', 7, 24, 40],
  ['head', 'chest', 'head', 8, 10, 50],
  ...['near', 'far'].flatMap(side => [
    [side + '-sleeve', side + 'Shoulder', side + 'Elbow', 3, 4, 135],
    [side + '-glove', side + 'Elbow', side + 'Hand', 3, 3, 85],
    [side + '-thigh', side + 'Hip', side + 'Knee', 4, 9, 90],
    [side + '-boot', side + 'Knee', side + 'Foot', 4, 6, 80],
  ]),
];

function copyPoint(point, name) {
  if (!Number.isFinite(point?.x) || !Number.isFinite(point?.y)) {
    throw new RangeError('Invalid joint ' + name);
  }
  return { x: point.x, y: point.y };
}

function wrap(angle) {
  return ((angle + 180) % 360 + 360) % 360 - 180;
}

// Snapshot the solved renderer pose. The editor root is a placement control.
// Local limits use continuous angles around localAngle, even across +/-180.
export function buildRagdoll(project, sample) {
  const definitions = new Map(project.bones.map(b => [b.id, b]));
  const pose = new Map(sample.bones.map(b => [b.id, b.angle]));
  const joints = {};
  const bones = [];
  for (const [id, from, to, radius, mass, range] of bodies) {
    const definition = definitions.get(id);
    if (!definition) throw new RangeError('Missing bone ' + id);
    const parent = id === 'hips' ? null : definition.parent;
    const parentBody = bones.find(b => b.id === parent);
    if (id !== 'hips' && !parentBody) throw new RangeError('Invalid parent ' + id);
    const angle = pose.get(id);
    if (!Number.isFinite(angle)) throw new RangeError('Invalid angle ' + id);
    const localAngle = wrap(angle - (parentBody?.angle ?? 0));
    joints[from] ??= copyPoint(sample.joints[from], from);
    joints[to] ??= copyPoint(sample.joints[to], to);
    bones.push({
      id, parent, anchor: id === 'hips' ? 'hips' : from,
      angle, localAngle, limits: { min: localAngle - range, max: localAngle + range },
      mass, capsule: { from, to, radius:radius*(sample.scale??1) },
    });
  }
  const sockets = ['near', 'far'].map(side => {
    const bone = side + '-glove';
    const joint = side + 'Hand';
    return { bone, joint, ...joints[joint], angle: pose.get(bone) };
  });
  return {
    version: 1,
    coordinates: {
      width: 128, height: 128, origin: 'top-left', x: 'right', y: 'down',
      length: 'px', angle: 'degrees clockwise from +x (world bone frame)',
      localAngle: 'relative to parent, hips relative to world', mass: 'relative',
    },
    joints, bones, sockets,
  };
}

const hz = 60;
const clamp = (v, max) => Math.max(0, Math.min(v, max));

function constrain({ a, b, length }) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distance = Math.hypot(dx, dy);
  if (!distance) return;
  const correction = (distance - length) / distance;
  const share = b.mass / (a.mass + b.mass);
  a.x += dx * correction * share;
  a.y += dy * correction * share;
  b.x -= dx * correction * (1 - share);
  b.y -= dy * correction * (1 - share);
}

// Stateless stick preview. Distance constraints preserve limb lengths and
// brace the shoulder and hip offsets. Angular stops are for the exported rig.
export function simulateRagdoll(rig, seconds) {
  if (!Number.isFinite(seconds) || seconds < 0 || seconds > 3600) {
    throw new RangeError('Expected preview time in seconds from 0 to 3600');
  }
  const points = Object.fromEntries(Object.entries(rig.joints).map(([name, point]) => {
    const { x, y } = copyPoint(point, name);
    // A small sideways impulse breaks the symmetry of a perfectly upright pose.
    const kick = (y - rig.joints.hips.y) * 1.6 / hz;
    return [name, { x, y, previousX: x - kick, previousY: y, mass: 0 }];
  }));
  function link(from, to) {
    const a = points[from];
    const b = points[to];
    return { a, b, length: Math.hypot(b.x - a.x, b.y - a.y) };
  }
  const segments = rig.bones.map(({ capsule, mass }) => {
    const edge = link(capsule.from, capsule.to);
    edge.a.mass += mass / 2;
    edge.b.mass += mass / 2;
    return edge;
  });
  const constraints = [...segments, link('nearShoulder', 'farShoulder')];
  for (const side of ['near', 'far']) {
    for (const center of ['hips', 'chest']) {
      constraints.push(link(center, side + 'Hip'), link(center, side + 'Shoulder'));
    }
  }
  const particles = Object.values(points);
  function bound(p) {
    p.x = clamp(p.x, 128);
    p.y = clamp(p.y, 112);
  }
  particles.forEach(bound);
  const steps = Math.floor(seconds * hz);
  for (let step = 0; step < steps; step++) {
    for (const p of particles) {
      const vx = (p.x - p.previousX) * (p.y >= 112 ? 0.65 : 0.99);
      const vy = (p.y - p.previousY) * 0.99;
      p.previousX = p.x;
      p.previousY = p.y;
      p.x += vx;
      p.y += vy + 400 / (hz * hz);
    }
    for (let pass = 0; pass < 12; pass++) {
      constraints.forEach(constrain);
      particles.forEach(bound);
    }
  }
  return segments.map(({ a, b }) => ({ x1: a.x, y1: a.y, x2: b.x, y2: b.y }));
}
