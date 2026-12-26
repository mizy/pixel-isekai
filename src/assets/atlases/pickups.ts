import type { PickupKind } from '../../data';
import { pixels, tile } from './monster-pixels';

const colors = Object.freeze({
  '#': '#151229',
  w: '#fff9d8',
  b: '#9b492d',
  o: '#ed952c',
  y: '#ffdb5e',
  g: '#427044',
  l: '#9cca52',
  f: '#e1f696',
  t: '#178679',
  m: '#4edeae',
  s: '#b7fff5',
  i: '#453394',
  p: '#835aea',
  c: '#76d7ff',
  r: '#ed8960',
});

const loot = Object.freeze({
  coin: tile(colors, [
    '...####...',
    '..#byyo#..',
    '.#oywwyo#.',
    '.#ywboyb#.',
    '.#yyboyb#.',
    '.#oyboyb#.',
    '.#boyyob#.',
    '..#boob#..',
    '...####...',
  ]),
  herb: tile(colors, [
    '.....###..',
    '....#flg#.',
    '.####lg#..',
    '#flg#g###.',
    '#llg##flg#',
    '.##ggllg#.',
    '...#yg##..',
    '..#ob#....',
    '...##.....',
  ]),
  gel: tile(colors, [
    '....##....',
    '...#sm#...',
    '..#swmt#..',
    '.#swmmmt#.',
    '.#smmmmt#.',
    '#mmsmmttt#',
    '#tmmtttst#',
    '.#tttttt#.',
    '..######..',
  ]),
  ink: tile(colors, [
    '...####...',
    '...#yo#...',
    '..#sccs#..',
    '...#cc#...',
    '..#sppp#..',
    '.#swpppi#.',
    '.#cpppii#.',
    '.#ipiiic#.',
    '..######..',
  ]),
  ear: tile(colors, [
    '........##',
    '.....###f#',
    '...##fllg#',
    '..#flgrg#.',
    '.#flgrbg#.',
    '.#lgbrg#..',
    '.#gggyo#..',
    '..###ow#..',
    '.....##...',
  ]),
} satisfies Record<PickupKind, ReturnType<typeof tile>>);

export function drawPickup(ctx: CanvasRenderingContext2D, kind: PickupKind, x: number, y: number) {
  loot[kind](pixels(ctx, x, y, false), -5, -8);
}
