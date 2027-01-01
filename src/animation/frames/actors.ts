// 只有主角保留无纹理绘制。居民统一由绑定部件或登记动作绘制。
import type { ActorSheets } from '../../assets';
import { sampleSkeleton } from '../skeletal/pose';
import { drawActorFrames, type FramePose } from './directions';

const cast = [
  // 发色、发梢高光、主衣、衣褶、镶边
  ['20203e', '525586', '107c92', '123653', '69f7e6'],
  ['20203e', '525586', '314bc4', '202462', 'ffc952'],
] as const;
const palettes = cast.map(([hair, shine, coat, shade, trim]) => ({
  hair: '#' + hair,
  shine: '#' + shine,
  coat: '#' + coat,
  shade: '#' + shade,
  trim: '#' + trim,
}));
const ink = '#110f28',
  gold = '#f9b643',
  white = '#fff5d9';
type Ctx = CanvasRenderingContext2D;
const head = (() => {
  const heads = new Map<string, HTMLCanvasElement>();
  // 手绘半逻辑像素的头部图层。只缓存实际出现过的方向与眨眼状态。
  return function head(id: number, side: boolean, back: boolean, blink: boolean) {
    const key = [id, side, back, blink].join('/');
    const existing = heads.get(key);
    if (existing) return existing;
    const c = document.createElement('canvas');
    c.width = 48;
    c.height = 46;
    const g = c.getContext('2d')!;
    const { hair, shine } = palettes[id]!;
    const skin = '#ffd29b',
      blush = '#eb8768';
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
    oval(ink, 0, 26, 15, 14);
    oval(hair, 0, 25, 14, 13);
    r(ink, -12, 31, 25, 6);
    r(ink, -9, 37, 19, 3);
    r(ink, -6, 40, 13, 2);
    r(hair, -12, 30, 25, 6);
    r(hair, -9, 35, 19, 4);
    r(hair, -6, 39, 13, 2);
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
        r('#188da8', a + 1, 32, 2, 3);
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
    }
    // 不对称刘海与逆光发梢
    for (let i = 0; i < 6; i++) {
      const x = i * 4 - 12,
        len = [12, 9, 6, 10, 7, 11][i] + (back ? 4 : 0);
      for (let j = 0; j < len; j++)
        r(hair, x + Math.floor((len - j) * 0.34), 19 + j, Math.min(6, len - j + 1), 1);
    }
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
    if (back) {
      for (let i = 0; i < 5; i++) {
        const a = i * 5 - 12;
        for (let j = 0; j < 6; j++) r(j === 0 ? shine : hair, (a + j / 2) | 0, 33 + j, 6 - j, 1);
      }
      r(shine, -12, 25, 2, 4);
      r(shine, 10, 26, 2, 3);
    }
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
    r('#938bc6', -6, 15, 4, 1);
    r(shine, 9, 20, 3, 3);
    r(hair, -13, 28, 4, 8);
    r(shine, -12, 28, 1, 4);
    heads.set(key, c);
    return c;
  };
})();

export interface Pose extends FramePose {
  sheets?: ActorSheets | null;
  sword?: string;
}

// 关节在 1/2 逻辑像素坐标中连续求值。脚接地、摆臂和衣摆使用同一周期的不同相位。
export function drawActor(ctx: Ctx, id: number, x: number, y: number, pose: Pose, scale = 1) {
  if (pose.sheets && drawActorFrames(ctx, pose.sheets, id, x, y, pose, scale)) return;
  if (id !== 0 && id !== 1) return;
  const { coat, shade, trim } = palettes[id]!;
  const rig = sampleSkeleton(pose);
  const { view, time: t, jump, cast, mirror } = rig.action;
  const side = view === 'side', back = view === 'back';
  const { x: lean, y: bodyY } = rig.chest;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale((mirror ? -1 : 1) * scale * 0.5, scale * 0.5);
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
  if (id === 1) {
    const tail = Math.sin(t * 5) * 2 - (pose.moving ? 5 : 0);
    for (let i = 0; i < 16; i++) {
      const left = lean - 9 + (side ? (tail * i) / 9 : -i * 0.27),
        width = side ? 12 : 18 + i * 0.55;
      rect(i === 15 ? trim : shade, left, bodyY - 1 + i, width, 2);
      rect(coat, left + 2, bodyY - 1 + i, 3, 1);
    }
  }
  for (const { hip, knee, toe } of rig.legs) {
    const { x: toeX, y: toeY } = toe;
    const { x: kneeX, y: kneeY } = knee;
    limb(ink, hip.x, hip.y, kneeX, kneeY, 8);
    limb(ink, kneeX, kneeY, toeX, toeY, 7);
    limb('#3d3754', hip.x, hip.y, kneeX, kneeY, 5);
    rect(ink, toeX - 3, toeY - 2, 8, 5);
    rect('#965741', toeX - 2, toeY - 2, 6, 3);
    rect(id === 0 ? '#a5f3ef' : gold, toeX - 2, toeY - 3, 5, 1);
  }
  const sleeve = ({ shoulder, hand, layer }: typeof rig.near) => {
    const { x: handX, y: handY } = hand;
    limb(ink, shoulder.x, shoulder.y, handX, handY, 8);
    limb(coat, shoulder.x, shoulder.y, handX, handY, 6);
    rect(trim, handX - 3, handY - 2, 6, 2);
    rect('#ffc187', handX - 2, handY, 5, 4);
    if (layer === 'far') return;
    if (pose.sword) {
      ctx.save();
      ctx.translate(rig.weapon.x, rig.weapon.y);
      ctx.rotate(rig.weapon.angle);
      rect(ink, -3, -29, 6, 32);
      rect(pose.sword, -2, -28, 4, 25);
      rect(white, -2, -28, 2, 24);
      rect(white, -1, -31, 2, 4);
      rect(gold, -6, -5, 12, 3);
      rect('#88472a', -1, -2, 3, 7);
      ctx.restore();
    }
  };
  sleeve(rig.far);
  ctx.save();
  ctx.translate(lean, bodyY);
  rect(ink, -10, -7, 20, 18);
  rect(shade, -9, -6, 18, 16);
  rect(coat, -7, -6, 13, 15);
  if (!back) {
    rect(shade, side ? 3 : -3, -4, 6, 14);
    rect(trim, side ? 4 : 0, -4, 1, 12);
    rect('#4a2834', -9, 4, 18, 3);
    rect(gold, side ? 4 : -2, 4, 5, 3);
  }
  // 腰带、短外套、肩甲与职业物件
  rect(shade, -8, 5, 3, 5);
  rect(shade, 5, 6, 3, 4);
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
  } else {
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
  }
  rect(trim, -10, -7, 20, 4);
  rect(white, -7, -7, 6, 1);
  if (!back && id !== 0) {
    rect(shade, -3, -5, 6, 4);
    rect(gold, -2, -5, 4, 4);
    rect('#51deff', -1, -5, 2, 3);
    rect(white, -1, -5, 1, 1);
  }
  if (id === 1) rect(trim, -10, -4, 4, 6);

  const blink = (t * 1.19) % 4.1 < 0.11;
  ctx.drawImage(head(id, side, back, blink), -24, rig.head.y - bodyY);
  ctx.restore();
  if (id === 1) {
    for (let i = 0; i < 15; i++) {
      const tail = i;
      const flutter = Math.sin(t * 6 - i * 0.5) * (pose.moving ? 2 : 1);
      rect(
        i === 14 ? white : trim,
        lean - 9 - tail,
        bodyY - 7 + flutter + i * (pose.moving ? 0.25 : 0.65),
        2,
        4,
      );
    }
  }
  sleeve(rig.near);
  if (cast > 0) {
    const a = cast * 2.8;
    for (let i = 0; i < 8; i++) {
      const angle = a + (i * Math.PI) / 4;
      rect(
        i % 2 ? '#8dffff' : white,
        rig.spell.x + Math.cos(angle) * cast * 10,
        rig.spell.y + Math.sin(angle) * cast * 10,
        3,
        3,
      );
    }
  }
  ctx.restore();
}
