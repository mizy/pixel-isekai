import {weaponPose} from '../../data';
import { groundAngle, swordBody, usesSingleSword } from './one-hand';
import { ACTION_SAMPLING, WEAPON_BY_ID } from '../../data';
import { combatMotion } from './combat-motion';
import type { HumanoidPart, HumanoidSkin } from '../../assets';
import { oblique, sampleAction, type FramePose } from '../transitions/action';
import type { Point } from './pose';

export const SWORD_REACH = 1.18;

type Joint = Readonly<{ x: number; y: number; angle: number }>;
export type ChestJoints = Readonly<{ chestLeft: Point; chestRight: Point }>;

export type SkinLayer = Readonly<{
  bone?: string;
  chest?: ChestJoints;
  binding?: string;
  name: string;
  part: HumanoidPart;
  source?: HTMLImageElement;
  sampledStrike?: number;
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  alpha: number;
}>;

function child(parent: Joint, dx: number, dy: number, turn = 0): Joint {
  const c = Math.cos(parent.angle),
    s = Math.sin(parent.angle);
  return { x: parent.x + c * dx - s * dy, y: parent.y + s * dx + c * dy, angle: parent.angle + turn };
}

// Contact and release are sampled in distance space. The foot moves backwards
// in world units while planted. The other half-cycle interpolates back in air.
function step(t: number) {
  const phase = t - Math.floor(t);
  const ground = phase < 0.5;
  const u = ground ? phase * 2 : phase * 2 - 1;
  return {
    travel: ground ? 1 - 2 * u : 2 * u * u * (3 - 2 * u) - 1,
    lift: ground ? 0 : Math.sin(Math.PI * u),
  };
}

function solve(skin: HumanoidSkin, p: FramePose, origin: Point, size: number, rebind: boolean) {
  const a = sampleAction(p);
  const facing = skin[a.view],
    side = a.view === 'side',
    back = a.view === 'back';
  const sign = a.mirror ? -1 : 1,
    unit = size / 96;
  // The stone leaves immediately. Extend through contact then return to
  // stance without moving the collision root or the planted boot.
  const kick = p.kick===undefined ? 0 : Math.cos(Math.min(1,p.kick)*Math.PI/2)**2;
  const active = a.action === 'walk' && !kick,
    dash = a.action === 'dash',
    casting = a.action === 'cast';
  const magic = p.starStaff;
  const family = p.weapon && WEAPON_BY_ID[p.weapon]?.family;
  const striking = a.action === 'strike';
  const jump = a.action === 'jump' ? a.jump : 0;
  // Load the shoulders on ascent, lead with the torso before the blade comes down.
  // Both endpoints meet the resting grip, including a seek straight to landing.
  const liftWeapon = jump ? Math.sin(Math.PI * a.jumpPhase ** 1.5) ** 2 : 0;
  const pitch = jump * (a.jumpPhase - 0.4);
  const motion = combatMotion(p, a);
  const body = striking && (p.swordMotion || usesSingleSword(p)) && Number.isFinite(p.strike) ? swordBody(p) : undefined;
  const diagonal = oblique(p);
  const depth = diagonal === 'se' ? 1 : diagonal === 'ne' ? -1 : 0;
  // For residents without dedicated three-quarter art, project the feet and
  // shoulders in opposite directions while retaining the authored side profile.
  const yaw = side && !skin.dress ? depth * Math.SQRT1_2 : 0;
  const projection = depth ? Math.SQRT1_2 : 1;
  const legLength = 94 - facing.near.thigh.v;
  const swing = motion?.load ?? 0;
  const run = active && p.sprint;
  const strideDistance = run ? ACTION_SAMPLING.runCycle : ACTION_SAMPLING.walkCycle;
  const cycle = a.phase * Math.PI * 2;
  const breath = Math.sin(a.time * 3);
  const beat = active ? Math.sin(cycle) : 0;
  const charge = casting ? Math.sin(Math.PI * a.cast) : 0;
  const recoil = Math.min(1, Math.max(0, a.hurt));
  const lean = (dash ? 0.44 : run ? 0.17 : 0) + pitch * 0.7 + swing * 0.2 - recoil * 0.19 - kick * .19;
  const rise = jump * 43 + charge * 3 + (active ? (run ? 4 : 2) * Math.abs(beat) : breath * 0.75);
  const slip = a.action === 'dodge' ? (motion?.weight ?? 0) : 0;
  const root: Joint = { x: 48 - slip * (side ? 8 : 11), y: 94, angle: 0 };
  const hips = child(
    root,
    body ? legLength * (side ? body.x * projection : body.shift) : (side ? (striking ? 9 : 7) * swing : beat * 1.45) - 3 * recoil,
    facing.torso.v - 94 - rise + (body ? legLength * body.y * (side ? 1 : 0.65) : motion?.dip ?? 0),
  );
  const torso = child(
    hips,
    0,
    0,
    body ? (side ? body.pitch : body.roll) : side ? lean : 0.04 * beat + (p.stage === 1 && !magic ? -1 : 1) * swing * 0.16 - recoil * 0.1,
  );
  const relative = (part: HumanoidPart, parent = torso, angle = 0) =>
    child(parent, part.u - facing.torso.u, part.v - facing.torso.v, angle);
  const head = relative(facing.head, torso, 0.08 * yaw - torso.angle * (body ? 0.62 : 0.76));
  // Cloth reverses after the blade and returns to zero at either clip boundary.
  const phase = p.strike ?? 0;
  const flutter = Math.abs(phase) < 1 && striking && weaponPose(p.weapon).style==='crescent' && p.swordForm === 'crescent'
    ? Math.sin(Math.PI * (phase + 1) * .5) ** 2 * Math.cos(5 * (phase - .16)) * (p.stage === 2 ? .68 : .44)
    : 0;
  const coat = relative(facing.coat, hips, (side ? 0.16 : 0.08) * beat - (body ? torso.angle : lean) * 0.24 - flutter * .32);
  const scarf = relative(
    facing.scarf,
    torso,
    (back || side ? -1 : 1) * (0.1 * breath + 0.19 * beat + (body ? body.drag * (side ? -1 : 1) : lean * 0.5 + flutter)),
  );
  const layers: SkinLayer[] = [];
  function world(j: Joint) {
    return { x: origin.x + sign * (j.x - 48) * unit, y: origin.y + (j.y - 94) * unit };
  }
  function paint(name: string, part: HumanoidPart, j: Joint, stretch = 1) {
    const pt = world(j);
    const density = part === p.heldArt?.part ? p.heldArt.density ?? 1 : 1;
    layers.push({
      name,
      ...(p.heldArt && part===p.heldArt.part ? {source:p.heldArt.source} : {}),
      part: p.clothing && skin.dress ? skin.dress(part, p.clothing) : part,
      ...pt,
      rotation: sign * j.angle,
      scaleX: sign * unit / density,
      scaleY: unit * stretch / density,
      alpha: 1,
    });
  }
  function leg(near: boolean) {
    const d = near ? 1 : -1;
    const { thigh, boot } = near ? facing.near : facing.far;
    const hip = relative(thigh, hips);
    const stride = step(a.phase + (near ? 0 : 0.5));
    const travel = active ? stride.travel : 0;
    const lift = active ? stride.lift * (run ? 8 : 5) : 0;
    const footX =
      boot.u - d * yaw * 5 + (near ? kick * (side ? 17 : 5) : 0) -
      slip * (near ? 1 : 10) +
      (body ? (side ? (near ? body.stride * legLength * projection : 0) : near ? Math.sin(body.open) * legLength : 0)
        : (motion?.advance ?? 0) * (near ? 1 : striking ? 0 : -0.35)) +
      (side ? (travel * strideDistance * (yaw ? projection : 1)) / (4 * unit) + (near ? 1 : -2) : body ? 0 : d * 2 * Math.abs(swing)) +
      (side ? (dash ? d * 10 - 6 : jump * (d * 8 - 2 + 6 * (a.jumpPhase - 0.5))) : 0);
    // Lift only the stepping foot. The rear foot stays planted through contact.
    const stepLift = body ? (near && side ? body.lift * legLength : 0) : striking && near && family!=='bow'
      ? Math.sin(Math.PI * Math.max(0,Math.min(1,((p.strike??0)+.94)/.86)))**2 * (p.stage===2?5:3) : 0;
    const footY =
      94 - stepLift - (near ? kick * (side ? 9 : back ? 13 : 5) : 0) - (side ? -yaw * travel * 3 + (yaw && !near ? 2 : 0) : travel * (back ? -3 : 3)) - lift - jump * (near ? 53 : 46) - (dash && !near ? 5 : 0);
    const bend = side ? 1 : -d;
    const dx = footX - hip.x,
      dy = footY - hip.y;
    const bendAmount = Math.sqrt(Math.max(0, 110 - (dx * dx + dy * dy) / 4));
    const knee: Joint = {
      x: hip.x + dx * 0.5 + bend * bendAmount * (side ? 0.77 : 0.22),
      y: hip.y + dy * 0.5,
      angle: 0,
    };
    const pointDown = (from: Joint, to: Point) => Math.atan2(from.x - to.x, to.y - from.y);
    paint(
      near ? 'near-thigh' : 'far-thigh',
      thigh,
      { ...hip, angle: pointDown(hip, knee) },
      Math.hypot(knee.x - hip.x, knee.y - hip.y) / (boot.v - thigh.v),
    );
    const foot = { x: footX, y: footY };
    paint(
      near ? 'near-boot' : 'far-boot',
      boot,
      { ...knee, angle: pointDown(knee, foot) },
      Math.hypot(foot.x - knee.x, foot.y - knee.y) / (94 - boot.v),
    );
    return { hip: world(hip), knee: world(knee), foot: world({ ...foot, angle: 0 }) };
  }
  const farLeg = leg(false),
    nearLeg = leg(true);
  function arm(near: boolean) {
    const d = near ? 1 : -1;
    const { upper, glove } = near ? facing.near : facing.far;
    const shoulder = relative({ ...upper, u: upper.u - d * yaw * 10 }, torso);
    const gait = active ? (side ? Math.cos(cycle) * d * (run ? 1 : 0.67) : beat * d * 0.15) : 0;
    const raise = casting ? (side ? 1 : d) * (charge * 2.5 + 0.35) : 0;
    const turn = body
      ? side ? (near ? body.arm : body.off) : (near ? body.frontArm : body.frontOff)
      : motion ? (near ? motion.shoulder : motion.farArm) : -gait - raise;
    const bend = body
      ? near ? (side ? body.elbow : body.frontElbow) : body.bend
      : motion
      ? near
        ? motion.elbow
        : motion.farBend ?? -motion.brace * 0.86
      : -Math.abs(gait) * 0.46 - (casting ? 0.22 * d : 0);
    const follow = near && body && depth ? depth * Math.max(0, 1 - Math.abs(phase) / 0.6) : 0;
    const angle = shoulder.angle + turn + follow * 17 * Math.PI / 180 + (dash ? (near ? 1 : 0.72) : 0) + d * (jump * 1.05 + recoil * 0.44);
    const elbow = child({ ...shoulder, angle }, glove.u - upper.u, glove.v - upper.v, bend + follow * 10 * Math.PI / 180);
    const hand = child(elbow, 0, glove.height - glove.pivotY - 3);
    return { glove, upper, shoulder: { ...shoulder, angle }, elbow, hand };
  }
  const near = arm(true),
    far = arm(false);
  let tip: Point | undefined;
  function drawArm(closest: boolean) {
    const joint = closest ? near : far;
    const name = closest ? 'near' : 'far';
    paint(name + '-sleeve', joint.upper, joint.shoulder);
    const blade = magic && closest ? facing.starStaff :
      p.weapon && !casting && (closest || family==='fist' || weaponPose(p.weapon).grip==='paired') ? (p.heldArt?.part ?? facing.weapons[p.weapon]) : null;
    if (blade) {
      const grip = (side ? 2.2 : 2.35) - (family==='bow' && !magic ? Math.PI/2 : 0);
      const authored = (striking ? p.swordMotion?.blade : undefined) ?? motion?.blade ?? (dash ? 2.8 : grip - liftWeapon * (grip + 0.34));
      // Project the blade toward the camera when the arc would cut through the floor.
      const length = (blade.tipLength ?? blade.pivotY) / (blade === p.heldArt?.part ? p.heldArt.density ?? 1 : 1);

      // Preserve the silhouette during lateral cuts. The hand remains the pivot on both skins.
      const reach = !magic && family === 'sword' ? SWORD_REACH : 1;
      const rigid = side && !diagonal && !rebind && !magic && (usesSingleSword(p) || weaponPose(p.weapon).style==='crescent');
      const angle = rigid ? groundAngle(authored, 93 - joint.hand.y, length * reach) : authored;
      const descent = -Math.cos(angle) * length;
      const projection = !rigid && descent > 0 ? Math.min(reach, Math.max(0.08, (93 - joint.hand.y) / descent)) : reach;
      if (closest) tip = world(child({ ...joint.hand, angle }, 0, -length * projection));
      const offhand = weaponPose(p.weapon).grip==='paired' ? (side ? 1.1 : -2.35) : -angle;
      paint(name + '-blade', blade, { ...joint.hand, angle: closest ? angle : offhand }, projection);
    }
    paint(name + '-glove', joint.glove, joint.elbow);
  }
  if (side || back) drawArm(false);
  if (back) drawArm(true);
  if (!back) paint('scarf', facing.scarf, scarf);
  paint('coat', facing.coat, coat);
  paint('torso', facing.torso, torso);
  if (back) paint('scarf', facing.scarf, scarf);
  if (!side && !back) drawArm(false);
  const behindHead = side && motion && motion.blade < 0.18;
  if (!back && behindHead) drawArm(true);
  paint('head', facing.head, head);
  if (!back && !behindHead) drawArm(true);
  const nearHand = world(near.hand),
    farHand = world(far.hand);
  const cast = magic && tip ? tip : { x: (nearHand.x + farHand.x) / 2, y: (nearHand.y + farHand.y) / 2 };
  return {
    sheet: skin.sheet,
    shadow: skin.shadow,
    layers,
    nearHand,
    farHand,
    cast,
    nearFoot: nearLeg.foot,
    farFoot: farLeg.foot,
    tip,
    joints: {
      head: world(head),
      chest: world(child(torso, 0, -10)),
      hips: world(hips),
      tip,
      nearHand,
      nearShoulder: world(near.shoulder),
      nearElbow: world(near.elbow),
      nearHip: nearLeg.hip,
      nearKnee: nearLeg.knee,
      nearFoot: nearLeg.foot,
      farHand,
      farShoulder: world(far.shoulder),
      farElbow: world(far.elbow),
      farHip: farLeg.hip,
      farKnee: farLeg.knee,
      farFoot: farLeg.foot,
    },
    head: world(head),
    chest: world(child(torso, 0, -10)),
    flash: !!p.flash,
    trail: dash ? (-8 * sign * size) / 45 : 0,
  };
}

// Re-sample just inside the sweep. Nothing survives a cancellation or scene change.
export function articulateHumanoid(skin: HumanoidSkin, p: FramePose, origin: Point, size: number) {
  return sampleHumanoid(skin, p, origin, size, false);
}

// Production replaces the wrist, so defer the ground constraint until that grip is known.
export function sampleHumanoid(skin: HumanoidSkin, p: FramePose, origin: Point, size: number, rebind: boolean) {
  const pose = solve(skin, p, origin, size, rebind);
  const echoes: SkinLayer[] = [];
  if (
    !p.swordMotion && pose.tip && p.weapon && WEAPON_BY_ID[p.weapon]?.family!=='bow' &&
    p.strike !== undefined &&
    p.strike > -0.24 &&
    p.strike < 0.28 &&
    sampleAction(p).action === 'strike'
  ) {
    for (const step of [3, 2, 1]) {
      const sampledStrike = p.strike - step * (p.stage === 2 ? 0.082 : 0.066);
      const prev = solve(skin, { ...p, strike: sampledStrike }, origin, size, rebind);
      const blade = prev.layers.find((item) => item.name === 'near-blade');
      if (blade) echoes.push({ ...blade, sampledStrike, name: 'edge-' + step, alpha: (4 - step) * 0.095 });
    }
  }
  return { ...pose, echoes };
}
