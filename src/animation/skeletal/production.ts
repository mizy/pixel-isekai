import { groundAngle, usesSingleSword } from './one-hand';
import { guildMotions, lessonMotion, arrivalMotion, actorProduction, type HumanoidSkin } from '../../assets';
import { oblique, sampleAction, type FramePose } from '../transitions/action';
import { sampleHumanoid, SWORD_REACH, type SkinLayer } from './humanoid';
import type { Point } from './pose';

const clips: Readonly<Record<string, number[][][]>> = Object.freeze({
  ...actorProduction.clips,...guildMotions,'right-stumble':lessonMotion,'right-arrival':arrivalMotion,
});
const loop = (n: number) => n - Math.floor(n);
function select(pose: FramePose) {
  const a = sampleAction(pose);
  const dir = oblique(pose) ?? (pose.dir === 'left' ? 'right' : pose.dir);
  let action: string = a.action,
    t = a.phase;
  if (pose.customClip) {
    action = pose.customClip.id;
    const key=dir+'-'+action;
    if(Object.hasOwn(guildMotions,key))return {
      key,cut:true,t:Math.max(0,Math.min(1,pose.customClip.seconds*10/(clips[key].length-1))),
    };
    if(action==='arrival'&&dir==='right')return {
      key:'right-arrival',cut:true,t:Math.min(1,Math.max(0,pose.customClip.seconds/6.8)),
    };
    t = (pose.customClip.seconds * 25) / (clips[dir + '-' + action]?.length || 1);
  } else if (pose.kick !== undefined) {
    action = 'kick';
    t = pose.kick;
  } else if (action === 'strike') {
    if (pose.swordMotion || usesSingleSword(pose)) {
      const stage = pose.stage === 2 ? 2 : pose.stage === 1 ? 1 : 0;
      return {
        key: pose.swordForm==='stumble' && dir==='right' && stage===0 ? 'right-stumble' : dir + '-cut' + stage,
        t: Math.max(0, Math.min(1, ((pose.strike ?? 0) + 1) / 2)),
        cut: true,
      };
    }
    action = 'attack';
    const strike = pose.strike ?? 0;
    t = 0.4 + strike * (strike < 0 ? 0.4 : 0.6);
  } else if (action === 'jump') {
    // Keep takeoff, tuck and landing compression on the authored 24-frame rig.
    const u=a.jumpPhase;
    return {key:dir+'-jump',cut:true,t:.86*u+.14*Math.max(0,(u-.88)/.12)*(pose.jumpAttack?0:1)};
  }
  else if (action === 'cast') t = a.cast;
  else if (pose.defense) {
    action = pose.defense.kind === 'dodge' ? 'dash' : 'guard';
    t = pose.defense.kind === 'guard' ? pose.defense.progress * 0.4 : pose.defense.progress;
  } else if (action === 'dash') t = 0.4;
  else if (a.hurt > 0) {
    action = 'hurt';
    t = 1 - a.hurt;
  } else if (action === 'idle') t = loop((a.time * 25) / 40);
  else if (action === 'walk' && pose.sprint) action = 'run';
  return { key: dir + '-' + action, t };
}

// Sword tracks preserve bone order, including the contact frame.
function sampleBone(clip: NonNullable<FramePose['swordMotion']>['frames'], at: number, bone: number) {
  const index = Math.floor(at);
  const row = clip[index][bone],
    next = clip[index + 1]?.[bone];
  if (!next) return row;
  return row.map((v, k) => (k >= 1 && k <= 3 ? v + (next[k] - v) * (at - index) : v));
}

export function productionPose(
  source: HTMLImageElement,
  skin: HumanoidSkin,
  cell: number,
  pose: FramePose,
  origin: Point,
  size: number,
) {
  const pick = select(pose);
  if (!pick || !Number.isFinite(pick.t)) return;
  const table = actorProduction.parts;
  const clip = pick.cut && !pose.customClip && pose.swordMotion ? pose.swordMotion.frames : clips[pick.key];
  if (!clip) return;
  const at = pick.t * (clip.length - (pick.cut ? 1 : 0));
  const index = Math.min(clip.length - 1, Math.max(0, Math.floor(at)));
  const frame = pick.cut ? clip[index].map((_, i) => sampleBone(clip, at, i)) : clip[index];
  // Extend the rig's short hop through the flight interval only. Both the
  // feet and the grip move together, leaving the world shadow at ground level.
  const flight=pose.jump===undefined?0:Math.max(0,Math.min(1,(pose.jump-.13)/.77));
  const dive=pose.jumpAttack&&usesSingleSword(pose);
  const path=dive&&flight>.5?.5+.5*Math.pow(2*flight-1,1.55):flight;
  const lift=4*path*(1-path)*size*.89;
  const live = sampleHumanoid(skin, pose, origin, size, true);
  const sign = pose.dir === 'left' ? -1 : 1,
    unit = size / 1130;
  const layers: SkinLayer[] = [];
  let nearHand = live.nearHand,
    farHand = live.farHand;
  const rigidSword =
    usesSingleSword(pose) && !oblique(pose) &&
    (pose.dir === 'left' || pose.dir === 'right');
  let swordTip: Point | undefined;
  function attach(blade: SkinLayer, grip: Point) {
    if (!rigidSword) return { ...blade, ...grip };
    // Side view has no depth projection. Pivot at the HD wrist and leave a pixel of ground clearance.
    const scaleY = Math.abs(blade.scaleX) * SWORD_REACH;
    const length = (blade.part.tipLength ?? blade.part.pivotY) * scaleY;
    const clearance = origin.y - grip.y - Math.abs(blade.scaleX);
    const rotation = groundAngle(blade.rotation, clearance, length);
    if (blade.name === 'near-blade') {
      swordTip = { x: grip.x + length * Math.sin(rotation), y: grip.y - length * Math.cos(rotation) };
    }
    return { ...blade, ...grip, scaleY, rotation };
  }
  for (const [partId, u, v, r, sx, sy, pivotX, pivotY, alpha] of frame) {
    const { id, slot, variants } = table[partId];
    const tone =
      slot === 'coat'
        ? (pose.clothing?.coat ?? (cell === 1 ? 'silver' : undefined))
        : slot === 'trousers'
          ? pose.clothing?.trousers
          : undefined;
    const [x, y, width, height] = variants[tone === 'silver' ? 1 : tone === 'ember' ? 2 : 0];
    const rotation = (sign * r * Math.PI) / 180,
      scaleX = sign * sx * unit * 2,
      scaleY = sy * unit * 2;
    const layer = {
      name: id,
      binding: 'dawn',
      source,
      part: { x, y, width, height, pivotX, pivotY, u, v },
      x: origin.x + sign * (u - 576) * unit,
      y: origin.y + (v - 1320) * unit - lift,
      rotation,
      scaleX,
      scaleY,
      alpha,
    };
    if (id === 'nearHand' || id === 'farHand' || id === 'fist') {
      const near = id !== 'farHand',
        offset = (height * (id === 'fist' ? 0.53 : 0.8) - pivotY) * scaleY;
      const grip = { x: layer.x - Math.sin(rotation) * offset, y: layer.y + Math.cos(rotation) * offset };
      if (near) nearHand = grip;
      else farHand = grip;
      const blade = live.layers.find((l) => l.name === (near ? 'near-blade' : 'far-blade'));
      if (blade) layers.push(attach(blade, grip));
    }
    layers.push(layer);
  }
  const delta = { x: nearHand.x - live.nearHand.x, y: nearHand.y - live.nearHand.y };
  const shift = <T extends Point>(p: T) => ({ ...p, x: p.x + delta.x, y: p.y + delta.y });
  const handIndex = pick.cut && pose.jump===undefined ? frame.findIndex(([id]) => table[id].id === 'nearHand') : -1;
  const echoes = live.echoes.map((edge) => {
    if (handIndex < 0 || edge.sampledStrike === undefined) return shift(edge);
    const [id, x, y, r, , sy, , py] = sampleBone(
      clip,
      ((edge.sampledStrike + 1) / 2) * (clip.length - 1),
      handIndex,
    );
    const length = (table[id].variants[0][3] * 0.8 - py) * sy * 2;
    const angle = (r * Math.PI) / 180;
    return attach(edge, {
      x: origin.x + sign * (x - 576 - Math.sin(angle) * length) * unit,
      y: origin.y + (y - 1320 + Math.cos(angle) * length) * unit,
    });
  });
  const tip = swordTip ?? (live.tip && shift(live.tip));
  return {
    ...live,
    layers,
    nearHand,
    farHand,
    tip,
    cast: tip ?? { x: (nearHand.x + farHand.x) / 2, y: (nearHand.y + farHand.y) / 2 },
    echoes,
    joints: { ...live.joints, nearHand, farHand, tip },
  };
}
