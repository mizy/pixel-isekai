import { tile, type Ink } from './monster-pixels';

const colors = {
  '#': '#140f27', k: '#342038', b: '#824027', o: '#d4812f', g: '#f0c75a', w: '#fff3ba',
  r: '#a21746', R: '#fd4058', p: '#ffb379', c: '#65f7ff', C: '#2177a1',
  d: '#163039', s: '#285142', m: '#478348', l: '#88b947', h: '#c3db69',
  e: '#974d3a', a: '#df9160', t: '#c0ae83', f: '#fff6d7',
  i: '#34314e', j: '#565778', u: '#889bbb', v: '#d0eaea',
} as const;

const diadem = tile(colors, [
  '...........###..........',
  '..........#wgg#.........',
  '##........#wgo#.......##',
  '#wg#..##.#wggob#..##.#g#',
  '#wgo##go##wgRob##go##gg#',
  '.#ggoogoogwgrboggooogob#',
  '.#gggogggggggggoggggob#.',
  '.#boogwwgggoboggwwggob#.',
  '..#wggooob#pRr#booogob#.',
  '..#go#cC#o#Rrr#o#cC#ob#.',
  '..#bogggggo#r#oggggobb#.',
  '...#bbbooooggoooobbbb#..',
  '....#################...',
]);

const ear = tile(colors, [
  '###.........',
  '#hl###......',
  '.#hlll####..',
  '.#lmsslllm##',
  '..#maeesmml#',
  '..#smaeeksm#',
  '...#smmeesmd',
  '....#smmmsdd',
  '.....#sssd#.',
  '......#dd#..',
  '.......##...',
]);

const skull = tile(colors, [
  '.....##############.....',
  '...##llllllllllmmms##...',
  '..#lhhhhhllllllllmmss#..',
  '.#lhhllllllllllmmmmsdd#.',
  '.#llllllmmmmmmmmmmmssd#.',
  '#mllmmmmmmmmmmmmmmssssd#',
  '#mlmmmmmmmmmmmmmmsssssd#',
  '#mllmmmmmmmmmmmmmmssssd#',
  '#smlmmmmmmmmmmmmmsssssd#',
  '#smmllmmmmmmmmmmmsssssd#',
  '.#smmmmmmmmmmmmssssssd#.',
  '..#dssmmmmmmmmmssssdd#..',
  '...#ddsssssssssssddd#...',
  '.....##############.....',
]);

const jaw = tile(colors, [
  '..##################..',
  '.#mlllllmmmmmmmmmmss#.',
  '#smlhhhhlllllmmmmmmss#',
  '#smllmmmlllllmmmmmmsd#',
  '#dsmmmssssmmmmmmmsssd#',
  '.#dssmmmmmmmmmmssssd#.',
  '..#ddssmmmmmmssssdd#..',
  '....##dddddddddd##....',
  '......##########......',
]);

const eye = tile(colors, [
  'hllmmm....',
  'mhhlllmm..',
  'ssmmmlllm.',
  '.##dddsss#',
  '.#pRRRr###',
  '..#RRrr##.',
  '..s#####m.',
  '.llmmssmm.',
]);

const tusk = tile(colors, [
  '..#..',
  '.#f#.',
  '.#f#.',
  '#fft#',
  '#fft#',
  '#ttb#',
  '.###.',
]);

export function royalHead(
  ink: Ink, x: number, y: number, back: boolean, side: boolean, hurt: boolean,
  crown = { x: x - 12, y: y - 10 },
) {
  const { d, m, l, h, s, k, g, w, b } = colors;
  if (!side) ear(ink, x + 8, y + 1, true);
  skull(ink, x - 12, y);
  ear(ink, x - 20, y + 1);
  ink(b, x - 14, y + 9, 4, 5);
  ink(g, x - 14, y + 9, 3, 4);
  ink(d, x - 13, y + 10, 1, 2);
  ink(w, x - 14, y + 9, 1, 2);
  if (back) {
    ink(s, x - 10, y + 3, 20, 3);
    ink(m, x - 8, y + 5, 12, 3);
    ink(l, x - 7, y + 6, 6);
    ink(d, x - 8, y + 11, 16, 7);
    ink(s, x - 6, y + 11, 12, 4);
    ink(m, x - 5, y + 11, 8, 2);
  } else {
    const face = x + (side ? 5 : 0);
    const mouth = face + (side ? 2 : 0);
    if (side) {
      ink(d, x + 6, y + 6, 9, 9);
      ink(m, x + 7, y + 7, 6, 5);
      ink(l, x + 7, y + 10, 8, 2);
    }
    jaw(ink, mouth - 11, y + 11);
    ink(colors['#'], mouth - 8, y + 11, 16, hurt ? 5 : 3);
    ink(k, mouth - 5, y + 13, 10, 1);
    ink(colors.r, mouth - 3, y + (hurt ? 15 : 13), 6);
    tusk(ink, mouth - 9, y + 9);
    if (!side) tusk(ink, mouth + 4, y + 9);
    const near = face - 10;
    ink(colors.t, near + 4, y + 2, 2, 3);
    ink(colors.t, near + 2, y + 9, 2, 3);
    eye(ink, near, y + 3);
    if (!side) eye(ink, face, y + 3, true);
    if (hurt) {
      ink(k, near + 1, y + 7, 7, 2);
      if (!side) ink(k, face + 2, y + 7, 7, 2);
    }
    const nose = face + (side ? 6 : 0);
    ink(d, nose - 4, y + 8, 8, 4);
    ink(s, nose - 3, y + 7, 6, 4);
    ink(l, nose - 3, y + 7, 6, 2);
    ink(h, nose - 2, y + 7, 3);
    ink(m, nose - 1, y + 9, 2, 2);
  }
  diadem(ink, crown.x, crown.y);
  if (back) {
    ink(b, x - 3, y - 2, 6, 3);
    ink(g, x - 2, y - 2, 4, 2);
  }
}

export const pauldron = tile(colors, [
  '.....######....',
  '...##wggggo##..',
  '..#wgouuuubgo#.',
  '.#wouuvvujjjbo#',
  '.#guuuujjjjjib#',
  '#gojjjjjjjiiik#',
  '#gjjjjiiiiikkk#',
  '#oggggggooobb#.',
  '.#boooooobbb#..',
  '.#ijjiiiiikk#..',
  '..#jujjjik##...',
  '...#######.....',
]);

export const boot = tile(colors, [
  '.#########.',
  '.#biijjib#.',
  '.#oggogob#.',
  '.#kijjjik#.',
  '##ijuujiik#',
  '#ijjjjiiik#',
  '#kkkiiiikk#',
  '.#########.',
]);

export const fist = tile(colors, [
  '..######..',
  '.#oggggb#.',
  '.#bijjib#.',
  '.#kkiikk#.',
  '#mlhllmms#',
  '#smlmmlms#',
  '#dsmsmsmd#',
  '.#ddsssd#.',
  '..######..',
]);

export const mace = tile(colors, [
  '......##......',
  '.....#vu#.....',
  '.....#uj#.....',
  '...##iiii##...',
  '..#juuuujji#..',
  '..#ijjjiiik#..',
  '..#boobobbk#..',
  '.##oobbobbk##.',
  '#vujb#v#bbiuj#',
  '.##b#vuubkk##.',
  '..#bb#j#bbk#..',
  '..#ojjjjjib#..',
  '..#guuuujjo#..',
  '...#iiggii#...',
  '....#bbbb#....',
  '.....####.....',
]);
