import { hash, pool, stamp, type Paint } from './masonry';

const gold = Object.freeze(['#371d38', '#87452e', '#c1813a', '#f9c861', '#fff0af', '#f45063']);

function crest(p: Paint, x: number, y: number, muted=false) {
  const palette=muted?['#321d34','#6e3e36','#936644','#ae8859','#c4ab78','#99526a']:gold;
  stamp(p, x - 11, y - 7, palette, [
    '...........4...........',
    '...3......343......3...',
    '..343....03430....343..',
    '4..3....03.3.30....3..4',
    '33.2...03..3..30...2.33',
    '.3312.03..353..30.2133.',
    '.323323..35553..32332..',
    '..3233333355533333321..',
    '..3322223335333222231..',
    '..2111111222221111111..',
    '...43433333433333343...',
    '...22222222222222221...',
    '....00....030....00....',
    '..........323..........',
    '...........2...........',
  ]);
}

function carpet(p: Paint, x: number) {
  for (let y = 46; y < 293; y++) {
    const row = Math.floor(y / 3),south=y>=236;
    const tornLeft = Math.max(0, 10 - Math.abs(y - 111), 6 - Math.abs(y - 242));
    const tornRight = Math.max(0, 7 - Math.abs(y - 195), 12 - Math.abs(y - 264));
    const left = x - 31 + Math.round(tornLeft * (0.55 + hash(y, 7) * 0.6)) + Math.floor(hash(row, 0) * 2);
    const right = x + 31 - Math.round(tornRight * (0.55 + hash(y, 9) * 0.6)) - Math.floor(hash(row, 1) * 2);
    p(left - 1, y + 1, right - left + 3, 1, '#190f23');
    p(left, y, right - left + 1, 1, '#4d1e36');
    p(left + 3, y, right - left - 5, 1, south?'#5b293d':'#76263c');
    p(x - 17, y, 35, 1, south?'#54283a':hash(1, row) > 0.7 ? '#692440' : '#69223c');
    for (const sign of [-1, 1]) {
      const u = Math.abs((y % 12) - 6);
      for (const d of [29, 27, 20, 23 + Math.floor(u / 2), 23 - Math.floor(u / 2)]) {
        const sx = x + sign * d;
        if (sx <= left || sx >= right) continue;
        p(sx, y, 1, 1, south?(d===27?'#896b4b':'#76513c'):d===27?'#d59a4c':d===20?'#b77544':'#93513c');
      }
    }
  }
  for (let i = -30; i <= 30; i++) {
    const h = Math.floor(hash(i, 27) * 5) + Math.max(0, 9 - Math.abs(i + 12));
    if (h > 0) p(x + i, 293 - h, 1, h, '#242039');
    p(x + i, 291 - h, 1, 2, '#86674a');
  }
  for (const y of [86, 250]) {
    for (let i = -17; i <= 17; i++) {
      const dy = 17 - Math.abs(i);
      p(x + i, y - dy, 1, dy * 2 + 1, '#491e36');
      p(x + i, y - dy, 1, 1, y>=236?'#805845':'#a85e3b');
      p(x + i, y + dy, 1, 1, y>=236?'#805845':'#a85e3b');
    }
    crest(p, x, y,y>=236);
  }
}

function crystal(p: Paint, x: number, y: number, north=false) {
  pool(p, x, y + 5, 9, 3, '#100b25ab');
  pool(p, x, y - 3, 12, 14, north?'#8843ff15':'#8843ff28');
  pool(p, x, y - 3, 7, 9, north?'#b27cff20':'#b27cff30');
  stamp(p, x - 6, y - 13, [
    '#15122b', '#382356', '#6631a5', north?'#7248a6':'#9051e8', north?'#9d80ce':'#c083ff', north?'#bda0dd':'#eac6ff', north?'#d6bce6':'#fffaff', '#ac7145',
  ], [
    '......5......', '.....554.....', '.....654.....', '....56443....',
    '....55443....', '...5544432...', '...5444432...', '...5444332...',
    '...5444332...', '...5443332...', '...4433332...', '....43332....',
    '....33332....', '.....332.....', '..7..32...7..', '..177777771..',
    '...0111110...', '..177711111..', '.00000000000.',
  ]);
}

function seal(p: Paint, x: number, y: number) {
  pool(p, x, y, 41, 36, '#261b379a');
  pool(p, x, y, 33, 28, '#4930602b');
  for (const [rx, ry, color] of [
    [41, 36, '#8760cc'], [39, 34, '#614779'], [30, 26, '#9464cc'], [28, 24, '#57426c'],
  ] as const) {
    for (let i = 0; i < 360; i++) {
      // Existing decorative seal, broken into short subdued arcs rather
      // than continuous danger-like outlines. No dynamic warning changes.
      if((i+(rx%3)*7)%60 >= (rx>=39?30:34))continue;
      const a = i * Math.PI / 180;
      p(x + Math.round(Math.cos(a) * rx), y + Math.round(Math.sin(a) * ry), 1, 1, color);
    }
  }
  const runes = [
    ['..1..', '.101.', '1.0.1', '..0..', '..0..'],
    ['.1.1.', '.0.0.', '..1..', '.0.0.', '.0.0.'],
    ['..1..', '.1.0.', '0...0', '.0.0.', '..0..'],
    ['0.1.0', '.010.', '..0..', '..0..', '.00..'],
  ];
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4;
    const sx = x + Math.round(35 * Math.cos(angle));
    const sy = y + Math.round(30 * Math.sin(angle));
    pool(p, sx, sy, 4, 4, '#9270ad0d');
    stamp(p, sx - 2, sy - 2, ['#82629f', '#9d81b5'], runes[i % 4]);
  }
}

export function regalia(p: Paint, x: number, y: number) {
  carpet(p, x);
  seal(p, x, y);
  // 北端石座，鎏金尖顶与地毯纹章呼应。
  for (let i = 0; i < 3; i++) {
    const w = 32 - 4 * i;
    const sy = 55 - i * 5;
    p(x - w, sy, 2 * w + 1, 6, '#1b1429');
    p(x - w, sy, 2 * w + 1, 4, '#49405d');
    p(x - w + 4, sy, 2 * w - 7, 1, '#786879');
    p(x - 12, sy, 25, 5, '#712638');
    for (const s of [-1, 1]) p(x + s * 11, sy, 1, 5, '#cd8746');
  }
  for (let i = -14; i <= 14; i++) {
    const top = 9 + Math.floor(Math.abs(i) * 0.62);
    p(x + i, top, 1, 36 - top, '#31192b');
    p(x + i, top, 1, 2, '#bd8349');
    p(x + i, top + 4, 1, 32 - top, '#8c293f');
  }
  crest(p, x, 26);
  p(x - 13, 40, 27, 4, '#ad3c48');
  p(x - 13, 44, 27, 2, '#d79348');
  for (const s of [-1, 1]) {
    const sx = x + s * 15;
    p(sx - 2, 13, 5, 35, '#713b32');
    p(sx - 1, 13, 2, 35, '#dfa14b');
    for (const sy of [13, 37, 45]) {
      p(sx - 3, sy, 7, 3, '#b76837');
      p(sx - 3, sy, 7, 1, '#ffda73');
    }
    crystal(p, x + s * 29, 47,true);
    crystal(p, 390, y + s * 31);
  }
}
