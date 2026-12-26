import { ACTOR_ATLAS as atlas } from '../../data';
import type { ActorSheets } from '../../assets';
import { sampleAction, type FramePose } from '../transitions/action';
import { drawCastRing, sampleCastRing } from '../attachments/cast';
import { sampleBakedRoot, type Point } from '../skeletal/pose';
import { placeFrame } from '../attachments/placement';
export type { FramePose } from '../transitions/action';

function available(sheet: HTMLImageElement | HTMLCanvasElement | undefined, frame: number) {
  if (!sheet || ('complete' in sheet && !sheet.complete)) return false;
  const width = 'naturalWidth' in sheet ? sheet.naturalWidth : sheet.width;
  const height = 'naturalHeight' in sheet ? sheet.naturalHeight : sheet.height;
  const right = (frame % atlas.columns + 1) * atlas.cell;
  const bottom = (Math.floor(frame / atlas.columns) + 1) * atlas.cell;
  return !(width < right || height < bottom);
}

export function sampleActorFrame(sheets: ActorSheets, id: number, p: FramePose, scale: number) {
  const hero = id < 2;
  const action = sampleAction(p);
  const { row, step, jump, cast } = action;
  let sheet: HTMLImageElement | HTMLCanvasElement = sheets.cast,
    frame = id,
    cols: number = atlas.columns;
  const combat = id === 1 ? sheets.royalSkill : sheets.skill;
  if (hero) {
    const outfit = id === 1 ? sheets.royal : sheets.hero;
    sheet = action.skill ? combat : outfit;
    frame = action.frame;
    if (!available(sheet, frame)) {
      sheet = available(outfit, 0) ? outfit : sheets.hero;
      frame = available(sheet, row * atlas.columns) ? row * atlas.columns : 0;
    }
  } else if (p.dir === 'up' && sheets.castBack) {
    // 朝上走用背面立绘/背面步态条；背面素材缺失时落回正面。
    sheet = sheets.castBack;
    if (p.moving && sheets.walkBack) {
      sheet = sheets.walkBack;
      cols = atlas.walkColumns;
      frame = id * cols + step;
    }
  } else if (p.moving) {
    sheet = sheets.walk;
    cols = atlas.walkColumns;
    frame = id * cols + step;
  }
  const { dx, rise, rotation } = sampleBakedRoot(p, action);
  const w = (hero ? atlas.heroWidth : atlas.npcWidth) * (scale > 1 ? atlas.zoomFactor : 1);
  const sx = (frame % cols) * atlas.cell,
    sy = Math.floor(frame / cols) * atlas.cell;
  return { sheet, dx, rise, rotation, w, sx, sy, jump, cast };
}

export function sampleActorRig(
  sheets: ActorSheets,
  id: number,
  pose: FramePose,
  origin: Point,
  scale: number,
) {
  const frame = sampleActorFrame(sheets, id, pose, scale);
  if (!frame.sheet) return null;
  if (id < 2) {
    const index = atlas.columns * (frame.sy / atlas.cell) + frame.sx / atlas.cell;
    if (!available(frame.sheet, index)) return null;
  }
  return {
    frame,
    ...placeFrame(frame, pose.dir, origin, scale),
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
  c.save();
  c.translate(body.x, body.y);
  c.rotate(body.rotation);
  c.scale(body.mirror ? -scale : scale, scale);
  if (p.flash) c.filter = 'brightness(1.85)';
  c.imageSmoothingEnabled = true;
  if (p.dash) {
    c.globalAlpha = 0.28;
    c.drawImage(sheet, sx, sy, atlas.cell, atlas.cell, -w / 2 - 8, (-w * atlas.foot) / atlas.cell, w, w);
    c.globalAlpha = 1;
  }
  c.drawImage(sheet, sx, sy, atlas.cell, atlas.cell, -w / 2, (-w * atlas.foot) / atlas.cell, w, w);
  c.restore();
  return true;
}
