import type { BoundActorRig, HumanoidSkin, RigBone, RigMotion, RigRegion } from '../../assets';
import type { Dir } from '../../data';
import type { FramePose } from '../transitions/action';
import { articulateHumanoid, type SkinLayer } from './humanoid';
import type { Point } from './pose';
import { rigBinding, rigDrawOrder, rigView, sampleRigKey } from './tracks';

// The editor and the real-time player share this one local coordinate system.
export const RIG_REFERENCE_SIZE = 86;
export const rigOrigin = Object.freeze({ x: 64, y: 103 });
const foot = rigOrigin;
const degrees = Math.PI / 180;
const point = (x: number, y: number) => ({ x, y });
type Rig = ReturnType<typeof articulateHumanoid>;
type RigProject<T> = Readonly<{ weapon: BoundActorRig['weapon']; bones: readonly RigBone<T>[] }>;
type Reference = Point & Readonly<{ rotation: number }>;
export type MotionNode<T = RigRegion> = Reference &
  Readonly<{
    id: string;
    angle: number;
    delta: number;
    reference: Reference;
    transform: (p: Point) => Point;
    parentAngle: number;
    definition: RigBone<T>;
    layer?: SkinLayer;
  }>;

export function poseFor(weapon: BoundActorRig['weapon'], clip: RigMotion, frame: number, dir: Dir) {
  const t = frame / (clip.loop ? clip.frames : clip.frames - 1);
  const base = clip.base;
  const pose: FramePose = {
    dir,
    time: (t * Math.PI * 2) / 3,
    phase: 0,
    stride: t,
    moving: base === 'walk' || base === 'run',
    sprint: base === 'run',
    weapon: weapon === 'none' ? undefined : weapon,
  };
  if (base.startsWith('strike')) {
    const hit = Math.max(1, Math.round((clip.frames - 1) * 0.45));
    pose.stage = Number(base.at(-1)) - 1;
    pose.strike = frame < hit ? frame / hit - 1 : (frame - hit) / Math.max(1, clip.frames - hit - 1);
  }
  if (base === 'guard' || base === 'dodge')
    pose.defense = { kind: base, progress: base === 'guard' ? Math.min(1, t * 4, (1 - t) * 4) : t };
  if (base === 'cast' || base === 'jump') pose[base] = t;
  if (base === 'dash') pose.dash = t > 0.12 && t < 0.87;
  return pose;
}

function rotate(x: number, y: number, r: number) {
  return point(x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r));
}

// Parent-relative corrections over the sampled game pose. Inherit each delta once.
function arrange<T>(project: RigProject<T>, clip: RigMotion, frame: number, rig: Rig, dir: Dir, pivots?: ReadonlyMap<string, SkinLayer>) {
  const sign = dir === 'left' ? -1 : 1;
  const layers = new Map(rig.layers.map((layer) => [layer.name, layer]));
  const raw = new Map<string, Reference>(layers);
  raw.set('root', { ...foot, rotation: 0 });
  raw.set('hips', { ...rig.joints.hips, rotation: 0 });
  pivots?.forEach((point, name) => raw.set(name, point));
  const solved = new Map<string, MotionNode<T>>();
  for (const definition of project.bones) {
    const b = rigBinding(definition, dir);
    const parent = b.parent === null ? undefined : solved.get(b.parent);
    // Children of a glove attach at the palm rather than the elbow pivot.
    const palm =
      b.parent === 'near-glove' ? rig.joints.nearHand : b.parent === 'far-glove' ? rig.joints.farHand : null;
    const reference =
      raw.get(b.id) ?? (palm ? { ...palm, rotation: 0 } : parent?.reference) ?? raw.get('root')!;
    const anchor = parent?.reference ?? foot;
    const offset = rotate(reference.x - anchor.x, reference.y - anchor.y, parent?.delta ?? 0);
    const key = sampleRigKey(clip, b.id, frame);
    const local = sampleRigKey(clip, b.id, frame, rigView(dir));
    const translation = rotate((b.x + key.x + local.x) * sign, b.y + key.y + local.y, parent?.rotation ?? 0);
    const delta = (parent?.delta ?? 0) + (b.angle + key.angle + local.angle) * degrees * sign;
    const rotation = reference.rotation + delta;
    const x = (parent?.x ?? foot.x) + offset.x + translation.x;
    const y = (parent?.y ?? foot.y) + offset.y + translation.y;
    const transform = (pt: Point) => {
      const v = rotate(pt.x - reference.x, pt.y - reference.y, delta);
      return point(x + v.x, y + v.y);
    };
    solved.set(b.id, {
      id: b.id,
      x,
      y,
      angle: rotation / degrees,
      rotation,
      delta,
      reference,
      transform,
      parentAngle: (parent?.rotation ?? 0) / degrees,
      definition: b,
      layer: layers.get(b.id),
    });
  }
  return solved;
}

function anchors<T>(rig: Rig, solved: ReadonlyMap<string, MotionNode<T>>) {
  const j = rig.joints;
  const move = (id: string, p: Point) => solved.get(id)!.transform(p);
  const nearHand = move('near-glove', j.nearHand);
  const farHand = move('far-glove', j.farHand);
  return {
    head: move('head', j.head),
    chest: move('torso', j.chest),
    hips: move('hips', j.hips),
    nearHand,
    farHand,
    cast: point((nearHand.x + farHand.x) / 2, (nearHand.y + farHand.y) / 2),
    nearShoulder: move('near-sleeve', j.nearShoulder),
    farShoulder: move('far-sleeve', j.farShoulder),
    nearElbow: move('near-glove', j.nearElbow),
    farElbow: move('far-glove', j.farElbow),
    nearHip: move('near-thigh', j.nearHip),
    farHip: move('far-thigh', j.farHip),
    nearKnee: move('near-boot', j.nearKnee),
    farKnee: move('far-boot', j.farKnee),
    nearFoot: move('near-boot', j.nearFoot),
    farFoot: move('far-boot', j.farFoot),
    ...(j.tip && !solved.get('near-blade')!.definition.hidden ? { tip: move('near-blade', j.tip) } : {}),
  };
}

// Fractional frames retain the exact authoring keys, including the last-to-first seam.
export function solveRigMotion<T>(
  skin: HumanoidSkin,
  project: RigProject<T>,
  clip: RigMotion,
  frame: number,
  dir: Dir,
  driven?: FramePose,
  aimAngle?: number,
  pivots?: ReadonlyMap<string, SkinLayer>,
) {
  const pose = driven ?? { ...poseFor(project.weapon, clip, frame, dir), aimAngle };
  const rig = articulateHumanoid(skin, pose, foot, RIG_REFERENCE_SIZE);
  const nodes = arrange(project, clip, frame, rig, dir, pivots);
  const order = rigDrawOrder(rig.layers, nodes);
  return {
    rig,
    pose,
    solved: nodes as ReadonlyMap<string, MotionNode<T>>,
    order: order as readonly string[],
    joints: anchors(rig, nodes),
  } as const;
}
