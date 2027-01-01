import { monsterActionClock } from '../transitions/actionClock';
import type { CreatureRig, CreatureSkin } from '../../assets';
import {
  ELITE_STRIKE, FIELD_BOSSES, KING_TIMING, MONSTER_STRIKE,
  fieldStrike, isKingCue, knightThrust, wildRecovery, type Monster, type Dir,
} from '../../data';
import { rigView, sampleRigKey } from './tracks';

type Point = Readonly<{ x: number; y: number }>;
type Node = Point & Readonly<{ rotation: number; bone: CreatureRig['views']['down'][number] }>;
export type CreaturePose = Readonly<{ clip: string; frame: number; dir: Dir; diagonal?: 'se' | 'ne'; target?: Point; hiltTurn?: number }>;
const rad = Math.PI / 180;

// The right-hand grip points along the authored facing at contact. Keep the
// shoulder and fist keys, and ease just the grip to the locked lane and back.
const facingAngle = Object.freeze({ right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 });
function thrustTurn(angle: number, dir: Dir, remaining: number) {
  const delta = angle - facingAngle[dir];
  const t = Math.max(0, Math.min((0.4 - remaining) / 0.3, remaining / 0.1, 1));
  return Math.atan2(Math.sin(delta), Math.cos(delta)) * t * t * (3 - 2 * t);
}

// West-facing takes may have their own layer order and corrections.
function creatureView(rig: CreatureRig, pose: CreaturePose) {
  const side = rigView(pose.dir);
  const diagonal = side==='right' && pose.diagonal;
  if (diagonal) {
    const west = diagonal==='se' ? 'sw' : 'nw';
    if (pose.dir==='left' && rig.views[west]) return west;
    if (rig.views[diagonal]) return diagonal;
  }
  return side;
}

function mirrorView(view: ReturnType<typeof creatureView>, pose: CreaturePose) {
  return pose.dir==='left' && view!=='nw' && view!=='sw';
}

// The root is always at the feet, including while hovering. Work in canonical
// right-facing coordinates, then mirror the entire hierarchy exactly once.
export function sampleCreature(rig: CreatureRig, pose: CreaturePose) {
  const clip = rig.clips.find((c) => c.id === pose.clip);
  if (!clip) throw Error('Missing motion ' + pose.clip);
  const view = creatureView(rig,pose),
    sign = mirrorView(view,pose) ? -1 : 1;
  const nodes = new Map<string, Node>();
  const reach = rig.reach;
  let elbow = 0,
    blend = 0;
  for (const b of rig.views[view]!) {
    const parent = b.parent === null ? undefined : nodes.get(b.parent);
    if (b.parent !== null && !parent) throw Error('Missing parent ' + b.parent);
    const shared = sampleRigKey(clip, b.id, pose.frame);
    const local = sampleRigKey(clip, b.id, pose.frame, view);
    const a = parent?.rotation ?? 0,
      dx = b.x + shared.x + local.x,
      dy = b.y + shared.y + local.y;
    const x = (parent?.x ?? 0) + dx * Math.cos(a) - dy * Math.sin(a);
    const y = (parent?.y ?? 0) + dx * Math.sin(a) + dy * Math.cos(a);
    let rotation = a + (b.angle + shared.angle + local.angle) * rad;
    if (b.id === 'hilt' && pose.hiltTurn) rotation += sign * pose.hiltTurn;
    if (reach && pose.target && pose.clip === 'attack') {
      // 0.3 s out, 0.1 s back. Aim at the immutable lock, never at the current hero.
      const phase = pose.frame / (clip.frames - 1);
      if (b.id === reach.base) {
        const t = Math.max(0, Math.min(phase / 0.75, (1 - phase) / 0.25));
        blend = phase <= 0.75 ? t * t * (3 - 2 * t) : t;
        const vx = sign * pose.target.x - x,
          vy = pose.target.y - y;
        elbow = Math.acos(Math.min(1, Math.hypot(vx, vy) / (reach.span * 2)));
        // Unwrap around the bind angle once. Choosing the shortest path
        // against the changing pose can reverse the swing mid-flight.
        const rest = b.angle * rad;
        const direction = Math.atan2(pose.target.y, sign * pose.target.x);
        const delta = direction - Math.PI / 4 - rest;
        const branch = Math.round(delta / (2 * Math.PI));
        const aim =
          direction +
          Math.atan2(Math.sin(Math.atan2(vy, vx) - direction), Math.cos(Math.atan2(vy, vx) - direction));
        rotation += blend * (aim - elbow - branch * 2 * Math.PI - rotation);
      } else if (b.id === reach.mid) {
        const delta = a + 2 * elbow - rotation;
        rotation += blend * Math.atan2(Math.sin(delta), Math.cos(delta));
      }
    }
    nodes.set(b.id, { x, y, rotation, bone: b });
  }
  const layers = Array.from(nodes.values(), (n) => ({ ...n, x: n.x * sign, rotation: n.rotation * sign }));
  return layers.sort((a, b) => a.bone.z - b.bone.z);
}

export function creatureLayers(rig: CreatureRig, pose: CreaturePose, nodes = sampleCreature(rig, pose)) {
  const mirror = mirrorView(creatureView(rig,pose),pose);
  return nodes.flatMap((n) => {
    if (!n.bone.part) return [];
    const part = rig.parts[n.bone.part];
    return [
      {
        id: n.bone.id,
        x: n.x,
        y: n.y,
        rotation: n.rotation,
        part,
        mirrorX: !!n.bone.flip !== mirror,
      },
    ];
  });
}

export const CREATURE_FLASH = .7;

export function paintCreature(
  ctx: CanvasRenderingContext2D,
  skin: CreatureSkin,
  pose: CreaturePose,
  x: number,
  y: number,
  scale = 1,
  debug = false,
  flash = false,
) {
  const { rig, image } = skin;
  const nodes = sampleCreature(rig, pose);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = true;
  for (const n of creatureLayers(rig, pose, nodes)) {
    const p = n.part;
    ctx.save();
    ctx.translate(n.x, n.y);
    ctx.rotate(n.rotation);
    ctx.scale((n.mirrorX ? -1 : 1) / rig.density, 1 / rig.density);
    ctx.drawImage(image, p.x, p.y, p.width, p.height, -p.pivotX, -p.pivotY, p.width, p.height);
    // Match the depth renderer at the same joint transform. Filtering the
    // main canvas would allocate a temporary surface per visible part.
    if (flash && n.id !== 'root') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha *= CREATURE_FLASH;
      ctx.drawImage(image, p.x, p.y, p.width, p.height, -p.pivotX, -p.pivotY, p.width, p.height);
    }
    ctx.restore();
  }
  if (debug) {
    ctx.lineWidth = 0.35;
    ctx.strokeStyle = '#83f8ff';
    ctx.fillStyle = '#ffe280';
    for (const n of nodes) {
      const p = nodes.find((p) => p.bone.id === n.bone.parent);
      if (p) {
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(n.x, n.y);
        ctx.stroke();
      }
      ctx.fillRect(n.x - 0.52, n.y - 0.52, 1.04, 1.04);
    }
  }
  ctx.restore();
}

type MotionSource = Readonly<
  Partial<Pick<Monster, 'wildReaction' | 'reactionAge' | 'eliteCancelAge' | 'attackCd' | 'stunT' | 'thrustResult' | 'eliteWindup' |
    'fieldBoss' | 'secondPounce' | 'wolfKing' | 'bossMove' | 'bossTelegraph' | 'bossChargeT' | 'bossSlamT' |
    'bossPhase' | 'imitation' | 'echo'>> &
  Pick<Monster, 'kind' | 'castT' | 'attackT' | 'hurtT' | 'moving' | 'animT' | 'dir' | 'targetX' | 'targetY' | 'x' | 'y'>
>;
const stance = Object.freeze({ 剑:'sword', 拳:'fist', 棍:'staff', 弓:'bow' });

// A seek needs only the current simulation frame. Optional motion names never
// feed back into movement, lock, hit tests, damage or presentation events.
function bossPose(rig: CreatureRig, m: MotionSource, time: number): CreaturePose | undefined {
  function stroke(ratio: number, ...ids: string[]) {
    for (const id of ids) {
      const clip = rig.clips.find(c => c.id === id && !c.loop);
      if (clip) return { clip: id, frame: Math.min(1, Math.max(0, ratio)) * (clip.frames - 1), dir: m.dir };
    }
  }
  if (m.echo) {
    const clip = rig.clips.find(c => c.id === 'echo');
    return clip && { clip: clip.id, dir: m.dir, frame: clip.loop ? time * clip.fps : clip.frames - 1 };
  }
  if (m.kind === 'goblin_king') {
    if ((m.stunT ?? 0) > 0) return;
    const t = KING_TIMING, move = m.bossMove;
    if (move && move !== 'summon' && (m.bossTelegraph ?? 0) > 0)
      return stroke(1 - m.bossTelegraph! / t.windup[move], move + '_windup', 'windup');
    if ((m.bossChargeT ?? 0) > 0)
      return stroke(1 - m.bossChargeT! / t.charge, 'charge_attack', 'attack');
    const cue = m.wildReaction;
    if (isKingCue(cue) && m.reactionAge != null && m.reactionAge >= 0 && m.reactionAge < t.cue[cue]) {
      const ratio = m.reactionAge / t.cue[cue];
      if (cue === 'volley_attack') return stroke(ratio, cue, 'attack');
      return cue === 'summon' ? stroke(ratio, cue, 'phase_roar') : stroke(ratio, cue);
    }
    if ((m.bossSlamT ?? 0) > Number.EPSILON)
      return stroke(1 - m.bossSlamT! / t.slam, 'slam_attack', 'attack');
    if (m.attackT > Number.EPSILON) return stroke(1 - m.attackT / t.melee, 'melee_attack', 'attack');
    return;
  }
  const id = m.fieldBoss;
  if (id !== 'stone_guardian' && id !== 'faceless_puppet' && id !== 'chroma_devourer' && id !== 'unfinished_self') return;
  if (m.stunT && m.stunT > 0) {
    if (id !== 'chroma_devourer') return;
    const age = m.wildReaction === 'stagger' ? m.reactionAge ?? 0 : 0;
    return stroke(age / (age + m.stunT), 'stagger');
  }
  const spec = FIELD_BOSSES[id];
  const motion = m.castT > 0 ? 'windup' : m.attackT > Number.EPSILON ? 'attack' : null;
  if (!motion) {
    if (m.wildReaction === 'settle' && m.attackCd && m.attackCd > 0 && m.attackCd <= spec.recovery && !m.moving && !m.hurtT)
      return stroke(1 - m.attackCd / spec.recovery, 'recovery');
    return;
  }
  const ratio = motion === 'windup' ? 1 - m.castT / spec.windup : 1 - m.attackT / MONSTER_STRIKE.duration;
  if (id === 'stone_guardian') {
    const zone = fieldStrike(id, Math.hypot(m.targetX - m.x, m.targetY - m.y));
    return stroke(ratio, (zone.inner ? 'ring_' : 'slam_') + motion);
  }
  // The session snapshots stance on challenge and phase on each lock. Do
  // not test live HP, current player equipment or the random idle phase.
  if (id === 'chroma_devourer') return m.bossPhase === 2 ? stroke(ratio, 'phase2_' + motion) : undefined;
  const copy = stance[m.imitation ?? '剑'] + '_' + motion;
  return id === 'unfinished_self' && m.bossPhase === 2
    ? stroke(ratio, 'phase2_' + copy, 'phase2_' + motion, copy) : stroke(ratio, copy);
}

// The same combat fact can have a different optional take on each rig.
// Absent, looping or expired takes fall through to the base action.
function afterAction(rig: CreatureRig, m: MotionSource, base: string) {
  function play(id: string | undefined, age: number) {
    if (!id || !(age >= 0)) return;
    const track = rig.clips.find(c => c.id === id && !c.loop);
    if (track && age * track.fps < track.frames)
      return { clip: id, frame: Math.min(track.frames - 1, age * track.fps), dir: m.dir };
  }
  if (m.eliteCancelAge != null && (m.stunT ?? 0) > 0)
    return play('elite_interrupted', m.eliteCancelAge);
  if (m.reactionAge == null || (m.stunT ?? 0) > 0) return;
  const age = m.reactionAge;
  if (m.wildReaction === 'pursuit' && base === 'walk') {
    if (m.kind === 'goblin') return play('alert_peek', age);
    const run = rig.clips.find(c => c.id === 'run' && c.loop);
    if (m.kind === 'forest_wolf' && run) return { clip: run.id, frame: m.animT * run.fps, dir: m.dir };
  }
  if (m.wildReaction === 'first_landing' && m.wolfKing && base === 'idle')
    return play('first_recover', age) ?? play('landing_slide', age);
  if (m.kind === 'eraser' && m.wildReaction === 'anchor_hit' && base === 'attack')
    return play('ink_anchor', age);
  if (m.wildReaction !== 'settle' || base !== 'idle') return;
  if (m.kind === 'goblin_king') return play('hammer_recover', age) ?? play('recovery', age);
  if (m.wolfKing) return play('long_pant', age);
  if (m.fieldBoss === 'moon_water_demon') return play('ebb_recoil', age);
  if (m.fieldBoss === 'slime_king') return play('land_spread', age);
  if (m.fieldBoss) return;
  if (m.kind === 'goblin')
    return play('scarf_settle', age) ?? play('mallet_recover', age) ?? play('guard_return', age);
  if (m.kind === 'slime') return play('land_spread', age);
  if (m.kind === 'forest_wolf') return play('landing_slide', age);
  return play(wildRecovery(m.kind)?.clip, age);
}

export function creaturePose(rig: CreatureRig, m: MotionSource, time: number): CreaturePose {
  const pose = actionPose(rig, m, time);
  // Only attacks own a locked target. Walking and idle may retain a stale target.
  if ((!m.castT && !m.attackT) || pose.hiltTurn !== undefined || !(rig.views.ne || rig.views.se)) return pose;
  const x = m.targetX - m.x, y = m.targetY - m.y;
  const diagonal = y > 0 ? 'se' : 'ne';
  const ratio = Math.abs(y / x);
  return rig.views[diagonal] && ratio >= Math.SQRT2 - 1 && ratio <= Math.SQRT2 + 1
    ? { ...pose, dir: x < 0 ? 'left' : 'right', diagonal }
    : pose;
}

function actionPose(rig: CreatureRig, m: MotionSource, time: number): CreaturePose {
  if (m.fieldBoss || m.echo || m.kind === 'goblin_king') {
    const specific = bossPose(rig, m, time);
    if (specific) return specific;
  }
  const { phase: base, cast, progress } = monsterActionClock(m.kind, m);
  if (m.wildReaction || m.eliteCancelAge != null) {
    const optional = afterAction(rig, m, base);
    if (optional) return optional;
  }
  const eliteMotion = !m.wolfKing && !m.fieldBoss && !m.castT && (m.stunT ?? 0) <= 0;
  // Contact is frame zero. A replay can seek directly here without playing the warning first.
  if (eliteMotion && !cast && m.wildReaction === 'elite_attack' && m.reactionAge != null &&
      m.reactionAge >= 0 && m.reactionAge < ELITE_STRIKE.animation) {
    const action = rig.clips.find(c => c.id === 'elite_attack' && !c.loop);
    if (action) return {
      clip: action.id, frame: m.reactionAge / ELITE_STRIKE.animation * (action.frames - 1), dir: m.dir,
    };
  }
  const guard = base === 'windup' && m.hurtT > 0 && (
    m.kind === 'shell_beetle' && m.wildReaction === 'guard_tremble' ||
    m.fieldBoss === 'broken_thread_knight' && (m.wildReaction === 'front_guard' || m.wildReaction === 'rear_hit')
  );
  if(m.wildReaction && m.reactionAge!==undefined && (
    (m.wildReaction==='crash_stop' && m.kind==='bristle_boar' && base==='idle') ||
    (m.wildReaction==='side_return' && m.kind==='marsh_crab' && base==='walk') ||
    guard
  )){
    const reaction=rig.clips.find(c=>c.id===m.wildReaction&&!c.loop);
    if(reaction){
      const frame=guard?m.reactionAge/MONSTER_STRIKE.hurt*(reaction.frames-1):m.reactionAge*reaction.fps;
      if(frame>=0 && frame<reaction.frames)return {clip:reaction.id,frame:Math.min(frame,reaction.frames-1),dir:m.dir};
    }
  }
  if(m.fieldBoss==='broken_thread_knight'&&m.thrustResult&&!cast&&!m.attackT&&m.attackCd){
    const reaction=rig.clips.find(c=>c.id===m.thrustResult&&!c.loop);
    const stunElapsed=m.thrustResult==='parried'?Math.max(0,.35-(m.stunT??0)):0;
    const elapsed=FIELD_BOSSES.broken_thread_knight.recovery-m.attackCd+stunElapsed;
    if(reaction&&elapsed>=0&&elapsed*reaction.fps<reaction.frames)
      return {clip:reaction.id,frame:elapsed*reaction.fps,dir:m.dir};
  }
  if(base==='idle'&&!m.fieldBoss&&!m.wolfKing&&!m.wildReaction&&!(m.stunT!>0)){
    const clock=time+Math.abs(m.x*.11+m.y*.07);
    const age=clock%6;
    const alternate=Math.floor(clock/6)%2;
    const id=m.kind==='bristle_boar'?(alternate?'hoof_scrape':'root_ground'):
      m.kind==='forest_wolf'?(alternate?'crouch_watch':'sniff'):
      m.kind==='slime'?'observe':m.kind==='goblin'?'look_around':
      m.kind==='paper_crane'||m.kind==='cave_bat'?'hover_turn':undefined;
    const take=id&&rig.clips.find(c=>c.id===id);
    if(take&&age*take.fps<take.frames)return {clip:take.id,frame:age*take.fps,dir:m.dir};
  }
  const next=m.wolfKing&&m.secondPounce
    ? base==='windup'?'second_windup':base==='attack'?'second_attack':undefined
    : eliteMotion && base === 'windup' ? 'elite_windup' : undefined;
  const clip = (next&&rig.clips.find(c=>c.id===next&&!c.loop)) || rig.clips.find(c=>c.id===base)!;
  const frame = clip.loop
    ? (base === 'walk' ? m.animT : time) * clip.fps
    : progress * (clip.frames - 1);
  const pose = { clip: clip.id, frame, dir: m.dir, target: { x: m.targetX - m.x, y: m.targetY - m.y } };
  return m.fieldBoss === 'broken_thread_knight' && base === 'attack'
    ? { ...pose, hiltTurn: thrustTurn(knightThrust(m).angle, m.dir, m.attackT) }
    : pose;
}
