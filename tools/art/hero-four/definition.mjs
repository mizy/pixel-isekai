import { inspectTracks } from './quality.mjs';
import { actions, clip } from './motion.mjs';
export function definition(dir, { source, kit, sheet, crop, emit }) {
  const diagonal = dir === 'se' || dir === 'ne',
    away = dir === 'ne',
    side = dir === 'right' || diagonal,
    back = dir === 'up';
  const parts = [],
    bones = { hip: [null, 576, 965], chest: ['hip', 576, 865] };
  function add(id, parent, x, y, im, px, py) {
    bones[id] = [parent, 576 + x, 279 + y];
    emit(id, im);
    const path = id + '.png';
    parts.push({ id, path, pivot: [px, py], license: 'Pixel Isekai hero HD' });
  }
  // Three-quarter views share the side rig, with independent shoulder and hip spacing.
  const [head, body, arm, leg] = diagonal ? (away ? [
    crop(kit, 44, 464, 385, 387, 395, 377),
    crop(kit, 525, 458, 290, 420, 309, 463),
    crop(kit, 1044, 491, 139, 368, 106, 271),
    crop(kit, 1466, 466, 157, 406, 137, 336),
  ] : [
    crop(kit, 44, 17, 380, 379, 395, 377),
    crop(kit, 546, 17, 277, 422, 292, 463),
    crop(kit, 1046, 49, 148, 356, 109, 271),
    crop(kit, 1473, 21, 171, 408, 145, 336),
  ]) : standardParts();
  function standardParts() {
    const head = side
      ? crop(kit, 45, 26, 368, 370, 385, 377)
      : back
        ? crop(kit, 36, 468, 385, 381, 405, 377)
        : source.head;
    const body = side
      ? crop(kit, 564, 24, 218, 407, 221, 463)
      : back
        ? crop(kit, 525, 462, 289, 416, 340, 467)
        : source.body;
    const arm = side
      ? crop(kit, 1047, 52, 130, 355, 103, 271)
      : back
        ? crop(kit, 1042, 491, 134, 363, 110, 271)
        : null;
    const leg = side
      ? crop(kit, 1477, 27, 174, 397, 145, 336)
      : back
        ? crop(kit, 1481, 473, 142, 397, 116, 336)
        : null;
    return [head, body, arm, leg];
  }
  function limb(s) {
    const near = s === 1,
      l = near ? 'near' : 'far',
      x = diagonal ? s * (away ? 37 : -37) : side ? s * 9 : s * 56;
    const im = leg || (near ? source.boot : source.leg);
    if (side) {
      add(l, 'hip', x, 705, crop(im, 0, 0, 145, 173), 53, 0);
      add(l + 'Boot', l, x, 860, crop(im, 0, 140, 145, 196), 53, 15);
    } else add(l, 'hip', x, 705, im, Math.floor(im.width / 2), 0);
  }
  function sleeve(s) {
    const near = s === 1,
      l = near ? 'near' : 'far',
      x = diagonal ? s * (away ? 72 : -72) : side ? s * 10 : s * (back ? 101 : 111);
    const im = arm || (near ? source.right : source.left),
      w = im.width;
    add(l + 'Arm', 'chest', x, 521, crop(im, 0, 0, w, 151), Math.floor(w / 2), 40);
    add(l + 'Hand', l + 'Arm', x, 617, crop(im, 0, 120, w, im.height - 120), Math.floor(w / 2), 16);
  }
  if (!back)
    add(
      'scarf',
      'chest',
      side ? -52 : 98,
      482,
      crop(source.scarf, 0, 0, 143, 125, 143, 125, side),
      side ? 143 : 0,
      0,
    );
  if (side || back) sleeve(-1);
  if (back) sleeve(1);
  limb(-1);
  limb(1);
  if (!side && !back) {
    add('farCoat', 'hip', -83, 622, crop(source.coatL, 0, 0, 144, 297), 114, 0);
    add('nearCoat', 'hip', 83, 616, crop(source.coatR, 0, 0, 146, 304), 35, 0);
  }
  add('body', 'chest', 0, 427, body, diagonal ? (away ? 160 : 168) : side ? 137 : back ? 170 : 139, 0);
  if (back) add('scarf', 'chest', -78, 462, crop(source.scarf, 0, 0, 143, 125, 143, 125, true), 143, 0);
  if (!side && !back) sleeve(-1);
  if (!back) sleeve(1);
  add('head', 'chest', 0, side ? 470 : back ? 452 : 435, head, side ? 203 : back ? 203 : 224, 362);
  if (dir === 'down') {
    add('nod', 'head', 0, 435, crop(sheet, 43, 19, 568, 550, 413, 391), 206, 365);
    add('fist', 'chest', 111, 521, crop(sheet, 675, 64, 551, 495, 189, 170), 160, 36);
    add('sole', 'hip', 59, 754, crop(sheet, 135, 636, 342, 605, 148, 243), 74, 80);
    add('bent', 'hip', -18, 697, crop(sheet, 739, 640, 404, 595, 163, 233), 81, 0);
  }
  const input = {
    template: 'custom',
    fps: 25,
    parts,
    rig: { size: [1152, 1408], bones, layers: parts.map((p) => p.id) },
    clips: Object.fromEntries(
      Object.keys(actions)
        .filter((k) => dir !== 'down' || k !== 'walk')
        .map((k) => [k, clip(k, dir)]),
    ),
  };
  inspectTracks(dir, input.clips);
  return input;
}
