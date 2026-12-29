import { kingRig, mantleJoint, type Joint, type KingRig } from './king-rig';
import type { Dir } from '../../data';
import { boot, fist, mace, pauldron, royalHead } from './king-regalia';
import { pixels, type Ink } from './monster-pixels';

const outline = '#140f27';
const gold = '#f0c75a';
const shine = '#fff3ba';

function cape(ink: Ink, sway: number, collar: Joint, back: boolean) {
  const dip = Math.min(1, collar.y + 34);
  // Stepped folds open from the collar. Only the trailing hem gets full sway.
  for (let band = 0; band < 8; band++) {
    const y = Math.round(collar.y + (dip - 6 - collar.y) * band / 7);
    const x = collar.x + Math.round(sway * band / 7);
    const w = 13 + band;
    ink(outline, x - w, y, w * 2, 5);
    ink('#621437', x - w + 1, y, w * 2 - 2, 4);
    ink('#b32243', x - w + 2, y, 5, 4);
    ink('#ff5350', x - w + 3, y, 2, 4);
    ink('#a61d43', x + w - 7, y, 5, 4);
    ink('#da313e', x + w - 4, y, 2, 4);
    if (back) {
      ink('#931b40', x - 8, y, 14, 4);
      ink('#cf2442', x - 7, y, 8, 4);
      ink('#ed3d46', x - 6, y, 3, 4);
    }
  }
  const hem = sway + collar.x;
  for (const sign of [-1, 1]) {
    const x = hem + (sign < 0 ? -20 : 11);
    ink(outline, x, dip - 3, 9, 2);
    ink('#d4812f', x + 1, dip - 5, 7, 2);
    ink(gold, x + 2, dip - 5, 3);
    ink(outline, x + 3, dip - 6, 2, 4);
  }
  if (back) {
    for (let i = 0; i < 4; i++) {
      ink(outline, hem - 10 + i * 6, dip - 3 - i % 2, 3, 3);
      ink('#d4812f', hem - 10 + i * 6, dip - 5 - i % 2, 3, 2);
    }
    ink('#d4812f', hem - 3, dip - 5, 10);
    ink(gold, collar.x - 1, dip - 25, 2, 15);
    ink(gold, collar.x - 6, dip - 19, 12, 2);
    ink(gold, collar.x - 3, dip - 21, 6, 6);
    ink('#621437', collar.x - 2, dip - 20, 4, 4);
    ink('#65f7ff', collar.x - 1, dip - 19, 2, 2);
  }
}

function cuirass(ink: Ink, x: number, y: number) {
  ink(outline, x - 13, y, 26, 21);
  ink('#34314e', x - 12, y + 1, 24, 18);
  ink('#565778', x - 10, y + 2, 16, 10);
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const left = x + (sign < 0 ? -11 + i * 3 : 8 - i * 3);
      ink('#889bbb', left, y + 7 + i, 3, 2);
      ink('#201d39', left, y + 10 + i, 3, 2);
      ink('#d4812f', left, y + 3 + i, 3);
    }
  }
  ink(outline, x - 12, y + 13, 24, 5);
  ink('#824027', x - 11, y + 14, 22, 3);
  ink(gold, x - 4, y + 13, 8, 5);
  ink('#824027', x - 3, y + 14, 6, 3);
  ink(shine, x - 4, y + 13, 4);
  ink(gold, x - 1, y + 15, 4);
  ink(outline, x - 4, y + 5, 8, 6);
  ink(outline, x - 2, y + 11, 4, 2);
  ink(gold, x - 1, y + 11, 2);
  ink(gold, x - 3, y + 5, 6, 5);
  ink('#2177a1', x - 2, y + 6, 4, 4);
  ink('#65f7ff', x - 2, y + 6, 3, 2);
  ink('#65f7ff', x - 1, y + 8, 1, 2);
  ink('#ffffff', x - 2, y + 6);
}

function segment(ink: Ink, a: Joint, b: Joint, armed: boolean) {
  if (a.y > b.y) [a, b] = [b, a];
  const length = b.y - a.y;
  for (let i = 0; i <= length; i++) {
    const x = a.x + Math.round((b.x - a.x) * i / (length || 1));
    const y = a.y + i;
    ink(outline, x - 4, y, 8, 2);
    ink(armed ? '#285142' : '#478348', x - 3, y, 6);
    if (armed) ink('#478348', x - 2, y, 3);
  }
}

function limb(ink: Ink, arm: KingRig['armed'], armed: boolean) {
  const { shoulder, elbow, hand } = arm;
  segment(ink, shoulder, elbow, armed);
  segment(ink, elbow, hand, armed);
  if (armed && Math.abs(hand.y - shoulder.y) > 6) {
    ink(outline, elbow.x - 4, elbow.y - 2, 8, 5);
    ink('#565778', elbow.x - 3, elbow.y - 1, 6, 3);
    ink('#889bbb', elbow.x - 3, elbow.y - 1, 4);
    ink(gold, elbow.x + 1, elbow.y, 2);
  }
}

function weapon(ink: Ink, p: KingRig, warning: boolean) {
  const { hand } = p.armed;
  const { hammer } = p;
  limb(ink, p.armed, true);
  const length = Math.abs(hammer.y - hand.y);
  const sign = Math.sign(hammer.y - hand.y);
  for (let i = -6; i <= length; i++) {
    const x = hand.x + Math.round((hammer.x - hand.x) * i / length);
    const y = hand.y + sign * i;
    ink(outline, x - 3, y, 6);
    ink('#824027', x - 2, y, 4);
    ink(i % 4 ? '#d4812f' : '#342038', x - 2, y, 2);
  }
  // At impact the steel clears the hand and the chips fan out at ground level.
  if (hammer.y > hand.y) {
    ink('#d4812f', 24, -26, 2, 8);
    ink(shine, 25, -22, 1, 5);
    ink(gold, 11, -5, 3, 2);
    ink('#d4812f', 8, -7, 2, 2);
    ink(shine, 24, -3, 3);
    ink(gold, 25, -6, 2);
  }
  mace(ink, hammer.x - 7, hammer.y - 8);
  if (warning) {
    ink('#ff364b', hammer.x - 5, hammer.y + 4, 10, 2);
    ink(shine, hammer.x - 3, hammer.y + 4, 4);
    ink('#ff364b', hammer.x - 2, hammer.y - 5, 4);
  }
  fist(ink, hand.x - 5, hand.y - 5);
}

function spell(ink: Ink, x: number, y: number, stage: number) {
  const r = [0, 2, 4, 6, 3][stage];
  ink('#462269', x - r, y - 2, r * 2 + 1, 5);
  ink('#2177a1', x - 2, y - r, 5, r * 2 + 1);
  ink('#65f7ff', x - r, y, 2 * r + 1);
  ink('#65f7ff', x, y - r, 1, 2 * r + 1);
  ink('#ffffff', x - 1, y - 1, 3, 3);
  ink('#ff5fd2', x - r - 1, y - r, 2, 2);
  ink('#ff5fd2', x + r, y + r, 2, 2);
}

export function drawMantle(
  ctx: CanvasRenderingContext2D, sx: number, sy: number, dir: Dir, column: number,
  sway: number, warning: boolean, step = 0,
) {
  cape(pixels(ctx, sx, sy, dir === 'left'), sway, mantleJoint(column, warning, step), false);
}

function freeHand(ink: Ink, p: KingRig) {
  const { hand, shoulder } = p.free;
  const reach = shoulder.y - hand.y;
  if (reach > 4) {
    ink(outline, hand.x - 4, hand.y, 8, reach - 1);
    ink('#285142', hand.x - 3, hand.y, 6, reach - 2);
    ink('#88b947', hand.x - 3, hand.y, 2, reach - 4);
  }
  fist(ink, hand.x - 5, hand.y - 4);
  if (p.spell) spell(ink, p.focus.x, p.focus.y, p.spell);
}

export function drawRegalia(
  ctx: CanvasRenderingContext2D, sx: number, sy: number, dir: Dir, column: number,
  sway: number, warning: boolean, step = 0,
) {
  const p = kingRig(dir, column, warning, step);
  const { back, side, torso: { x, y } } = p;
  const ink = pixels(ctx, sx, sy, dir === 'left' || back);
  for (const [i, leg] of p.legs.entries()) {
    const { hip, knee } = leg;
    const height = leg.boot.y + 5 - hip.y;
    ink(outline, hip.x - 4, hip.y, 8, height);
    ink('#824027', hip.x - 3, hip.y + 1, 6, height - 2);
    ink('#d4812f', knee.x - 3, knee.y, 5, 2);
    ink('#342038', knee.x - 1, knee.y - 1, 4, 3);
    boot(ink, leg.boot.x - 5, leg.boot.y, i > 0);
  }
  if (side) {
    limb(ink, p.free, false);
    pauldron(ink, p.free.shoulder.x - 5, p.free.shoulder.y - 7);
    freeHand(ink, p);
  }
  ink(outline, x - 19, y + 4, 38, 10);
  ink('#285142', x - 18, y + 5, 36, 8);
  cuirass(ink, x, y);
  if (back) cape(ink, sway, p.torso, true);
  else {
    ink(outline, x - 5, y + 18, 10, 9);
    ink('#a21746', x - 4, y + 18, 8, 7);
    ink('#da313e', x - 3, y + 18, 3, 6);
    ink(gold, x - 4, y + 24, 8);
    ink(gold, x - 1, y + 20, 2, 6);
  }
  // A high folded collar closes the gap under the jaw in profile and back view.
  ink(outline, x - 13, y - 5, 26, 9);
  ink('#621437', x - 12, y - 4, 24, 7);
  ink('#cf2442', x - 11, y - 4, 22, 4);
  ink('#ff5350', x - 10, y - 3, 20, 2);
  ink('#a21746', x - 8, y + 2, 16, 2);
  ink('#d4812f', x - 6, y + 4, 12);
  if (!side) {
    limb(ink, p.free, false);
    pauldron(ink, p.free.shoulder.x - 4, p.free.shoulder.y - 7);
  }
  pauldron(ink, p.armed.shoulder.x - 9, p.armed.shoulder.y - 6, true);
  if (back) weapon(ink, p, warning);
  royalHead(ink, p.head.x, p.head.y, back, side, p.recoil, p.crown);
  if (!side) freeHand(ink, p);
  if (!back) weapon(ink, p, warning);
}
