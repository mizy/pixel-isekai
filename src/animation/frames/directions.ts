import {weaponPose,readOffhand} from '../../data';
import {costumeLayers,dressRig,usesBodyMotion} from '../skeletal/assembly';
import { boxingGuard } from '../skeletal/boxing';
import { airborneGrip, jumpingSword } from '../skeletal/jump-strike';
import { accentHeavy } from '../skeletal/heavy';
import { throwFlame } from '../skeletal/fire-cast';
import { channelStaff } from '../skeletal/star-staff';
import { drawBow } from '../skeletal/bow';
import { divingPunch } from '../skeletal/diving-punch';
import { carryPolearm } from '../skeletal/polearm';
import { pairedSwords } from '../skeletal/paired-swords';
import { productionPose } from '../skeletal/production';
import { articulateHumanoid } from '../skeletal/humanoid';
import { playRig, requestedMotion } from '../skeletal/playback';
import { sampleExpression, drawActorSkin } from './actor-expression';
import { ACTOR_ATLAS as atlas, canEquipShield, weaponBase, WEAPON_BY_ID } from '../../data';
import { bodyProfile,type ActorSheets } from '../../assets';
import { carryShield } from '../skeletal/shield';
import { oblique, orientedPose, sampleAction, type FramePose } from '../transitions/action';
import { drawCastRing, sampleCastRing } from '../attachments/cast';
import { sampleBakedRoot, sampleSkeleton, type Point } from '../skeletal/pose';
import { frameAttachment, placeFrame } from '../attachments/placement';
export type { FramePose } from '../transitions/action';

function available(sheet: HTMLImageElement | HTMLCanvasElement | undefined, frame: number) {
  if (!sheet || ('complete' in sheet && !sheet.complete)) return false;
  const width = 'naturalWidth' in sheet ? sheet.naturalWidth : sheet.width;
  const height = 'naturalHeight' in sheet ? sheet.naturalHeight : sheet.height;
  const right = ((frame % atlas.columns) + 1) * atlas.cell;
  const bottom = (Math.floor(frame / atlas.columns) + 1) * atlas.cell;
  return !(width < right || height < bottom);
}

export function sampleActorFrame(sheets: ActorSheets, id: number, p: FramePose, scale: number) {
  const hero = id < 2;
  const action = sampleAction(p);
  const { row, jump, cast } = action;
  const w = (hero ? atlas.heroWidth : atlas.npcWidth * (sheets.assembly?.cells[id]?bodyProfile(sheets.assembly.cells[id].body).size:1)) * (scale > 1 ? atlas.zoomFactor : 1);
  const motion = requestedMotion(sheets, id, p);
  if (motion)
    return {
      sheet: motion.actor.skin.sheet,
      motion,
      anchors: undefined,
      dx: 0,
      rise: 0,
      rotation: 0,
      w,
      sx: 0,
      sy: 0,
      jump,
      cast,
    };
  let sheet = sheets.skins?.[id]?.sheet as HTMLImageElement | HTMLCanvasElement | undefined;
  let frame = 0;
  const cols = atlas.columns;
  const combat = id === 1 ? sheets.royalSkill : sheets.skill;
  if (hero) {
    const outfit = id === 1 ? sheets.royal : sheets.hero;
    sheet = action.skill ? combat : outfit;
    frame = action.frame;
    if (!available(sheet, frame)) {
      sheet = available(outfit, 0) ? outfit : sheets.hero;
      frame = available(sheet, row * atlas.columns) ? row * atlas.columns : 0;
    }
  }
  const { dx, rise, rotation } = sampleBakedRoot(p, action);
  const custom = p.customClip;
  const requested =
    custom && Number.isFinite(custom.seconds) ? sheets.clips?.find(id, 'custom:' + custom.id) : undefined;
  const equipped = (p.weapon || p.kick!==undefined) && sheets.skins?.[id];
  const idle = !requested && !equipped && id >= atlas.castCells ? sheets.clips?.find(id, 'custom:idle') : undefined;
  const walk = idle?.resident && action.action === 'walk' ? sheets.clips?.find(id, 'custom:walk') : undefined;
  const named = requested ?? walk ?? (idle?.resident ? idle : undefined);
  if (named) {
    const elapsed = requested && custom ? custom.seconds : action.time;
    const baked = named.sample(p.dir, walk ? action.phase : undefined, elapsed);
    // Undo packing once for both the body and its attachments. A high jump
    // and an idle pose must have the same world scale and floor contact.
    const width = w / named.framing.scale;
    const rise = ((named.framing.baseline - atlas.foot) * width) / atlas.cell;
    return { ...baked, dx: 0, rise, rotation: 0, w: width, jump: 0, cast: 0, custom: true };
  }
  // Resident walk clips contain no held item. An equipped skin owns both arms and the grip.
  const clip = equipped && (action.action === 'walk' || action.action === 'idle') ? undefined : sheets.clips?.find(id, action.action);
  if (clip) {
    const phase =
      action.action === 'walk'
        ? action.phase
        : action.action === 'strike'
          ? ((p.strike ?? 0) + 1) / 2
          : action.action === 'jump'
            ? action.jumpPhase
            : action.action === 'cast'
              ? cast
              : undefined;
    const baked = clip.sample(p.dir, phase, action.time);
    // 烘焙片段已包含步态重心，保留技能性位移。
    const root =
      action.action === 'walk'
        ? { dx: -1.8 * action.hurt, rise: 0, rotation: action.hurt * 0.1 }
        : { dx, rise, rotation };
    return { ...baked, ...root, w, jump, cast };
  }
  const sx = (frame % cols) * atlas.cell,
    sy = Math.floor(frame / cols) * atlas.cell;
  const anchors =
    hero && sheet === combat && action.action === 'cast'
      ? atlas.castPalms[frame - atlas.castStart]
      : undefined;
  return { anchors, sheet, dx, rise, rotation, w, sx, sy, jump, cast };
}

export function sampleActorRig(
  sheets: ActorSheets,
  id: number,
  pose: FramePose,
  origin: Point,
  scale: number,
) {
  if(pose.weapon){
    const weapon=weaponBase(pose.weapon);
    if(weapon!==pose.weapon)pose={...pose,weapon,heldArt:pose.heldArt??sheets.chapter?.held(pose.weapon)};
  }
  pose = orientedPose(pose);
  const sampled = sampleActorFrame(sheets, id, pose, scale);
  if (!sampled.sheet) return null;
  const frame = {...sampled,sheet:sampled.sheet};
  if (id < 2 && !frame.anchors && !('motion' in frame)) {
    const index = atlas.columns * (frame.sy / atlas.cell) + frame.sx / atlas.cell;
    if (!available(frame.sheet, index)) return null;
  }
  const action = sampleAction(pose).action;
  const skin = sheets.skins?.[id];

  const holding=weaponPose(pose.weapon).grip;
  const shield = !!readOffhand(pose.weapon,pose.offhand).offhand && !pose.customClip;
  const tracked='motion' in frame && frame.motion && pose.customClip?.id===frame.motion.clip.id;
  const recipe=tracked?undefined:sheets.assembly?.cells[id===1?0:id];
  // Only legacy sheets and held weapon constraints need the standalone rig during a cycle.
  const shared = recipe && usesBodyMotion(pose);
  const hd = sheets.production && id<2 && (!shared || pose.weapon);
  const original = (hd && sheets.skins?.[id] ? productionPose(sheets.production!, sheets.skins[id]!, id, pose, origin, frame.w * scale) : undefined) ?? (
    (shield || pose.starStaff) && skin ? articulateHumanoid(skin, pose, origin, frame.w * scale) :
    'motion' in frame && frame.motion
      ? playRig(frame.motion, pose, origin, frame.w * scale, tracked?sheets:undefined)
      : skin && !('custom' in frame) && (oblique(pose) || (pose.starStaff && action==='cast') || ((pose.weapon || pose.kick!==undefined) && (action === 'walk' || action === 'idle')) || !sheets.clips?.find(id, action))
        ? articulateHumanoid(skin, pose, origin, frame.w * scale)
        : undefined);
  const anchors=!shared && id<2?original?.layers:undefined;
  if(recipe&&!pose.wardrobe&&pose.clothing){
    const coat=pose.clothing.coat;
    const legs=pose.clothing?.trousers;
    pose={...pose,wardrobe:[coat&&coat+'-coat',legs&&legs+'-trousers']};
  }
  const assembled=recipe&&sheets.assembly&&skin
    ? costumeLayers(sheets.assembly,recipe,pose,origin,frame.w*scale,anchors,undefined,sheets.production,id===1?1:0):undefined;
  const rig=assembled&&skin?(original??articulateHumanoid(skin,pose,origin,frame.w*scale)):undefined;
  const base=assembled&&rig?dressRig(rig,assembled):original;
  const grip=airborneGrip(pose);
  const posed = base && pose.starStaff ? channelStaff(base,grip,origin) :
    base && pose.flameCast && action==='cast' && !pose.customClip ? throwFlame(base,pose,origin) :
    base && pose.weapon && WEAPON_BY_ID[pose.weapon]?.family==='bow' ? drawBow(base,grip) :
    base && holding==='fist' && pose.jumpAttack && pose.jump!==undefined
    ? divingPunch(base,pose,pose.jump) :
    base && holding==='fist' && action!=='cast' ? boxingGuard(base,pose) :
    base && (holding==='spear'||holding==='staff') ? carryPolearm(base,grip,origin) :
    base && holding==='paired' ? pairedSwords(base,pose,origin) : shield && skin && base ? carryShield(base,skin,pose,frame.w*scale) : base;
  const live=posed && pose.jumpAttack && pose.jump!==undefined && canEquipShield(pose.weapon)
    ? jumpingSword(posed,pose,origin) : posed&&pose.heavyPower!==undefined?accentHeavy(posed,pose):posed;
  const placement = placeFrame(
    live ? { ...frame, dx: 0, rise: 0, rotation: 0 } : frame,
    pose.dir,
    origin,
    scale,
  );
  return {
    frame,
    ...placement,
    live,
    expression: pose.expression ? sampleExpression(sheets,id,pose) : undefined,
    attachment(name: 'cast' | 'nearHand' | 'farHand' | 'chestLeft' | 'chestRight') {
      if(name==='chestLeft'||name==='chestRight'){
        const point=live?.layers.find(l=>l.chest)?.chest?.[name];
        return point ? {...point,layer:'near' as const,fallback:false} : frameAttachment(placement.body);
      }
      if (live)
        return {
          ...live[name],
          layer: name === 'farHand' ? ('far' as const) : ('near' as const),
          fallback: false,
        };
      return frameAttachment(placement.body, frame.anchors?.[name], name === 'farHand' ? 'far' : 'near');
    },
    ring: sampleCastRing(frame.cast, scale),
  } as const;
}

export function drawActorFrames(
  c: CanvasRenderingContext2D,
  sheets: ActorSheets,
  id: number,
  x: number,
  y: number,
  p: FramePose,
  scale: number,
) {
  const rig = sampleActorRig(sheets, id, p, { x, y }, scale);
  if (!rig) return false;
  const { frame, root, body, ring } = rig;
  const { sheet, w, sx, sy, jump } = frame;
  c.save();
  c.translate(root.x, root.y);
  c.scale(root.mirror ? -scale : scale, scale);
  c.fillStyle = '#100b2699';
  c.beginPath();
  c.ellipse(0, 0, 7 - jump * 3, 2, 0, 0, Math.PI * 2);
  c.fill();
  if (ring) drawCastRing(c, ring.phase);
  c.restore();
  if (rig.live) {
    drawActorSkin(c, rig);
    return true;
  }
  c.save();
  c.translate(body.x, body.y);
  c.rotate(body.rotation);
  c.scale(body.mirror ? -scale : scale, scale);
  if (p.flash) c.filter = 'brightness(1.85)';
  c.imageSmoothingEnabled = !('custom' in frame);
  if (p.dash) {
    c.globalAlpha = 0.28;
    c.drawImage(sheet, sx, sy, atlas.cell, atlas.cell, -w / 2 - 8, (-w * atlas.foot) / atlas.cell, w, w);
    c.globalAlpha = 1;
  }
  const sourceSize=atlas.cell;
  c.drawImage(sheet, sx, sy, sourceSize, sourceSize, -w / 2, (-w * atlas.foot) / atlas.cell, w, w);
  c.restore();
  return true;
}

// Use the same source selection and half-pixel units as drawActor.
export function sampleActorAttachment(
  sheets: ActorSheets | null | undefined,
  id: number,
  pose: FramePose,
  origin: Point,
  scale: number,
  name: 'nearHand' | 'farHand' | 'cast' | 'chestLeft' | 'chestRight',
) {
  const frame = sheets && sampleActorRig(sheets, id, pose, origin, scale);
  if (frame) return frame.attachment(name);
  const bones = sampleSkeleton(pose);
  const chest = name === 'chestLeft' || name === 'chestRight';
  const local = chest ? bones.chest : name === 'cast' ? bones.spell : name === 'nearHand' ? bones.near.hand : bones.far.hand;
  return {
    x: origin.x + ((bones.action.mirror ? -1 : 1) * local.x * scale) / 2,
    y: origin.y + (local.y * scale) / 2,
    layer: name === 'farHand' ? 'far' : 'near',
    fallback: chest,
  } as const;
}
