// 标题界面：AI/程序化全景、标题字、菜单与操作说明，全部绘制在 480×270 逻辑画布上。
// 公开入口：drawTitleScreen / drawTitleBackdrop / TITLE_UI / TitleMenuView / TitleMenuItem。
// 输入：Canvas 2D context、Assets、时间、触屏标记与可选的 TitleMenuView 快照。
// 副作用：纯绘制（写入传入的 context）。状态归属：无状态。
// 依赖方向：ui-title -> ui-primitives / actors / assets / config（不反向依赖 ui.ts）。
import { drawActor } from '../../animation';
import type { Assets } from '../../assets';
import { drawSpriteFrame } from '../../assets';
import { COLOR, FONT_STACK, H, TITLE, VERSION, W } from '../../data';
import { drawText } from './paint';

export interface TitleMenuItem {
  label: string;
  sub?: string;
  disabled?: boolean;
}

export interface TitleMenuView {
  sel: number;
  items: readonly TitleMenuItem[];
}

/** 行数变化时保持菜单居中。场景命中和绘制共用逻辑像素。 */
export const TITLE_UI = Object.freeze({
  x: 118, y: 94, w: 244, h: 36, gap: 5,
  rowY(index: number, count: number) {
    return this.y + index * (this.h + this.gap) + (count < 3 ? 16 : 0);
  },
} as const);

export function drawTitleBackdrop(ctx: CanvasRenderingContext2D, a: Assets, time: number): void {
  ctx.save();
  // 只有全景按 cover 缩放，菜单仍复用安全区内的交互坐标。
  const k = ctx.getTransform?.().a;
  if (k && ctx.canvas.width >= ctx.canvas.height) {
    const cover = Math.max(ctx.canvas.width / W, ctx.canvas.height / H) / k;
    ctx.translate(W / 2, H / 2);
    ctx.scale(cover, cover);
    ctx.translate(-W / 2, -H / 2);
  }
  const aiTitle = a.env?.title ?? null;
  if (aiTitle) {
    // AI 标题全景（豆包 Seedream 5.0 Flash → 480×270，最近邻 1:1）：晨星镇夜景 + 右侧未加载故障区
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(aiTitle, 0, 0, aiTitle.naturalWidth || W, aiTitle.naturalHeight || H, 0, 0, W, H);
    // 可读性暗幕：顶部标题、中央菜单、底部操作条（不遮住左右两侧的城镇/森林/故障边缘）
    const topGrad = ctx.createLinearGradient(0, 0, 0, 108);
    topGrad.addColorStop(0, 'rgba(5,6,20,0.66)');
    topGrad.addColorStop(0.62, 'rgba(5,6,20,0.40)');
    topGrad.addColorStop(1, 'rgba(5,6,20,0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, W, 108);
    const menuBg = ctx.createLinearGradient(96, 0, 384, 0);
    menuBg.addColorStop(0, 'rgba(5,6,20,0)');
    menuBg.addColorStop(0.16, 'rgba(5,6,20,0.42)');
    menuBg.addColorStop(0.84, 'rgba(5,6,20,0.42)');
    menuBg.addColorStop(1, 'rgba(5,6,20,0)');
    ctx.fillStyle = menuBg;
    ctx.fillRect(96, 106, 288, 114);
    const botGrad = ctx.createLinearGradient(0, 190, 0, 270);
    botGrad.addColorStop(0, 'rgba(5,6,20,0)');
    botGrad.addColorStop(0.55, 'rgba(5,6,20,0.26)');
    botGrad.addColorStop(1, 'rgba(5,6,20,0.55)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, 190, W, 80);
  } else {
    // 程序化回退（AI 标题全景缺失时）：像素风天空色带
    const bands = [
      '#080a1c',
      '#0d1028',
      '#121535',
      '#191b42',
      '#231f4d',
      '#2f2557',
      '#3d2b5c',
      '#4d315e',
      '#5e3a5e',
      '#71455c',
    ];
    for (let i = 0; i < bands.length; i++) {
      ctx.fillStyle = bands[i]!;
      ctx.fillRect(0, i * 20, W, 20);
    }
    // 星星
    for (let i = 0; i < 90; i++) {
      const sx = Math.floor(((((Math.sin(i * 12.9898) * 43758.5453) % 1) + 1) % 1) * W);
      const sy = Math.floor(((((Math.sin(i * 78.233) * 12345.678) % 1) + 1) % 1) * 140);
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * (0.6 + (i % 5) * 0.2) + i));
      ctx.fillStyle = `rgba(220,235,255,${(tw * 0.85).toFixed(2)})`;
      ctx.fillRect(sx, sy, i % 7 === 0 ? 2 : 1, i % 7 === 0 ? 2 : 1);
    }
    // 月亮（放在标题右上方的空隙，避免压住标题字）
    const mx = 426,
      my = 46;
    ctx.fillStyle = 'rgba(200,220,255,0.08)';
    ctx.fillRect(mx - 26, my - 26, 52, 52);
    ctx.fillStyle = 'rgba(200,220,255,0.12)';
    ctx.fillRect(mx - 22, my - 22, 44, 44);
    ctx.fillStyle = '#f2ecd0';
    ctx.fillRect(mx - 14, my - 18, 28, 36);
    ctx.fillRect(mx - 18, my - 14, 36, 28);
    ctx.fillStyle = '#d4cba8';
    ctx.fillRect(mx - 8, my - 10, 6, 6);
    ctx.fillRect(mx + 3, my + 2, 8, 6);
    ctx.fillRect(mx - 11, my + 7, 5, 5);
    ctx.fillStyle = '#fffbe8';
    ctx.fillRect(mx - 12, my - 15, 6, 5);
    // 远山
    for (let x = 0; x < W; x += 4) {
      const h1 = 44 + Math.round(Math.sin(x * 0.021) * 18 + Math.sin(x * 0.047 + 1.3) * 10);
      ctx.fillStyle = '#181c3e';
      ctx.fillRect(x, 178 - h1, 4, h1 + 40);
      const h2 = 28 + Math.round(Math.sin(x * 0.033 + 2.1) * 12 + Math.sin(x * 0.07) * 6);
      ctx.fillStyle = '#111430';
      ctx.fillRect(x, 186 - h2, 4, h2 + 40);
    }
    // 远方的王都剪影 + 魔法塔
    drawTitleCastle(ctx, 86, 186, time);
    // 森林剪影
    for (let i = 0; i < 26; i++) {
      const tx = 250 + i * 10 + Math.round(Math.sin(i * 3.1) * 3);
      const th = 16 + ((i * 7) % 4) * 4;
      ctx.fillStyle = i % 2 === 0 ? '#0c1c22' : '#0e2226';
      ctx.fillRect(tx, 196 - th, 10, th + 4);
      ctx.fillRect(tx + 2, 196 - th - 4, 6, 4);
      ctx.fillStyle = '#182c2a';
      ctx.fillRect(tx + 2, 196 - th + 2, 3, 3);
    }
    // 近景山丘
    for (let x = 0; x < W; x += 4) {
      const hill = 210 - Math.round(Math.sin(x * 0.008) * 16 + Math.sin(x * 0.02 + 2) * 5);
      ctx.fillStyle = '#12251f';
      ctx.fillRect(x, hill, 4, H - hill);
    }
    for (let x = 0; x < W; x += 8) {
      const hill = 210 - Math.round(Math.sin(x * 0.008) * 16 + Math.sin(x * 0.02 + 2) * 5);
      ctx.fillStyle = '#1b3a2e';
      ctx.fillRect(x, hill, 4, 3);
      if ((x / 8) % 3 === 0) {
        ctx.fillStyle = '#2f5d44';
        ctx.fillRect(x + 2, hill + 6, 2, 4);
      }
    }
  }
  // 右侧「未加载」的像素边缘（元叙事：困在像素世界里）
  for (let y = 0; y < H; y += 16) {
    for (let c = 0; c < 2; c++) {
      const x = W - 32 + c * 16;
      const checker = (Math.floor(y / 16) + c) % 2 === 0;
      ctx.fillStyle = checker ? '#0c0b16' : '#141222';
      ctx.fillRect(x, y, 16, 16);
      ctx.fillStyle = 'rgba(60,54,96,0.8)';
      ctx.fillRect(x, y, 16, 1);
      ctx.fillRect(x, y, 1, 16);
    }
    if (y % 48 === 16) {
      ctx.fillStyle = '#ff5fd2';
      ctx.fillRect(W - 22, y + 5, 3, 3);
      ctx.fillStyle = '#7fe7ff';
      ctx.fillRect(W - 12, y + 9, 4, 2);
    }
  }
  drawActor(ctx, 1, 31, 232, { sheets: a.actors, dir: 'down', time, phase: 0, stride: 0, moving: false }, 2);
  // 史莱姆（弹跳，2 倍）——右下前景，避开右侧未加载边缘
  {
    const frame = Math.floor(time * 3) % 4;
    const bounce = frame === 1 ? -4 : frame === 3 ? -2 : 0;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = 'rgba(4,6,16,0.45)';
    ctx.fillRect(388, 243, 40, 5);
    drawSpriteFrame(ctx, a.sprites.slime, frame, 0, 390, 184 + bounce, 48, 64);
  }
  // 萤火
  for (let i = 0; i < 26; i++) {
    const fx = (Math.sin(i * 17.3 + time * (0.3 + (i % 4) * 0.1)) * 0.5 + 0.5) * (W - 48);
    const fy = 140 + (Math.cos(i * 9.7 + time * 0.45) * 0.5 + 0.5) * 100;
    const fa = 0.3 + 0.6 * Math.abs(Math.sin(time * 2 + i));
    ctx.fillStyle = `rgba(170,255,210,${fa.toFixed(2)})`;
    ctx.fillRect(Math.round(fx), Math.round(fy), 2, 2);
  }
  ctx.restore();
}

export function drawTitleScreen(
  ctx: CanvasRenderingContext2D, a: Assets, time: number, touch = false, menu?: TitleMenuView,
): void {
  drawTitleBackdrop(ctx, a, time);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const ty = 10;
  ctx.font = FONT_STACK.font(34, 900);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#120c08';
  ctx.strokeText(TITLE, W / 2, ty);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#6b4420';
  ctx.strokeText(TITLE, W / 2, ty);
  const grad = ctx.createLinearGradient(0, ty, 0, ty + 38);
  grad.addColorStop(0, '#fff6c8');
  grad.addColorStop(0.45, '#f7d264');
  grad.addColorStop(1, '#c78a2e');
  ctx.fillStyle = grad;
  ctx.fillText(TITLE, W / 2, ty);
  ctx.restore();
  const center = W / 2;
  drawText(ctx, "P I X E L ' S   E N D", center, 52, 10, COLOR.cyan, 'center', 700);
  drawText(ctx, '掉进一幅没画完的画，成了画里的墨', center, 70, 11, '#f0ecfa', 'center');
  for (const sign of [-1, 1]) {
    const star = center + sign * 94;
    ctx.fillStyle = '#efbf64';
    ctx.fillRect(star - 4, 27, 9, 1);
    ctx.fillRect(star, 23, 1, 9);
    ctx.fillStyle = '#fff3b0';
    ctx.fillRect(star - 1, 26, 3, 3);
    ctx.fillStyle = '#7fe7ff99';
    ctx.fillRect(center + sign * 74 - 12, 57, 24, 1);
  }

  const items: readonly TitleMenuItem[] = menu?.items.length ? menu.items : [{ label: '开始冒险' }];
  const { x, w, h } = TITLE_UI;
  items.forEach((item, i) => {
    const y = TITLE_UI.rowY(i, items.length);
    const active = (menu?.sel ?? 0) === i && !item.disabled;
    // 削角珐琅底、铜边和内侧反光。边框不占用两行文字的区域。
    ctx.fillStyle = '#08091a';
    ctx.fillRect(x + 2, y, w - 4, h);
    ctx.fillRect(x, y + 2, w, h - 4);
    ctx.fillStyle = active ? '#ffd983' : '#6d86aa';
    ctx.fillRect(x + 3, y + 1, w - 6, h - 2);
    ctx.fillRect(x + 1, y + 3, w - 2, h - 6);
    const enamel = ctx.createLinearGradient(0, y, 0, y + h);
    enamel.addColorStop(0, active ? '#504066' : '#243357');
    enamel.addColorStop(1, active ? '#261d37' : '#0c1127');
    ctx.fillStyle = enamel;
    ctx.fillRect(x + 2, y + 4, w - 4, h - 8);
    ctx.fillRect(x + 4, y + 2, w - 8, h - 4);
    ctx.fillStyle = active ? '#ffeba855' : '#8eeaff33';
    ctx.fillRect(x + 5, y + 3, w - 10, 1);
    if (active) {
      for (const side of [x + 13, x + w - 14]) {
        ctx.fillStyle = COLOR.gold;
        for (let j = -3; j <= 3; j++) ctx.fillRect(side - 3 + Math.abs(j), y + h / 2 + j, 7 - 2 * Math.abs(j), 1);
        ctx.fillStyle = '#fffae4';
        ctx.fillRect(side - 1, y + h / 2 - 1, 2, 2);
      }
    }
    drawText(ctx, item.label, center, y + (item.sub ? 4 : 11), 13,
      item.disabled ? '#9299b8' : active ? '#ffe6a0' : COLOR.text, 'center', 800);
    if (item.sub) drawText(ctx, item.sub, center, y + 20, 10,
      item.disabled ? '#9299b8' : '#d5e2fa', 'center', 500, false);
  });

  const hint = touch ? '轻点菜单选择  ·  冒险中点「暂停」查看操作' : '↑ ↓ / W S 选择   ·   Enter 确认   ·   鼠标点击';
  ctx.fillStyle = '#080e23dd';
  ctx.fillRect(104, 221, 272, 22);
  drawText(ctx, hint, center, 226, 11, '#e4efff', 'center');
  drawText(ctx, '豆包 Seedream 5.0 Flash 美术', 10, 253, 9, COLOR.textDim, 'left', 500);
  drawText(ctx, VERSION + ' · 第一页', W - 10, 253, 9, COLOR.textDim, 'right', 500);
}

function drawTitleCastle(ctx: CanvasRenderingContext2D, cx: number, baseY: number, time: number): void {
  const wall = '#0d1026';
  const wallL = '#181d3a';
  // 城墙
  ctx.fillStyle = wall;
  ctx.fillRect(cx - 46, baseY - 34, 92, 34);
  ctx.fillStyle = wallL;
  ctx.fillRect(cx - 46, baseY - 34, 92, 3);
  // 城垛
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = wall;
    ctx.fillRect(cx - 46 + i * 12, baseY - 40, 8, 6);
  }
  // 中央魔法塔
  ctx.fillStyle = wall;
  ctx.fillRect(cx - 12, baseY - 96, 24, 60);
  ctx.fillStyle = wallL;
  ctx.fillRect(cx - 12, baseY - 96, 4, 60);
  // 尖顶
  for (let i = 0; i < 7; i++) {
    const rw = 28 - i * 4;
    ctx.fillStyle = i % 2 === 0 ? '#141a3c' : '#1a2250';
    ctx.fillRect(cx - rw / 2, baseY - 100 - (i + 1) * 4, rw, 4);
  }
  // 塔顶水晶微光
  const glow = 0.55 + 0.45 * Math.sin(time * 2.4);
  ctx.fillStyle = `rgba(127,231,255,${glow.toFixed(2)})`;
  ctx.fillRect(cx - 2, baseY - 134, 4, 4);
  // 两侧小塔
  for (const sx of [cx - 46, cx + 34]) {
    ctx.fillStyle = wall;
    ctx.fillRect(sx, baseY - 58, 12, 24);
    ctx.fillStyle = '#141a3c';
    ctx.fillRect(sx + 1, baseY - 68, 10, 8);
    ctx.fillRect(sx + 3, baseY - 74, 6, 6);
  }
  // 亮着的窗
  const windows: [number, number][] = [
    [cx - 4, baseY - 86],
    [cx + 2, baseY - 74],
    [cx - 4, baseY - 56],
    [cx - 26, baseY - 26],
    [cx - 10, baseY - 26],
    [cx + 8, baseY - 26],
    [cx + 24, baseY - 26],
  ];
  for (const [wx, wy] of windows) {
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(wx, wy, 4, 5);
    ctx.fillStyle = '#fff6d8';
    ctx.fillRect(wx, wy, 2, 2);
  }
}
