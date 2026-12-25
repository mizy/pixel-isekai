// 角色共用脚底原点。角色设计顺序与 cast.webp 的 4×4 对话图集一致。
import type { ActorSheets } from './assets';
import type { Dir } from './types';

const cast = [
  // 发色、发梢高光、主衣、衣褶、镶边、头饰
  ['20203e', '525586', '107c92', '123653', '69f7e6', 'spikes'],
  ['20203e', '525586', '314bc4', '202462', 'ffc952', 'spikes'],
  ['942e34', 'e57551', '1558ab', '122e66', 'ffcd62', 'cap'],
  ['422339', '9e5044', 'ae3346', '5a2241', 'ffcd68', 'helm'],
  ['9b3926', 'ff8740', 'a04c31', '502737', 'ffa24e', 'goggles'],
  ['542a82', 'b071ee', '7035ae', '352058', 'ffca68', 'witch'],
  ['81243c', 'e05a68', 'a82d52', '571a42', 'fff0cc', 'lace'],
  ['93bcec', 'efffff', '4c92d8', '354280', '69ffff', 'hood'],
  ['65312b', 'ae5632', '23755a', '143647', 'f3ce72', 'cap'],
  ['da8133', 'ffe88b', 'be3246', '751b43', 'fff5c5', 'cap'],
  ['288879', '91f1ab', '308978', '154252', 'fff3ad', 'flower'],
  ['542a35', '996043', '376947', '153340', 'ecc55d', 'hood'],
  ['864133', 'f2a256', 'b97645', '643543', 'ffe5ac', 'spikes'],
  ['a49ca2', 'fff1d2', '9a3548', '592444', 'ffd690', 'cap'],
  ['b74824', 'ff9941', '147960', '154050', 'ffd35b', 'tails'],
  ['201832', '464263', '38468d', '1c2449', 'ffbf5a', 'curls'],
] as const;
const palettes = cast.map(([hair, shine, coat, shade, trim, hat]) => ({
  hair: '#' + hair,
  shine: '#' + shine,
  coat: '#' + coat,
  shade: '#' + shade,
  trim: '#' + trim,
  hat,
}));
const ink = '#110f28',
  gold = '#f9b643',
  white = '#fff5d9';
type Ctx = CanvasRenderingContext2D;
const heads = new Map<string, HTMLCanvasElement>();

// 手绘半逻辑像素的头部图层。只缓存实际出现过的方向与眨眼状态。
function head(id: number, side: boolean, back: boolean, blink: boolean) {
  const key = [id, side, back, blink].join('/');
  const existing = heads.get(key);
  if (existing) return existing;
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = 46;
  const g = c.getContext('2d')!;
  const { hair, shine, coat, shade, trim, hat } = palettes[id]!;
  const skin = id === 15 ? '#b9684e' : '#ffd29b',
    blush = id === 15 ? '#7b3934' : '#eb8768';
  function r(color: string, x: number, y: number, w: number, h: number) {
    g.fillStyle = color;
    g.fillRect(24 + x, y, w, h);
  }
  function oval(color: string, x: number, y: number, w: number, h: number) {
    for (let i = -h; i <= h; i++) {
      const a = Math.round(w * Math.sqrt(1 - (i / (h + 0.3)) ** 2));
      r(color, x - a, y + i, 2 * a + 1, 1);
    }
  }
  if (hat === 'tails' || hat === 'lace') {
    for (const d of [-1, 1]) {
      oval(ink, d * 14, 23, 6, 8);
      oval(hair, d * 14, 23, 5, 7);
      r(shine, d * 14 - 3, 18, 6, 3);
      r(trim, d * 13 - 3, 17, 6, 3);
    }
  }
  oval(ink, 0, 26, 15, 14);
  oval(hair, 0, 25, 14, 13);
  r(ink, -12, 31, 25, 6);
  r(ink, -9, 37, 19, 3);
  r(ink, -6, 40, 13, 2);
  r(hair, -12, 30, 25, 6);
  r(hair, -9, 35, 19, 4);
  r(hair, -6, 39, 13, 2);
  const hood = hat === 'hood';
  if (hood) {
    oval(shade, 0, 24, 16, 14);
    oval(coat, 0, 24, 15, 14);
    oval(trim, 0, 26, 14, 12);
    oval(hair, 0, 27, 13, 12);
  }
  if (!back) {
    const x = side ? 5 : 0;
    oval(ink, x, 31, 11, 10);
    oval(blush, x, 31, 10, 9);
    oval(skin, x + 1, 32, 9, 7);
    r(skin, x - 7, 29, 16, 7);
    const eye = (a: number) => {
      if (blink) {
        r(ink, a - 1, 33, 5, 1);
        return;
      }
      r(ink, a - 1, 29, 5, 2);
      r(ink, a, 30, 4, 6);
      r(id === 7 ? '#6fffff' : id === 5 ? '#b461ff' : '#188da8', a + 1, 32, 2, 3);
      r('#80f3ff', a + 1, 34, 2, 1);
      r(white, a, 30, 2, 2);
      r(blush, a - 2, 36, 3, 1);
    };
    if (side) eye(10);
    else {
      eye(-7);
      eye(4);
    }
    r('#973e43', side ? 12 : -1, 37, 3, 1);
    if (side) {
      r(hair, -11, 24, 14, 11);
      r(hair, 1, 28, 3, 6);
      r(blush, 0, 34, 4, 3);
      r(skin, 1, 34, 3, 2);
    }
    if (id === 4 || id === 8 || id === 13) {
      const b = side ? 10 : 0;
      if (id === 4) {
        oval(ink, b, 39, 9, 6);
        oval(hair, b, 39, 8, 5);
        r(shine, b - 4, 40, 3, 3);
      }
      r(hair, b - 7, 36, 15, 3);
      r(hair, b - 9, 37, 4, 3);
      r(hair, b + 6, 37, 4, 3);
      r(shine, b - 4, 36, 4, 1);
    }
  }
  // 不对称刘海与逆光发梢
  for (let i = 0; i < 6; i++) {
    const x = i * 4 - 12,
      len = [12, 9, 6, 10, 7, 11][i] + (back ? 4 : 0);
    for (let j = 0; j < len; j++) r(hair, x + Math.floor((len - j) * 0.34), 19 + j, Math.min(6, len - j + 1), 1);
  }
  if (!hood) {
    for (const [x, y, w] of [
      [-12, 19, 6],
      [-7, 16, 7],
      [1, 16, 5],
      [7, 18, 3],
    ]) {
      r(shine, x, y, w, 2);
      r(shine, x - 1, y + 2, 2, 1);
    }
    r('#86cdf7', -12, 18, 2, 3);
    r('#86cdf7', -14, 21, 2, 4);
  }
  if (back) {
    for (let i = 0; i < 5; i++) {
      const a = i * 5 - 12;
      for (let j = 0; j < 6; j++) r(j === 0 ? shine : hair, (a + j / 2) | 0, 33 + j, 6 - j, 1);
    }
    r(shine, -12, 25, 2, 4);
    r(shine, 10, 26, 2, 3);
  }
  if (hat === 'spikes') {
    for (const [x, y, d] of [
      [-14, 24, -1],
      [-12, 19, -1],
      [-3, 15, 1],
      [4, 16, 1],
      [11, 22, 1],
    ]) {
      for (let i = 0; i < 6; i++) r(i === 0 ? shine : hair, x + d * i, y - i, 6 - i, 3);
    }
    for (const [x, y, w] of [
      [-8, 14, 6],
      [1, 13, 8],
      [-12, 21, 5],
      [3, 20, 8],
      [-1, 25, 4],
    ]) {
      for (let i = 0; i < 4; i++) {
        r(ink, x - i, y + i, w - i, 2);
        r(shine, x - i + 1, y + i, w - i - 1, 1);
      }
    }
    r(id === 12 ? '#ffc772' : '#938bc6', -6, 15, 4, 1);
    r(shine, 9, 20, 3, 3);
    r(hair, -13, 28, 4, 8);
    r(shine, -12, 28, 1, 4);
  } else if (hat === 'cap' || hat === 'witch' || hat === 'helm') {
    const helm = hat === 'helm';
    oval(ink, 0, 20, 16, 11);
    oval(helm ? '#a8b9dc' : coat, 0, 20, 15, 10);
    r(helm ? '#687399' : shade, -14, 20, 29, 7);
    r(helm ? white : trim, -11, 14, 7, 2);
    if (hat === 'witch') {
      for (let i = 0; i < 15; i++) {
        const x = Math.floor(i * 0.7);
        r(ink, x - 14 + i, 16 - i, 30 - i * 2, 2);
        r(coat, x - 12 + i, 16 - i, 26 - i * 2, 2);
      }
      r(shade, -22, 23, 44, 5);
      r(trim, -21, 24, 42, 1);
      r(trim, 8, 15, 2, 8);
      r(white, 5, 18, 8, 2);
    } else if (helm) {
      r(ink, -14, 21, 30, 6);
      r('#687399', -14, 22, 29, 3);
      for (let i = -9; i < 14; i += 4) r(ink, i, 21, 2, 4);
      r(white, -11, 19, 24, 2);
      r(trim, 0, 11, 2, 9);
      r('#bf2849', -5, 6, 9, 6);
    } else {
      for (let i = 0; i < 8; i++) r(shade, 6 + i, 13 + i, 3, 8 - i);
      r(ink, -17, 23, 35, 4);
      r(trim, -15, 22, 31, 2);
      r(shade, -12, 26, 20, 2);
      if (id !== 13) for (let i = 0; i < 12; i++) r(i % 3 ? trim : white, -9 - i, 21 - i, 4, 2);
    }
  } else if (hat === 'goggles') {
    r(ink, -14, 19, 29, 5);
    for (const x of [-7, 7]) {
      oval(gold, x, 20, 6, 5);
      oval(ink, x, 20, 5, 4);
      r('#7de4ff', x - 3, 18, 4, 2);
    }
  } else if (hat === 'flower' || hat === 'lace' || hat === 'tails') {
    for (let x = -12; x <= (hat === 'lace' ? 12 : -12); x += 4) {
      const y = hat === 'lace' ? Math.floor(13 + (x * x) / 24) : 23;
      r(trim, x - 4, y - 1, 8, 3);
      r(white, x - 1, y - 4, 3, 8);
      r(gold, x - 1, y - 1, 3, 3);
    }
  } else if (hood) {
    r(trim, -1, 12, 3, 5);
    r(white, -2, 14, 5, 1);
  } else for (let i = 0; i < 6; i++) oval(hair, i * 4 - 10, 16 + (i % 2) * 2, 4, 4);
  if (!back && [2, 5, 6, 7, 9, 10, 14].includes(id)) {
    r(gold, -11, 35, 2, 4);
    r(white, -11, 36, 2, 1);
    if (!side) r(gold, 10, 35, 2, 4);
  }
  if (id === 13 && !back) {
    r(shine, -10, 27, 8, 2);
    r(shine, 3, 27, 8, 2);
  }
  heads.set(key, c);
  return c;
}

export interface Pose {
  sheets?: ActorSheets | null;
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
  sword?: string;
}

// 关节在 1/2 逻辑像素坐标中连续求值。脚接地、摆臂和衣摆使用同一周期的不同相位。
export function drawActor(ctx: Ctx, id: number, x: number, y: number, pose: Pose, scale = 1) {
  if (pose.sheets) return playFrames(ctx,pose.sheets,id,x,y,pose,scale);
  const { coat, shade, trim, hair, shine } = palettes[id]!;
  const side = pose.dir === 'left' || pose.dir === 'right',
    back = pose.dir === 'up';
  const t = pose.time + pose.phase,
    cycle = pose.stride * Math.PI * 2;
  const stride = pose.moving ? Math.sin(cycle) : 0;
  const breath = Math.sin(t * 3.6);
  const jump = pose.jump === undefined ? 0 : Math.sin(pose.jump * Math.PI);
  const swing = pose.attack ?? 0,
    cast = pose.cast ?? 0;
  const lean = (pose.dash ? 7 : 0) + swing * 4 - (pose.hurt ?? 0) * 3;
  const lift = jump * 36;
  const bodyY = -21 - lift + (pose.moving ? 2 * Math.abs(stride) - 2 : breath * 0.8) + Math.abs(swing) * 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale((pose.dir === 'left' ? -1 : 1) * scale * 0.5, scale * 0.5);
  ctx.imageSmoothingEnabled = false;
  const rect = (c: string, a: number, b: number, w: number, h: number) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(a), Math.round(b), w, h);
  };
  function limb(c: string, x1: number, y1: number, x2: number, y2: number, w: number) {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.lineCap = 'round';
  ctx.fillStyle = '#07082270';
  ctx.beginPath();
  ctx.ellipse(0, 0, 12 - 4 * jump, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  if (pose.flash) ctx.filter = 'brightness(1.7) saturate(0.6)';
  if (id === 1 || id === 5 || id === 7 || id === 11 || id === 3) {
    const tail = Math.sin(t * 5) * 2 - (pose.moving ? 5 : 0);
    for (let i = 0; i < 16; i++) {
      const left = lean - 9 + (side ? (tail * i) / 9 : -i * 0.27),
        width = side ? 12 : 18 + i * 0.55;
      rect(i === 15 ? trim : shade, left, bodyY - 1 + i, width, 2);
      rect(coat, left + 2, bodyY - 1 + i, 3, 1);
    }
  }
  for (const d of [-1, 1]) {
    const z = d * stride;
    const toeX = side ? z * 9 - 3 * jump : d * (5 + Math.abs(swing) * 3);
    const toeY =
      -3 -
      lift -
      (pose.moving ? Math.max(0, Math.cos(cycle) * d) * 6 : 0) -
      jump * (d === 1 ? 8 : 2) +
      (side ? 0 : z * 2);
    const kneeX = toeX * 0.56 + (side ? 3 : 0),
      kneeY = toeY - 5;
    limb(ink, d * 3, bodyY + 6, kneeX, kneeY, 8);
    limb(ink, kneeX, kneeY, toeX, toeY, 7);
    limb('#3d3754', d * 3, bodyY + 6, kneeX, kneeY, 5);
    rect(ink, toeX - 3, toeY - 2, 8, 5);
    rect('#965741', toeX - 2, toeY - 2, 6, 3);
    rect(id === 0 ? '#a5f3ef' : gold, toeX - 2, toeY - 3, 5, 1);
  }
  const sleeve = (d: number) => {
    const handX =
      lean + (side ? -stride * d * 8 : d * (12 + stride)) + ((cast || swing) && d === 1 ? (side ? 12 : 2) : 0);
    const handY = bodyY + 7 + (side ? 0 : stride * d * 3) - (d === 1 ? cast * 15 + Math.abs(swing) * 10 : 0);
    const shoulder = lean + d * (side ? 2 : 8);
    limb(ink, shoulder, bodyY - 3, handX, handY, 8);
    limb(coat, shoulder, bodyY - 3, handX, handY, 6);
    rect(trim, handX - 3, handY - 2, 6, 2);
    rect(id === 15 ? '#ad5941' : '#ffc187', handX - 2, handY, 5, 4);
    if (d !== 1) return;
    if (id === 5 || id === 7 || id === 3) {
      const staff = side ? 10 : 16;
      rect(ink, staff - 2, bodyY - 25, 4, 43);
      rect(gold, staff - 1, bodyY - 25, 2, 42);
      rect(trim, staff - 3, bodyY - 27, 6, 7);
      rect(white, staff - 1, bodyY - 29, 2, 7);
    }
    if (pose.sword) {
      const a =
        (pose.stage === 1 ? -1 : 1) * swing * (pose.stage === 2 ? 2.5 : 1.7) + (pose.jump ?? 0) * Math.PI * 2;
      ctx.save();
      ctx.translate(handX, handY);
      ctx.rotate((side ? Math.PI / 2 : back ? -0.28 : Math.PI - 0.36) + a);
      rect(ink, -3, -29, 6, 32);
      rect(pose.sword, -2, -28, 4, 25);
      rect(white, -2, -28, 2, 24);
      rect(white, -1, -31, 2, 4);
      rect(gold, -6, -5, 12, 3);
      rect('#88472a', -1, -2, 3, 7);
      ctx.restore();
    }
  };
  sleeve(-1);
  ctx.save();
  ctx.translate(lean, bodyY);
  const skirt = [2, 5, 6, 7, 9, 10, 14].includes(id);
  rect(ink, -10, -7, 20, 18);
  rect(shade, -9, -6, 18, 16);
  rect(coat, -7, -6, 13, 15);
  if (skirt) {
    rect(shade, -11, 6, 22, 7);
    rect(coat, -9, 5, 16, 7);
    rect(trim, -10, 11, 20, 2);
  }
  if (!back) {
    rect(id === 6 || id === 9 ? white : shade, side ? 3 : -3, -4, 6, 14);
    rect(trim, side ? 4 : 0, -4, 1, 12);
    rect('#4a2834', -9, 4, 18, 3);
    rect(gold, side ? 4 : -2, 4, 5, 3);
    if (id === 4 || id === 8) rect('#854537', -6, -3, 12, 13);
  }
  // 腰带、短外套、肩甲与职业物件
  rect(shade, -8, 5, 3, 5);
  rect(shade, 5, 6, 3, 4);
  if (skirt) {
    for (let i = -8; i <= 8; i += 5) rect(i === -8 ? trim : shade, i, 7, 2, 4);
    if (id === 6 || id === 9) rect(white, -5, 5, 9, 6);
  }
  if (id === 0) {
    rect('#15324a', -7, -4, 13, 9);
    rect('#48b5aa', -7, -4, 4, 8);
    rect('#0a4d64', 2, -3, 4, 11);
    rect('#81e6ce', 0, -5, 1, 14);
    rect('#e59546', -6, 0, 3, 2);
    rect('#6597b5', 3, 5, 3, 1);
    if (back) {
      rect(ink, -7, -5, 14, 14);
      rect('#30526c', -6, -4, 12, 12);
      rect('#19304d', -5, 1, 10, 6);
      rect('#f5904f', -4, 1, 8, 1);
      rect('#78cfcc', -5, -3, 10, 2);
    }
  } else if (id === 1 || id === 3 || id === 11 || id === 15) {
    if (back) {
      rect(shade, -9, -6, 18, 17);
      rect(coat, -6, -6, 12, 16);
      rect(trim, -8, 9, 16, 1);
      rect(trim, -1, -3, 2, 9);
      rect(trim, -4, 0, 8, 2);
    } else {
      limb(ink, -6, -4, 6, 5, 4);
      limb('#935135', -6, -4, 6, 5, 2);
      rect(gold, 1, 1, 3, 3);
      rect('#783239', -9, 4, 5, 5);
      rect(trim, -8, 5, 3, 1);
    }
    if (id === 3 || id === 15) {
      rect('#8692c2', -12, -6, 7, 6);
      rect(white, -12, -6, 6, 2);
      rect(gold, -12, -1, 7, 1);
    }
  } else if (id === 4 || id === 8 || id === 12 || id === 13) {
    rect('#4e2934', -7, 2, 14, 3);
    rect(gold, 1, 2, 3, 2);
    rect('#b06839', -6, 3, 5, 5);
    rect('#eb9950', -6, 3, 5, 1);
    if (id === 4) {
      rect('#aeafb9', -10, 3, 3, 9);
      rect('#dfd8bb', -13, 1, 9, 4);
    }
  }
  if ([5, 7, 10, 14].includes(id)) {
    for (let j = 0; j < 17; j++)
      rect(j % 4 === 0 ? shine : hair, -11 + Math.sin(j * 0.45 + t * 3) * 1.5, -12 + j, 5, 1);
    if (id === 10 || id === 14) rect(trim, -13, 3, 7, 3);
  }
  rect(trim, -10, -7, 20, 4);
  rect(white, -7, -7, 6, 1);
  if (!back && id !== 0) {
    rect(shade, -3, -5, 6, 4);
    rect(gold, -2, -5, 4, 4);
    rect('#51deff', -1, -5, 2, 3);
    rect(white, -1, -5, 1, 1);
  }
  if (id === 1 || id === 3) rect(trim, -10, -4, 4, 6);

  const blink = (t * 1.19) % 4.1 < 0.11;
  ctx.drawImage(head(id, side, back, blink), -24, Math.round(-46 + breath * 0.6));
  ctx.restore();
  if (id === 1 || id === 3 || id === 11) {
    for (let i = 0; i < 15; i++) {
      const tail = i;
      const flutter = Math.sin(t * 6 - i * 0.5) * (pose.moving ? 2 : 1);
      rect(i === 14 ? white : trim, lean - 9 - tail, bodyY - 7 + flutter + i * (pose.moving ? 0.25 : 0.65), 2, 4);
    }
  }
  sleeve(1);
  if (cast > 0) {
    const a = cast * 2.8;
    for (let i = 0; i < 8; i++) {
      const angle = a + (i * Math.PI) / 4;
      rect(
        i % 2 ? '#8dffff' : white,
        14 + Math.cos(angle) * cast * 10,
        bodyY - 7 + Math.sin(angle) * cast * 10,
        3,
        3,
      );
    }
  }
  ctx.restore();
}

// 96px 单元，脚底在第 94 行。步态按行程，攻击按命中时刻采样。
function playFrames(c: Ctx, sheets: ActorSheets, id: number, x: number, y: number, p: Pose, scale: number) {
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
  let sheet: CanvasImageSource = sheets.cast,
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
  const rise = jump * 19 + (p.moving ? Math.abs(walk) * 1.4 : beat * 0.34) + cast * 1.8;
  c.translate((side ? swing * 3 : 0) - (p.hurt ?? 0) * 1.8, -rise);
  c.rotate(
    (side ? swing * 0.09 : swing * (p.stage === 1 ? -0.19 : 0.19)) +
      (p.moving ? walk * 0.034 : 0) +
      (p.hurt ?? 0) * 0.1,
  );
  if (p.flash) c.filter = 'brightness(1.85)';
  c.imageSmoothingEnabled = true;
  const w = (hero ? 45 : 42) * (scale > 1 ? 0.85 : 1);
  const sx = (frame % cols) * 96,
    sy = Math.floor(frame / cols) * 96;
  if (p.dash) {
    c.globalAlpha = 0.28;
    c.drawImage(sheet, sx, sy, 96, 96, -w / 2 - 8, (-w * 94) / 96, w, w);
    c.globalAlpha = 1;
  }
  c.drawImage(sheet, sx, sy, 96, 96, -w / 2, (-w * 94) / 96, w, w);
  c.restore();
}
