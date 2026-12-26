// Parametric layered source. Coordinates are in the original 96px cast cells.
// The source order is documented in docs/art/cast-portraits.txt.
import { makeBuf } from '../../scripts/pixel-buffer.mjs';
import { checkImage } from '../assets/rgba.mjs';

const center = 48;

function crop(sheet, cell) {
  checkImage(sheet, 384, 384);
  const image = makeBuf(96, 96);
  for (let y = 0; y < 96; y++) {
    const i = ((Math.floor(cell / 4) * 96 + y) * sheet.w + cell % 4 * 96) * 4;
    image.data.set(sheet.data.subarray(i, i + 384), y * 384);
  }
  return image;
}

function paint(target, x, y, source, sx = x, sy = y) {
  const i = (sy * 96 + sx) * 4;
  target.data.set(source.data.subarray(i, i + 4), (y * 96 + x) * 4);
}

// Retain the crown, feather and fringe. Build the missing right profile from
// rear locks, one intact eye, cheek and a stepped silhouette at nose and chin.
function profile(front, back) {
  const head = makeBuf(96, 96);
  const edge = [64, 63, 63, 63, 63, 63, 65, 65, 63, 63, 62, 61, 59, 56];
  for (let y = 0; y < 54; y++) {
    for (let x = 20; x < 74; x++) {
      if (y < 40 || x < 39) {
        if (y >= 35 && x >= 45 && x < 55) paint(head, x, y, front, x - 6, y);
        else paint(head, x, y, front);
      } else if (x <= edge[y - 40]) {
        const temple = [55, 55, 54, 54, 54, 54, 54, 53, 53, 52, 52, 51, 50, 50][y - 40];
        if (x < temple) paint(head, x, y, back, x - 2, Math.min(y, 51));
        else if (x === edge[y - 40]) paint(head, x, y, front, 43, 53);
        else paint(head, x, y, front, Math.min(55, x - 6), y);
      }
    }
  }
  return head;
}

function split(source, { dress, waist }, rear) {
  const head = makeBuf(96, 96), chest = makeBuf(96, 96), skirt = makeBuf(96, 96);
  const arms = [makeBuf(96, 96), makeBuf(96, 96)];
  const legs = [makeBuf(96, 96), makeBuf(96, 96)];
  const hem = dress ? 91 : 78;
  for (let y = 0; y <= 94; y++) {
    for (let x = 20; x < 76; x++) {
      const d = Math.abs(x - 47.5);
      const side = Number(x >= center);
      if (y < 54) {
        paint(head, x, y, source);
        continue;
      }
      const seam = dress ? (y < 67 ? 6 : y < 72 ? 8 : 10) :
        (y < 63 ? 6 : y < 69 ? 7 : y < 73 ? 9 : 11);
      const arm = y < 76 && d > seam;
      if (arm) paint(arms[side], x, y, source);
      if (y < waist) {
        // Continue the bodice behind the sleeves.
        if (d <= 8) paint(chest, x, y, source, arm ? (side ? 53 : 42) : x);
      } else if (y <= hem) {
        const radius = dress ? 10 + (y - waist) * 1.25 : 8 + (y - waist) * 0.9;
        if (dress && y < 80 && d > 9) {
          // Continue red folds under the cuff using the cloth immediately below.
          const inward = Math.round((80 - y) * .82);
          const sampleX = x + (side ? inward : -inward);
          paint(skirt, x, y, source, sampleX, 80);
        } else if (!arm && (dress || d <= 12)) paint(skirt, x, y, source);
        else if (arm && d <= Math.min(radius, 12)) paint(skirt, x, y, source, side ? 47 + seam : 48 - seam);
      }
      if (dress) {
        // Extend the small exposed shoes upward under the apron. Preserve the
        // curved centre opening and keep the trailing trim on the cloth bone.
        if (y >= 83 && d >= 2 && d <= 9) {
          const sy = Math.max(91, y);
          paint(legs[side], x, y, source, x, sy);
          if (y >= (rear ? 88 : 89)) skirt.data.fill(0, (y * 96 + x) * 4, (y * 96 + x + 1) * 4);
        }
      } else if (y >= 75 && d <= 16) {
        paint(legs[side], x, y, source, x, Math.max(79, y));
      }
    }
  }
  return { head, chest, skirt, arms, legs };
}

const residents = [
  { cell: 2, actorId: 'mira', dress: false, waist: 67, elbow: 65, knee: 81, shoulder: 9, cuff: 11, shoe: 79 },
  { cell: 3, actorId: 'roland', dress: false, waist: 67, elbow: 65, knee: 81, shoulder: 9, cuff: 11, shoe: 79 },
  { cell: 4, actorId: 'geln', dress: false, waist: 67, elbow: 65, knee: 81, shoulder: 11, cuff: 14, shoe: 79 },
  { cell: 5, actorId: 'luna', dress: true, waist: 68, elbow: 66, knee: 82, shoulder: 9, cuff: 12, shoe: 91 },
  { cell: 6, actorId: 'rosa', dress: true, waist: 68, elbow: 66, knee: 82, shoulder: 9, cuff: 12, shoe: 91 },
  { cell: 7, actorId: 'aila', dress: true, waist: 68, elbow: 66, knee: 82, shoulder: 9, cuff: 12, shoe: 91 },
  { cell: 8, actorId: 'balo', dress: false, waist: 67, elbow: 65, knee: 81, shoulder: 11, cuff: 14, shoe: 79 },
  { cell: 9, actorId: 'lily', dress: false, waist: 67, elbow: 65, knee: 81, shoulder: 9, cuff: 11, shoe: 79 },
  { cell: 10, actorId: 'vera', dress: true, waist: 68, elbow: 66, knee: 82, shoulder: 9, cuff: 12, shoe: 91 },
  { cell: 11, actorId: 'ranger', dress: false, waist: 67, elbow: 65, knee: 81, shoulder: 9, cuff: 11, shoe: 79 },
  { cell: 12, actorId: 'tom', dress: false, waist: 67, elbow: 65, knee: 81, shoulder: 9, cuff: 11, shoe: 79 },
  { cell: 13, actorId: 'pip', dress: true, waist: 68, elbow: 66, knee: 82, shoulder: 9, cuff: 12, shoe: 91 },
  { cell: 14, actorId: 'nico', dress: true, waist: 68, elbow: 66, knee: 82, shoulder: 9, cuff: 12, shoe: 91 },
  { cell: 15, actorId: 'bain', dress: false, waist: 67, elbow: 65, knee: 81, shoulder: 9, cuff: 11, shoe: 79 },
];

export const residentCells = Object.freeze(residents.map(({ cell }) => cell));

export function description(cell) {
  const rig = residents.find((item) => item.cell === cell);
  if (!rig) throw new RangeError('Unknown resident binding');
  return rig;
}

export function residentLayers(cell, sheets) {
  const rig = description(cell);
  const front = crop(sheets.front, cell), back = crop(sheets.back, cell);
  // The purple key removed dark folds under the witch hat. Complete the
  // backing on this working copy, preserving every painted head pixel.
  if (rig.actorId === 'luna') {
    for (let y = 41; y <= 73; y++) {
      const radius = y < 54 ? 10 : y < 62 ? 11 : 14;
      for (let x = center - radius; x < center + radius; x++) {
        const i = (y * 96 + x) * 4;
        if (back.data[i + 3] > (y < 54 ? 0 : 100)) continue;
        const fold = Math.abs(x - center) % 4;
        back.data.set([40 + fold * 6, 23 + fold * 4, 66 + fold * 9, 255], i);
      }
    }
  }
  const down = split(front, rig, false), up = split(back, rig, true);
  const right = { ...down, head: profile(front, back), legs: [down.legs[1], down.legs[1]] };
  return { down, right, up };
}

// Lay out transparent parts in the same 48px rows as the hero. Reserve the
// first three slots for the shared weapons. Keep a clear gutter on every edge.
function packRow(sheet, row) {
  let next = 145;
  return (layer, u, v, from, to, shade = 1) => {
    let left = u, right = u, top = v, bottom = v;
    for (let y = from; y < to; y++) {
      for (let x = 0; x < 96; x++) {
        if (!layer.data[(y * 96 + x) * 4 + 3]) continue;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
    const w = right - left + 1, h = bottom - top + 1;
    if (next + w >= sheet.w || h > 46) throw RangeError('Resident parts overflow');
    const slot = next, line = row * 48 + 1;
    next += w + 2;
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const i = (96 * y + x) * 4;
        const j = (sheet.w * (line + y - top) + slot + x - left) * 4;
        sheet.data.set(layer.data.subarray(i, i + 4), j);
        if (shade !== 1) for (let k = 0; k < 3; k++) sheet.data[j + k] *= shade;
      }
    }
    return [slot, line, w, h, u - left, v - top, u, v];
  };
}

// Work on copies so the original walk frames and their protected masks stay intact.
function body(parts, rig, side, put) {
  const { waist, elbow, knee, shoulder, cuff, shoe } = rig;
  const torso = makeBuf(96, 96), coat = makeBuf(96, 96), collar = makeBuf(96, 96);
  for (let y = 51; y < waist + 2; y++) {
    for (let x = 40; x < 56; x++) {
      const sy = Math.min(waist - 1, Math.max(54, y));
      if (y < 54 && Math.abs(x - 47.5) > 5) continue;
      // The scarf slot carries this outfit's collar, with cloth behind it.
      const trim = y >= 54 && y <= 57 && x >= 43 && x < 53;
      if (trim) paint(collar, x, y, parts.chest);
      paint(torso, x, y, parts.chest, x, trim ? 58 : sy);
    }
  }
  for (let y = waist - 2; y < 96; y++) {
    for (let x = 20; x < 76; x++) {
      const sx = side ? 48 + Math.round((x - 48) / .83) : x;
      paint(coat, x, y, parts.skirt, sx, Math.max(waist, y));
    }
  }
  function limb(near) {
    const index = Number(side ? !near : near);
    const sign = index ? 1 : -1;
    const arm = makeBuf(96, 96), leg = makeBuf(96, 96);
    const sx = center + sign * (side ? 2 : shoulder);
    const ex = side ? sx : center + sign * cuff;
    const hip = side ? center : center + sign * 6;
    const legX = side ? 54 : hip;
    for (let y = 54; y < 76; y++) {
      // Straighten the sleeve in profile, keeping its original cuff and fingers.
      const axis = shoulder + Math.round((cuff - shoulder) * (y - 57) / (elbow - 57));
      const dx = side ? sx - (center + sign * axis) : 0;
      for (let x = 20; x < 76; x++) paint(arm, x + dx, y, parts.arms[index], x, y);
    }
    for (let y = waist; y < 95; y++) {
      for (let x = legX - 10; x <= legX + 10; x++) {
        if (y < shoe && Math.abs(x - legX) > 3) continue;
        paint(leg, x + hip - legX, y, parts.legs[index], x, Math.max(shoe, y));
      }
    }
    const shade = side && !near ? .72 : 1;
    return {
      upper: put(arm, sx, 57, 54, elbow + 3, shade),
      glove: put(arm, ex, elbow, elbow - 2, 76, shade),
      thigh: put(leg, hip, waist + 2, waist, knee + 3, shade),
      boot: put(leg, hip, knee, knee - 2, 95, shade),
    };
  }
  // Some rear veils leave the neck translucent. Move the hinge up to the
  // nearest solid centre pixel without changing the artwork or its rest pose.
  let neck = 53;
  while (neck >= 34 && parts.head.data[(neck * 96 + center) * 4 + 3] <= 100) neck--;
  if (neck < 34) throw Error('No solid head anchor for ' + rig.actorId);
  return {
    head: put(parts.head, center, neck, 0, 54),
    torso: put(torso, 48, waist, 51, waist + 2),
    scarf: put(collar, 48, 55, 54, 58),
    coat: put(coat, 48, waist, waist - 2, 96),
    near: limb(true),
    far: limb(false),
  };
}

export function bakeResidentParts(cell, sheets) {
  const rig = description(cell);
  const { down, up, right } = residentLayers(cell, sheets);
  const sheet = makeBuf(720, 144);
  const front = body(down, rig, false, packRow(sheet, 0));
  const back = body(up, rig, false, packRow(sheet, 1));
  const side = body(right, rig, true, packRow(sheet, 2));
  return { sheet, views: { front, back, side } };
}
