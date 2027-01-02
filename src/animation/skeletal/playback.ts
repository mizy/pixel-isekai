import { costumeLayers } from './assembly';
import type { ActorSheets, BoundActorRig, HumanoidPart, RigMotion } from '../../assets';
import { ACTOR_ATLAS as atlas, type Dir } from '../../data';
import { sampleAction, type FramePose } from '../transitions/action';
import type { articulateHumanoid, SkinLayer } from './humanoid';
import { RIG_REFERENCE_SIZE, rigOrigin, poseFor, solveRigMotion, type MotionNode } from './motion';
import type { Point } from './pose';

type MotionSample = Readonly<{ actor: BoundActorRig; clip: RigMotion; frame: number; driven: boolean }>;

function timed(clip: RigMotion, seconds: number) {
  const t = Math.max(0, seconds);
  return clip.loop ? (t % (clip.frames / clip.fps)) * clip.fps : Math.min(clip.frames - 1, t * clip.fps);
}

// An exact baked clip wins. An idle fallback must never mask a newly authored gesture.
export function requestedMotion(sheets: ActorSheets, cell: number, pose: FramePose): MotionSample | undefined {
  const actor = sheets.rigs?.find(cell);
  if (!actor) return;
  const custom = pose.customClip;
  if (custom && Number.isFinite(custom.seconds)) {
    if (sheets.clips?.find(cell, 'custom:' + custom.id)) return;
    const clip = actor.motion(custom.id);
    if (clip) return { actor, clip, frame: timed(clip, custom.seconds), driven: false };
  }
  // A custom-only package must not take over an existing hero or resident.
  if (!actor.resident) return;
  const a = sampleAction(pose);
  if (sheets.clips?.find(cell, a.action)) return;
  const action =
    a.action === 'walk' && pose.sprint
      ? 'run'
      : a.action === 'strike'
        ? 'strike' + (1 + (pose.stage ?? 0))
        : a.action;
  if (a.action === 'idle' && sheets.clips?.find(cell, 'custom:idle')?.resident) return;
  if (
    action === 'walk' &&
    sheets.clips?.find(cell, 'custom:idle')?.resident &&
    sheets.clips.find(cell, 'custom:walk')
  )
    return;
  const clip = actor.motion(action) ?? (action === 'run' ? actor.motion('walk') : undefined);
  if (!clip) {
    const idle = actor.motion('idle');
    if (!idle || sheets.clips?.find(cell, 'custom:idle')?.resident) return;
    return { actor, clip: idle, frame: timed(idle, a.time), driven: false };
  }
  const end = clip.frames - 1;
  let frame = timed(clip, a.time);
  if (a.action === 'walk') frame = a.phase * (clip.loop ? clip.frames : end);
  if (a.action === 'jump') frame = end * a.jumpPhase;
  if (a.action === 'cast') frame = end * a.cast;
  if (a.action === 'guard' || a.action === 'dodge') frame = end * a.phaseOfDefense;
  if (a.action === 'strike') {
    const hit = Math.max(1, Math.round(end * 0.45));
    const phase = Math.max(-1, Math.min(1, pose.strike ?? 0));
    frame = hit + phase * (phase < 0 ? hit : end - hit);
  }
  return { actor, clip, frame, driven: clip.base === action };
}

function partFor(node: MotionNode, dir: Dir): HumanoidPart | undefined {
  const { image, hidden, pivotX, pivotY } = node.definition;
  if (hidden) return;
  if (!image) return node.layer?.part;
  const strip = image.width === 192 && image.height === 64;
  const x = image.x + (strip ? (dir === 'up' ? 128 : dir === 'down' ? 0 : 64) : 0);
  return { x, y: image.y, width: strip ? 64 : image.width, height: image.height, pivotX, pivotY, u: 0, v: 0 };
}

export function playRig(
  sample: MotionSample,
  input: FramePose,
  feet: Point,
  width: number,
  sheets?: ActorSheets,
): ReturnType<typeof articulateHumanoid> {
  const { actor, clip, frame, driven } = sample;
  const { dir } = input;
  const pose = driven
    ? { ...input, weapon: input.weapon ?? (actor.weapon === 'none' ? undefined : actor.weapon) }
    : undefined;
  const library = sheets?.assembly;
  const recipe = library?.cells[actor.cell === 1 ? 0 : actor.cell];
  const rest = pose ?? { ...poseFor(actor.weapon, clip, frame, dir), aimAngle: input.aimAngle };
  const atoms = library && recipe
    ? costumeLayers(library, recipe, { ...rest, wardrobe: input.wardrobe }, rigOrigin,
        RIG_REFERENCE_SIZE, undefined, undefined, sheets?.production, actor.cell === 1 ? 1 : 0)
    : undefined;
  // Front and rear templates can label opposite screen sides as near.
  const near = atoms?.find((l) => l.name === 'nearArm');
  const far = atoms?.find((l) => l.name === 'farArm');
  const reverse = (dir === 'down' || dir === 'up') && near && far && near.x < far.x;
  const boneOf = (name: string) => binding(reverse
    ? name.replace(/^(near|far)(?=Arm|Hand|Sleeve|Forearm|palm)/, (side) => side === 'near' ? 'far' : 'near')
    : name);
  const pivots = new Map<string, SkinLayer>();
  for (const part of atoms ?? []) {
    const name = boneOf(part.name);
    if (!pivots.has(name) || /^(body|head|nearArm|farArm|nearForearm|farForearm)$/.test(part.name))
      pivots.set(name, part);
  }
  const { rig, order, solved, joints: j } =
    solveRigMotion(actor.skin, actor, clip, frame, dir, rest, input.aimAngle, pivots);
  const factor = width / (atoms ? RIG_REFERENCE_SIZE : atlas.cell);
  const world = (p: Point) => ({
    x: feet.x + (p.x - rigOrigin.x) * factor,
    y: feet.y + (p.y - rigOrigin.y) * factor,
  });
  const layers: SkinLayer[] = [];
  for (const name of order) {
    const node = solved.get(name)!;
    if (atoms && node.layer && !node.definition.image && !name.endsWith('-blade')) {
      if (!node.definition.hidden)
        for (const atom of atoms) {
          if (boneOf(atom.name) !== name) continue;
          const chest = atom.chest && {
            chestLeft: world(node.transform(atom.chest.chestLeft)),
            chestRight: world(node.transform(atom.chest.chestRight)),
          };
          layers.push({
            ...atom,
            ...(chest && { chest }),
            ...world(node.transform(atom)),
            rotation: atom.rotation + node.delta,
            scaleX: atom.scaleX * factor,
            scaleY: atom.scaleY * factor,
          });
        }
      continue;
    }
    const part = partFor(node, dir);
    if (!part) continue;
    const sx = node.layer?.scaleX ?? ((dir === 'left' ? -1 : 1) * RIG_REFERENCE_SIZE) / atlas.cell;
    const sy = node.layer?.scaleY ?? RIG_REFERENCE_SIZE / atlas.cell;
    layers.push({
      name,
      part,
      ...world(node),
      rotation: node.rotation,
      scaleX: sx * factor,
      scaleY: sy * factor,
      alpha: 1,
    });
  }
  // Motion-only clips inherit the same occlusion order as the base cycle.
  if (atoms && !actor.bones.some((b) => b.image || (b.order && b.order !== 'auto'))) {
    const depth = new Map(atoms.map((atom, i) => [atom.part, i]));
    layers.sort((a, b) => (depth.get(a.part) ?? 0) - (depth.get(b.part) ?? 0));
  }
  const echoes: SkinLayer[] = [];
  const blade = solved.get('near-blade');
  if (blade && !blade.definition.hidden && !blade.definition.image)
    for (const edge of rig.echoes) {
      echoes.push({
        ...edge,
        ...world(blade.transform(edge)),
        rotation: edge.rotation + blade.delta,
        scaleX: edge.scaleX * factor,
        scaleY: edge.scaleY * factor,
      });
    }
  const joints = {
    head: world(j.head),
    chest: world(j.chest),
    hips: world(j.hips),
    tip: j.tip && world(j.tip),
    nearHand: world(j.nearHand),
    nearShoulder: world(j.nearShoulder),
    nearElbow: world(j.nearElbow),
    nearHip: world(j.nearHip),
    nearKnee: world(j.nearKnee),
    nearFoot: world(j.nearFoot),
    farHand: world(j.farHand),
    farShoulder: world(j.farShoulder),
    farElbow: world(j.farElbow),
    farHip: world(j.farHip),
    farKnee: world(j.farKnee),
    farFoot: world(j.farFoot),
  };
  return {
    ...joints,
    joints,
    cast: world(j.cast),
    layers,
    echoes,
    sheet: rig.sheet,
    shadow: rig.shadow,
    flash: !!input.flash,
    trail: rig.trail * factor,
  };
}

function binding(name: string) {
  if (['head', 'hair', 'hat', 'hairBack'].includes(name)) return 'head';
  if (['body', 'neck', 'torso'].includes(name)) return 'torso';
  if (name === 'pelvis' || name.startsWith('skirt') || name === 'pants') return 'coat';
  if (name === 'cape' || name === 'back') return 'torso';
  if (!/^(near|far)/.test(name)) return name;
  const side = name.startsWith('near') ? 'near-' : 'far-';
  if (/Arm$|Sleeve$/.test(name)) return side + 'sleeve';
  if (/Hand|Forearm|Sleeve-cuff|palm/.test(name)) return side + 'glove';
  if (/Boot|Shin|Shoe|Calf|Cuff|Foot/.test(name)) return side + 'boot';
  return side + 'thigh';
}
