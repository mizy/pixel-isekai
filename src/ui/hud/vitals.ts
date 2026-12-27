import { drawHdPortrait, portraitHdImage, type Assets } from '../../assets';
import { drawText } from '../components/paint';

type Vitals = Readonly<{
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  exp: number;
  expNext: number;
  level: number;
  potions: number;
}>;

// Dark enamel with clipped corners. Avoid path antialiasing at 1× and 3×.
export function plaque(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  c.fillStyle = '#080c1ed9';
  c.fillRect(x + 2, y, w - 4, h);
  c.fillRect(x, y + 2, 2, h - 4);
  c.fillRect(x + w - 2, y + 2, 2, h - 4);
  c.fillStyle = '#8a704f';
  c.fillRect(x + 3, y, w - 6, 1);
  c.fillRect(x + 3, y + h - 1, w - 6, 1);
  c.fillStyle = '#ffd991';
  for (const dx of [x + 1, x + w - 3]) {
    c.fillRect(dx, y + 1, 2, 2);
    c.fillRect(dx, y + h - 3, 2, 2);
  }
}

export function drawVitals(c: CanvasRenderingContext2D, a: Assets, d: Vitals, portrait: number) {
  plaque(c, 6, 6, 146, 58);
  const face = portraitHdImage(a, portrait);
  c.fillStyle = '#5e5666';
  c.fillRect(10, 10, 36, 36);
  c.fillStyle = '#232640';
  c.fillRect(11, 11, 34, 34);
  if (face) drawHdPortrait(c, face, 11, 11, 34);
  c.fillStyle = '#101126ec';
  c.fillRect(11, 36, 34, 10);
  drawText(c, 'Lv. ' + d.level, 28, 37, 8, '#ffe4a3', 'center', 800, false);
  function meter(y: number, name: string, value: number, max: number, light: string, dark: string) {
    const fill = Math.round(96 * Math.max(0, Math.min(1, value / Math.max(1, max))));
    c.fillStyle = '#302c47';
    c.fillRect(49, y, 98, 11);
    c.fillStyle = dark;
    c.fillRect(50, y + 1, fill, 9);
    c.fillStyle = light;
    c.fillRect(50, y + 1, fill, 3);
    c.fillStyle = '#ffffff99';
    c.fillRect(50, y + 1, fill, 1);
    drawText(c, name, 53, y + 1, 8, '#fff5e4', 'left', 800);
    drawText(c, value + '/' + max, 143, y + 1, 8, '#ffffff', 'right', 700);
  }
  meter(10, 'HP', d.hp, d.maxHp, '#ff9886', '#b33453');
  meter(23, 'MP', d.mp, d.maxMp, '#86f6ee', '#2772b9');
  meter(36, 'EXP', d.exp, d.expNext, '#ffe49e', '#ad703a');
  // 键鼠常驻耗材余量；触屏已有药水按钮实时库存，不重复绘制。
  drawText(c, `H 药水 ×${d.potions}`, 53, 50, 9, d.potions > 0 ? '#ffe4a3' : '#a0a4ba', 'left', 700);
}
