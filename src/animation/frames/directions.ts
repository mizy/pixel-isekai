// 精灵图集帧绘制：96px 单元，脚底在第 94 行。步态按行程，攻击按命中时刻采样。
import type { ActorSheets } from '../../assets';
import type { Dir } from '../../data';

export interface FramePose {
  // 负数为引剑，0 是实际命中，正数为收招
  strike?: number;
  dir: Dir;
  time: number;
  phase: number;
  stride: number;
  moving: boolean;
  jump?: number;
  dash?: boolean;
  attack?: number;
  stage?: number;
  cast?: number;
  hurt?: number;
  flash?: boolean;
}

export function sampleActorFrame(sheets: ActorSheets, id: number, p: FramePose, scale: number) {
  const hero = id < 2,
    side = p.dir === 'left' || p.dir === 'right';
  const row = side ? 2 : p.dir === 'up' ? 1 : 0;
  const phase = p.stride % 1,
    step = Math.floor(phase * 8);
  const jump = p.jump === undefined ? 0 : Math.sin(p.jump * Math.PI);
  const strike = p.strike;
  const cast = p.cast ?? 0;
  const swing = p.attack ?? 0;
  const beat = Math.sin((p.time + p.phase) * 3);
  const walk = Math.sin(phase * Math.PI * 2);
  let sheet: HTMLImageElement | HTMLCanvasElement = sheets.cast,
    frame = id,
    cols = 4;
  const combat = id === 1 ? sheets.royalSkill : sheets.skill;
  if (hero) {
    sheet = id === 1 ? sheets.royal : sheets.hero;
    frame = row * 4 + (p.moving ? [0, 1, 1, 2, 0, 3, 3, 2][step] : 0);
    if (p.jump !== undefined || p.dash) {
      sheet = combat;
      frame = p.dash ? 14 : 12 + Math.min(3, Math.floor(p.jump! * 4));
    } else if (strike !== undefined) {
      if (!side) sheet = combat;
      frame = (side ? 12 : row * 4) + (strike < -0.53 ? 0 : strike < 0 ? 1 : strike < 0.52 ? 2 : 3);
    } else if (cast > 0) {
      sheet = combat;
      frame = 8 + Math.min(3, Math.floor(cast * 4));
    }
  } else if (p.dir === 'up' && sheets.castBack) {
    // 朝上走用背面立绘/背面步态条；背面素材缺失时落回正面。
    sheet = sheets.castBack;
    if (p.moving && sheets.walkBack) {
      sheet = sheets.walkBack;
      cols = 8;
      frame = id * 8 + step;
    }
  } else if (p.moving) {
    sheet = sheets.walk;
    cols = 8;
    frame = id * 8 + step;
  }
  const rise = jump * 19 + (p.moving ? Math.abs(walk) * 1.4 : beat * 0.34) + cast * 1.8;
  const dx = (side ? swing * 3 : 0) - (p.hurt ?? 0) * 1.8;
  const rotation =
    (side ? swing * 0.09 : swing * (p.stage === 1 ? -0.19 : 0.19)) +
    (p.moving ? walk * 0.034 : 0) +
    (p.hurt ?? 0) * 0.1;
  const w = (hero ? 45 : 42) * (scale > 1 ? 0.85 : 1);
  const sx = (frame % cols) * 96,
    sy = Math.floor(frame / cols) * 96;
  return { sheet, dx, rise, rotation, w, sx, sy, jump, cast };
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
  const { sheet, dx, rise, rotation, w, sx, sy, jump, cast } = sampleActorFrame(sheets, id, p, scale);
  c.save();
  c.translate(x, y);
  c.scale((p.dir === 'left' ? -1 : 1) * scale, scale);
  c.fillStyle = '#100b2699';
  c.beginPath();
  c.ellipse(0, 0, 7 - jump * 3, 2, 0, 0, Math.PI * 2);
  c.fill();
  if (cast > 0) {
    c.save();
    c.scale(1, 0.42);
    c.rotate(cast * 3);
    c.globalAlpha = 0.7 * Math.min(1, (1 - cast) * 6);
    c.strokeStyle = '#81fff6';
    c.lineWidth = 1.4;
    for (let i = 0; i < 6; i++) {
      c.rotate(Math.PI / 3);
      c.beginPath();
      c.arc(0, 0, 12 + cast * 9, 0, 0.85);
      c.stroke();
      c.fillStyle = '#fff4a5';
      c.fillRect(10 + cast * 9, -1, 2, 2);
    }
    c.restore();
  }
  c.translate(dx, -rise);
  c.rotate(rotation);
  if (p.flash) c.filter = 'brightness(1.85)';
  c.imageSmoothingEnabled = true;
  if (p.dash) {
    c.globalAlpha = 0.28;
    c.drawImage(sheet, sx, sy, 96, 96, -w / 2 - 8, (-w * 94) / 96, w, w);
    c.globalAlpha = 1;
  }
  c.drawImage(sheet, sx, sy, 96, 96, -w / 2, (-w * 94) / 96, w, w);
  c.restore();
}
