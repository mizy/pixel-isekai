import { ACTION_FRAMES, MONSTER_FRAMES, type Monster } from '../../data';
import { pixels, tile, type Ink } from './monster-pixels';

const shell = '#22243d';
const cyan = '#67f5ff';
const pink = '#ff5fd2';
const night = '#171432';
const ice = '#fffaff';
const violet = '#6963ae';
const palette = Object.freeze({
  '#': shell, n: night, v: violet, m: '#a5a3ce', b: '#c6c7ec', i: ice,
  c: cyan, p: pink, r: '#ad277a', s: '#52438a', w: '#ffffff',
});
const eye = tile(palette, [
  '##....',
  'nn##..',
  'nrpn##',
  'npwpnn',
  'nrppn#',
  '.#nn#.',
]);
const fracture = tile(palette, [
  '....#c...',
  '...#nc...',
  '..#sn....',
  '..cn#....',
  '...np#...',
  '....nn#..',
  '...cn#...',
  '...n#....',
  '..pn#....',
]);
const shard = tile(palette, [
  '.cc#',
  'cbv#',
  'vsn#',
  '.pp.',
]);

function star(ink: Ink, x: number, y: number, size: number) {
  ink(cyan, x - size, y, size * 2 + 1);
  ink(cyan, x, y - size - 1, 1, size * 2 + 3);
  ink('#ffffff', x - 1, y - 1, 3, 3);
  ink(pink, x + size, y - 2);
}

function drift(ink: Ink, step: number, flash: boolean) {
  // The asymmetric frame leaves 30px on the left for a dissolving trail.
  for (let i = 0; i < 3; i++) {
    const phase = (step + i * 3) % 8;
    const x = -14 - phase * 2;
    const y = -21 + i * 6 - (phase % 3);
    ink(phase < 5 ? violet : '#52438a', x, y, 3, 3);
    ink(i === 1 ? cyan : pink, x - 2, y, flash ? 7 : 3);
    ink(ice, x, y, 1, 2);
  }
  shard(ink, -18 - step, -9 - (step % 4));
}

function rift(ink: Ink, y: number, step: number, opening: number) {
  ink(violet, -10, y - 1, 20, 5 + opening);
  ink(night, -10, y, 20, 3 + opening);
  ink('#52438a', -7, y + 1, 6);
  ink('#52438a', 3, y + 2, 5);
  ink(pink, -11, y - 1, 8);
  ink(cyan, 1, y + 3 + opening, 9);
  ink(pink, -7 + step, y + 2, 2);
  ink(ice, 7 - step, y + 1);
  if (!opening) {
    const core = step < 4 ? step - 1 : 6 - step;
    ink('#52438a', core - 2, y, 5, 3);
    ink(cyan, core - 2, y + 1, 5);
    ink(cyan, core, y - 1, 1, 5);
    ink('#ffffff', core, y + 1);
  }
  if (opening) {
    for (let i = 0; i < 3; i++) {
      ink(ice, -7 + i * 6, y, 3);
      ink('#c6c7ec', -6 + i * 6, y + 1);
      ink(ice, -4 + i * 5, y + 2 + opening, 2);
    }
  }
}

export function drawRift(
  ctx: CanvasRenderingContext2D, m: Monster, sx: number, sy: number, time: number, col: number,
): number {
  const { rate, steps } = MONSTER_FRAMES.eraser;
  const tau = Math.PI * 2;
  const angle = ((time * rate + m.phase) % tau + tau) % tau;
  const step = Math.min(steps - 1, Math.floor(angle / tau * steps));
  const { attack, cast, hurt, idle } = ACTION_FRAMES;
  const bite = col >= attack && col < cast ? col - attack : -1;
  const spell = col >= cast && col < hurt ? col - cast : -1;
  const stride = col < idle ? [1, 0, -1, 0][col] : 0;
  const flash = m.flashT > 0 || m.hurtT > 0;
  const recoil = col >= hurt ? (col === hurt ? -2 : -1) : 0;
  const bob = [0, 1, 1, 1, 0, -1, -1, -1][step];
  const walking = bob - Math.abs(stride) + (col === ACTION_FRAMES.walk + 3 ? 1 : 0);
  const lift = bite >= 0 ? [1, -1, 2, 0][bite] : spell >= 0 ? [0, -1, -2, -1][spell] : walking;
  const side = m.dir === 'left' || m.dir === 'right';
  const back = m.dir === 'up';
  const lunge = bite >= 0 ? [-1, -2, 2, 1][bite] : 0;
  const dx = side ? (m.dir === 'left' ? -1 : 1) * (lunge + recoil + stride) : recoil;
  const y = sy + lift;
  const ink = pixels(ctx, sx + dx, y, m.dir === 'left');
  drift(pixels(ctx, sx, sy, false), step, flash);
  // Floating facets rock in opposition at the bottom of the shell.
  shard(ink, -8, -6 + stride);
  shard(ink, 4, -6 - stride);
  ink(shell, -11, -23, 22, 18);
  ink(shell, -8, -25, 16, 2);
  ink(shell, -10, -24, 20);
  ink(flash ? '#ffffff' : '#e1e1fa', -10, -22, 20, 16);
  ink('#c6c7ec', -8, -24, 16, 2);
  ink(ice, -9, -23, 17, 3);
  ink('#ffffff', -7, -23, 9);
  ink('#a5a3ce', -10, -20, 20, 1);
  const seam = side ? -2 : -7;
  ink(violet, -10, -21, seam + 10, 15);
  ink('#a5a3ce', -9, -21, seam + 9, 11);
  ink('#c6c7ec', seam, -19, 1, 12);
  ink('#c6c7ec', seam + 1, -8, 9 - seam, 2);
  ink(ice, seam + 1, -19, 8 - seam);
  ink('#a5a3ce', 9, -18, 1, 11);
  ink('#c6c7ec', seam, -22, 2, 2);
  ink(violet, seam - 1, -23, 2);
  ink('#ffffff', seam + 1, -21, 6);
  ink('#a5a3ce', 3, -24, 3);
  ink('#c6c7ec', 4, -23, 2);
  ink(shell, 6, -23, 4, 3);
  ink(violet, 6, -21, 3);
  ink(cyan, 7, -23, 2);
  ink(pink, 10, -25, 2, 2);
  ink(shell, -10, -9, 3, 3);
  ink(pink, -11, -8, 2);
  ink(violet, -6, -7, 3);
  ink('#a5a3ce', 3, -7, 5);
  ink(shell, 8, -7, 2, 2);
  ink(cyan, 9, -6, 2);
  const opening = bite >= 0 ? [1, 3, 0, 1][bite] : 0;
  rift(ink, -12, step, opening);
  if (back || side) fracture(ink, back ? -3 : -9, -22);
  if (!back) {
    if (col === hurt) {
      ink(night, side ? 1 : -6, -16, 6, 2);
      if (!side) ink(night, 3, -16, 6, 2);
    } else {
      eye(ink, side ? 2 : -6, -19);
      if (!side) eye(ink, 3, -19, true);
    }
  }
  if (flash) {
    ink('#ffffff', -12, -18, 8, 2);
    ink(pink, 4, -9, 8);
    ink(cyan, -12, -10, 7);
  }
  if (spell >= 0) {
    const radius = [2, 3, 5, 2][spell];
    ink(night, -radius, -13 - radius, radius * 2 + 1, radius * 2 + 1);
    ink(violet, -radius + 1, -12 - radius, radius * 2 - 1, radius * 2 - 1);
    star(ink, 0, -13, radius);
    ink(pink, -11, -16 + spell, 5);
    ink(cyan, 6, -9 - spell, 5);
  } else if (back || step % 4 === 2) {
    star(ink, back ? 1 : -3, back ? -16 : -11, back ? 3 : 2);
  }
  return y;
}
