import { ACTOR_ATLAS } from '../../data';
import { actorFaceSurface, sampleActorRig, visitSkin, type FramePose, type createResidentPoses } from '../../animation';
import type { ActorSheets } from '../../assets';
import type { WorldSprite } from '../../graphics';
import type { SceneActorSnapshot } from './snapshot';

export const WORLD_ACTOR_SCALE = ACTOR_ATLAS.worldScale;
export function appendActor(
  actor: SceneActorSnapshot,
  actors: ActorSheets,
  cell: number,
  pose: FramePose,
  layers: WorldSprite[],
  poses?: ReturnType<typeof createResidentPoses>,
): boolean {
  const motion = poses?.(actors, cell, pose);
  if (motion) {
    const {x,y,id} = actor;
    const transition = actor.animation.transition;
    const target = transition && poses?.(actors,cell,{...pose,moving:transition.moving,stride:transition.stride});
    const blend = target && transition && Number.isFinite(transition.weight) && target.parts.length === motion.parts.length &&
      target.parts.every((p,i)=>p.name===motion.parts[i].name && p.texture.source===motion.parts[i].texture.source &&
        p.texture.frame.x===motion.parts[i].texture.frame.x && p.texture.frame.y===motion.parts[i].texture.frame.y &&
        p.texture.frame.width===motion.parts[i].texture.frame.width && p.texture.frame.height===motion.parts[i].texture.frame.height)
      ? {...target,weight:Math.max(0,Math.min(1,transition.weight))} : undefined;
    layers.push({id:id+':shadow', actorPart:true, texture:motion.shadow, x, y, anchorX:.5, anchorY:.5,
      width:14*WORLD_ACTOR_SCALE, height:4*WORLD_ACTOR_SCALE, sortY:y-.002,
      resident:blend ? {...motion,blend} : motion});
    return true;
  }
  const rig = sampleActorRig(actors, cell, pose, actor, WORLD_ACTOR_SCALE);
  if (!rig) return false;
  const { root, body, frame, ring } = rig;
  const { sheet, sx, sy } = frame;
  const source = ring && pose.castFrame?.(ring.phase);
  if (ring && source) {
    layers.push({
      id: actor.id + ':cast',
      texture: { source },
      x: root.x,
      y: root.y,
      width: ring.width,
      height: ring.height,
      anchorX: 0.5,
      anchorY: 0.5,
      sortY: actor.y - 0.001,
      mirrorX: root.mirror,
    });
  }
  if (rig.live) {
    const skeleton = rig.live;
    layers.push({
      id: actor.id + ':shadow', actorPart: true,
      texture: { source: skeleton.sheet, frame: skeleton.shadow },
      x: root.x,
      y: root.y,
      anchorX: 0.5,
      anchorY: 0.5,
      sortY: actor.y - 0.002,
      width: (14 - 6 * frame.jump) * WORLD_ACTOR_SCALE,
      height: 4 * WORLD_ACTOR_SCALE,
    });
    let order = 0;
    visitSkin(skeleton, (bone, pass, dx, alpha) => {
      const part = bone.part;
      const face = pass === 'body' && rig.expression ? actorFaceSurface(rig,bone) : undefined;
      layers.push({
        id: actor.id + ':' + pass + ':' + bone.name, actorPart: face ? undefined : true,
        texture: face ? {source:face} : {
          source: bone.source ?? skeleton.sheet,
          frame: { x: part.x, y: part.y, width: part.width, height: part.height },
        },
        x: bone.x + dx,
        y: bone.y,
        width: part.width * Math.abs(bone.scaleX),
        height: part.height * bone.scaleY,
        anchorX: part.pivotX / part.width,
        anchorY: part.pivotY / part.height,
        mirrorX: bone.scaleX < 0,
        rotation: bone.rotation,
        alpha,
        additive: pass === 'flash'||pass==='edge',
        sortY: actor.y - 0.0005 + order++ * 0.00001,
      });
    });
    return true;
  }
  const size = 96;
  layers.push({
    id: actor.id,
    texture: { source: sheet, frame: { x: sx, y: sy, width: size, height: size } },
    x: body.x,
    y: body.y,
    width: body.size,
    height: body.size,
    anchorX: 0.5,
    anchorY: 94 / 96,
    sortY: actor.y,
    rotation: body.rotation,
    mirrorX: body.mirror,
  });
  return true;
}
