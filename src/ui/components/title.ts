// 标题界面：AI/程序化全景、标题字、菜单与操作说明，全部绘制在 480×270 逻辑画布上。
// 公开入口：drawTitleScreen / TITLE_UI / TitleMenuView / TitleMenuItem。
// 输入：Canvas 2D context、Assets、时间、触屏标记与可选的 TitleMenuView 快照。
// 副作用：纯绘制（写入传入的 context）。状态归属：无状态。
// 依赖方向：ui-title -> ui-primitives / actors / assets / config（不反向依赖 ui.ts）。
import { drawActor } from '../../animation';
import type { Assets } from '../../assets';
import { drawSpriteFrame } from '../../assets';
import { COLOR, FONT_STACK, H, TITLE, VERSION, W } from '../../data';
import { drawPanel, drawText } from './paint';

export interface TitleMenuItem {
  label: string;
  sub?: string;
  disabled?: boolean;
}

export interface TitleMenuView {
  sel: number;
  items: readonly TitleMenuItem[];
}

/** 标题菜单与存档面板的点击热区（game.ts 的点击判定共用同一组常量） */
export const TITLE_UI = { x: 136, y: 112, w: 208, h: 28, gap: 3 } as const;

// ---------- 标题界面 ----------
export function drawTitleScreen(
  ctx: CanvasRenderingContext2D,
  a: Assets,
  time: number,
  touch = false,
  menu?: TitleMenuView,
): void {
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
  // 标题
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const ty = 26;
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
  // 标题两侧的像素星
  const blink = Math.floor(time * 2) % 2 === 0;
  ctx.fillStyle = blink ? '#fff3b0' : '#f0c75a';
  ctx.fillRect(W / 2 - 180, ty + 16, 4, 4);
  ctx.fillRect(W / 2 + 176, ty + 16, 4, 4);
  drawText(ctx, "— P I X E L ' S   E N D —", W / 2, 66, 10, COLOR.cyan, 'center', 700);
  drawText(ctx, '掉进一幅没画完的画，成了画里的墨', W / 2, 80, 12, '#f0ecfa', 'center', 600);
  drawText(
    ctx,
    '右缘 = 未加载区域 · 取景框 480×270 / 每页 96×96 格 · 4×4 页',
    W / 2,
    96,
    10,
    '#cfd5ee',
    'center',
    500,
  );

  // 菜单（继续游戏 / 新游戏 / 存档管理，或单按钮开始）
  const items = menu?.items?.length ? menu.items : [{ label: '开始冒险' }];
  const sel = menu?.sel ?? 0;
  for (let i = 0; i < items.length && i < 4; i++) {
    const it = items[i]!;
    const iy = TITLE_UI.y + i * (TITLE_UI.h + TITLE_UI.gap);
    const active = sel === i && !it.disabled;
    drawPanel(ctx, a.panel, TITLE_UI.x, iy, TITLE_UI.w, TITLE_UI.h, it.disabled ? 0.66 : 1);
    if (active) {
      ctx.strokeStyle = Math.floor(time * 2) % 2 === 0 ? COLOR.gold : '#8a6a3a';
      ctx.lineWidth = 1;
      ctx.strokeRect(TITLE_UI.x + 3.5, iy + 3.5, TITLE_UI.w - 7, TITLE_UI.h - 7);
      drawText(ctx, '▶', TITLE_UI.x + 10, iy + 9, 10, COLOR.gold, 'left', 700);
    }
    if (it.sub) {
      drawText(
        ctx,
        it.label,
        W / 2,
        iy + 2,
        12,
        it.disabled ? '#9299b8' : active ? '#fff6d8' : '#dedac9',
        'center',
        active ? 800 : 600,
      );
      drawText(
        ctx,
        it.sub,
        W / 2,
        iy + 16,
        10,
        it.disabled ? 'rgba(165,175,205,0.85)' : 'rgba(214,222,246,0.95)',
        'center',
        500,
        false,
      );
    } else {
      drawText(
        ctx,
        it.label,
        W / 2,
        iy + 7,
        13,
        it.disabled ? '#9299b8' : active ? '#fff6d8' : '#dedac9',
        'center',
        active ? 800 : 600,
      );
    }
  }

  // 操作说明条（触屏模式右移让出右下虚拟按键区，避免遮挡）
  if (touch) {
    drawPanel(ctx, a.panel, 22, 206, 348, 42, 0.96);
    drawText(ctx, '左下摇杆移动 · 右下按键战斗 / 交互 / 改写', 196, 212, 10, COLOR.text, 'center', 600);
    drawText(ctx, '摇杆上下选择 · 挥剑确认 · 点击菜单', 196, 228, 10, COLOR.textDim, 'center', 600);
    drawText(ctx, '豆包 Seedream 5.0 Flash 美术', 8, 254, 10, '#c6cde6', 'left', 500);
    drawText(ctx, VERSION + ' · 第一页', 370, 254, 10, '#c6cde6', 'right', 500);
  } else {
    drawPanel(ctx, a.panel, 34, 206, 412, 42, 0.95);
    drawText(
      ctx,
      'WASD 移动 · Shift 疾行 · J 斩 / K 火球 / L 改写 · H 药水 · E 交互',
      240,
      212,
      10,
      COLOR.text,
      'center',
      600,
    );
    drawText(
      ctx,
      '↑↓ / W S 选择 · Enter 确认 · 点击可选 · B 行囊 · Esc 暂停',
      240,
      228,
      10,
      COLOR.textDim,
      'center',
      600,
    );
    drawText(ctx, '豆包 Seedream 5.0 Flash 美术 · Canvas 2D / WebAudio', 8, 254, 10, '#c6cde6', 'left', 500);
    drawText(ctx, VERSION + ' · 第一页', W - 8, 254, 10, '#c6cde6', 'right', 500);
  }
  // 萤火
  for (let i = 0; i < 26; i++) {
    const fx = (Math.sin(i * 17.3 + time * (0.3 + (i % 4) * 0.1)) * 0.5 + 0.5) * (W - 48);
    const fy = 140 + (Math.cos(i * 9.7 + time * 0.45) * 0.5 + 0.5) * 100;
    const fa = 0.3 + 0.6 * Math.abs(Math.sin(time * 2 + i));
    ctx.fillStyle = `rgba(170,255,210,${fa.toFixed(2)})`;
    ctx.fillRect(Math.round(fx), Math.round(fy), 2, 2);
  }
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
