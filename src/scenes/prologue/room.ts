// 第一幕缺图回退：旧程序化出租屋绘制（由 prologuePresentation 调用）
import { COLOR, H, W } from '../../data';
import { drawText } from '../../ui';

const FLOOR_Y = 218;

/** renderRoom 所需的只读场景快照，避免反向依赖 PrologueScene */
export interface LegacyRoomView {
  readonly time: number;
  readonly visitedPhone: boolean;
  readonly canvasBeat: number;
  readonly strokeT: number;
  readonly figureT: number;
  readonly x: number;
  readonly facing: 1 | -1;
  readonly walkT: number;
  readonly moving: boolean;
}

export function drawLegacyRoom(ctx: CanvasRenderingContext2D, state: LegacyRoomView): void {
  const t = state.time;
  // 墙面
  ctx.fillStyle = '#221d33';
  ctx.fillRect(0, 0, W, 176);
  for (let x = 0; x < W; x += 28) {
    ctx.fillStyle = x % 56 === 0 ? '#262039' : '#201b30';
    ctx.fillRect(x, 0, 14, 168);
  }
  ctx.fillStyle = '#161226';
  ctx.fillRect(0, 0, W, 10);
  ctx.fillStyle = '#3a2f4a';
  ctx.fillRect(0, 168, W, 6);
  ctx.fillStyle = '#2a2238';
  ctx.fillRect(0, 174, W, 2);
  // 地板
  ctx.fillStyle = '#2c2231';
  ctx.fillRect(0, 176, W, H - 176);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#33283a' : '#2a2030';
    ctx.fillRect(0, 184 + i * 18, W, 1);
    for (let x = (i % 2) * 40; x < W; x += 96) {
      ctx.fillStyle = '#241b29';
      ctx.fillRect(x, 176 + i * 18, 1, 18);
    }
  }
  // 地毯
  ctx.fillStyle = '#3d2c46';
  ctx.fillRect(178, 238, 190, 22);
  ctx.fillStyle = '#57395a';
  ctx.fillRect(184, 242, 178, 14);
  ctx.fillStyle = '#7a4f78';
  ctx.fillRect(184, 242, 178, 2);
  for (let x = 194; x < 356; x += 14) {
    ctx.fillStyle = '#4a3152';
    ctx.fillRect(x, 247, 6, 6);
  }

  // 窗户（城市夜景）
  ctx.fillStyle = '#3c2c3a';
  ctx.fillRect(120, 30, 128, 108);
  ctx.fillStyle = '#4e3a4c';
  ctx.fillRect(120, 30, 128, 4);
  const sky = ['#0a0f2c', '#0d1434', '#111a3e', '#162249', '#1c2b54', '#23345f'];
  for (let i = 0; i < sky.length; i++) {
    ctx.fillStyle = sky[i]!;
    ctx.fillRect(128, 37 + i * 15, 112, 15);
  }
  for (let i = 0; i < 24; i++) {
    const sx = 130 + Math.floor(((((Math.sin(i * 17.7) * 43758.5) % 1) + 1) % 1) * 106);
    const sy = 39 + Math.floor(((((Math.sin(i * 53.3) * 12345.6) % 1) + 1) % 1) * 44);
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * (0.5 + (i % 4) * 0.2) + i));
    ctx.fillStyle = `rgba(220,235,255,${(tw * 0.8).toFixed(2)})`;
    ctx.fillRect(sx, sy, i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1);
  }
  // 月亮
  ctx.fillStyle = '#f2ecd0';
  ctx.fillRect(212, 48, 12, 14);
  ctx.fillRect(208, 52, 20, 7);
  ctx.fillStyle = '#d4cba8';
  ctx.fillRect(216, 54, 4, 3);
  // 城市天际线 + 零星亮窗
  const buildings: [number, number, number][] = [
    [128, 92, 14],
    [142, 82, 12],
    [154, 98, 16],
    [170, 76, 14],
    [184, 94, 12],
    [196, 86, 16],
    [212, 100, 14],
    [226, 88, 12],
  ];
  for (let i = 0; i < buildings.length; i++) {
    const [bx, by, bw] = buildings[i]!;
    ctx.fillStyle = i % 2 === 0 ? '#0b1024' : '#0e1430';
    ctx.fillRect(bx, by, bw, 130 - by);
    for (let wy = by + 5; wy < 126; wy += 9) {
      for (let wx = bx + 3; wx < bx + bw - 3; wx += 6) {
        const h = Math.sin(wx * 7.3 + wy * 3.1 + i) * 0.5 + 0.5;
        if (h > 0.62) {
          ctx.fillStyle = h > 0.86 ? '#7fe7ff' : '#ffd98a';
          ctx.fillRect(wx, wy, 3, 3);
        }
      }
    }
  }
  // 窗框十字 + 窗台 + 窗帘
  ctx.fillStyle = '#3c2c3a';
  ctx.fillRect(181, 36, 4, 96);
  ctx.fillRect(127, 81, 114, 4);
  ctx.fillStyle = '#5a4358';
  ctx.fillRect(116, 136, 136, 5);
  for (const [cx0, dir] of [
    [112, 1],
    [256, -1],
  ] as [number, number][]) {
    ctx.fillStyle = '#472d4d';
    ctx.fillRect(dir > 0 ? cx0 : cx0 - 10, 30, 10, 106);
    ctx.fillStyle = '#5c3c63';
    ctx.fillRect(dir > 0 ? cx0 + 2 : cx0 - 8, 30, 3, 106);
    ctx.fillStyle = '#382440';
    ctx.fillRect(dir > 0 ? cx0 + 6 : cx0 - 4, 30, 2, 106);
  }

  // 床（左侧）
  ctx.fillStyle = '#2a1f2c';
  ctx.fillRect(16, 146, 8, 74);
  ctx.fillStyle = '#3d2f45';
  ctx.fillRect(22, 176, 84, 40);
  ctx.fillStyle = '#c9c0d8';
  ctx.fillRect(26, 160, 78, 30);
  ctx.fillStyle = '#e8e2f0';
  ctx.fillRect(30, 154, 28, 16);
  ctx.fillStyle = '#bdb3d0';
  ctx.fillRect(30, 166, 28, 3);
  ctx.fillStyle = '#4a3f78';
  ctx.fillRect(56, 166, 48, 30);
  ctx.fillStyle = '#5f52a0';
  ctx.fillRect(56, 166, 48, 4);
  ctx.fillStyle = '#3a3060';
  for (let x = 64; x < 104; x += 12) ctx.fillRect(x, 174, 2, 20);
  ctx.fillStyle = '#8a7fd0';
  ctx.fillRect(96, 196, 8, 18);

  // 床头柜 + 手机
  ctx.fillStyle = '#3a2a36';
  ctx.fillRect(88, 170, 34, 38);
  ctx.fillStyle = '#4e3948';
  ctx.fillRect(86, 166, 38, 5);
  ctx.fillStyle = '#2a1e28';
  ctx.fillRect(94, 182, 22, 2);
  ctx.fillStyle = '#2a1e28';
  ctx.fillRect(94, 194, 22, 2);
  // 手机（亮屏 / 已读）
  const unread = !state.visitedPhone;
  ctx.fillStyle = '#121322';
  ctx.fillRect(98, 142, 14, 24);
  ctx.fillStyle = '#2c2e4a';
  ctx.fillRect(99, 143, 12, 22);
  ctx.fillStyle = unread ? '#7fe7ff' : '#3a4a7a';
  ctx.fillRect(100, 145, 10, 18);
  if (unread) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 5);
    ctx.fillStyle = `rgba(255,122,217,${(0.55 + 0.45 * pulse).toFixed(2)})`;
    ctx.fillRect(102, 150, 6, 2);
    ctx.fillRect(102, 154, 4, 2);
    // 通知气泡
    ctx.fillStyle = '#0b0c1a';
    ctx.fillRect(110, 128, 13, 13);
    ctx.fillStyle = COLOR.gold;
    ctx.fillRect(111, 129, 11, 11);
    drawText(ctx, '!', 116.5, 129, 9, '#3a2a10', 'center', 800, false);
  }

  // 书桌
  ctx.fillStyle = '#3a2a22';
  ctx.fillRect(256, 172, 6, 44);
  ctx.fillRect(424, 172, 6, 44);
  ctx.fillStyle = '#5a3d2c';
  ctx.fillRect(250, 158, 186, 12);
  ctx.fillStyle = '#7a5638';
  ctx.fillRect(250, 158, 186, 3);
  ctx.fillStyle = '#46301f';
  ctx.fillRect(250, 170, 186, 4);
  // 键盘 / 鼠标
  ctx.fillStyle = '#2c2b48';
  ctx.fillRect(288, 164, 48, 6);
  ctx.fillStyle = '#4a4a70';
  for (let x = 292; x < 332; x += 6) ctx.fillRect(x, 166, 4, 1);
  ctx.fillStyle = '#3a3a5c';
  ctx.fillRect(344, 164, 7, 5);

  // 显示器 + 画布
  ctx.fillStyle = '#14121f';
  ctx.fillRect(268, 82, 108, 76);
  ctx.fillStyle = '#2b2a44';
  ctx.fillRect(271, 85, 102, 70);
  ctx.fillStyle = '#0b0d20';
  ctx.fillRect(275, 89, 94, 62);
  ctx.fillStyle = '#1c1b2f';
  ctx.fillRect(312, 158, 16, 6);
  ctx.fillRect(298, 163, 44, 4);
  // 屏幕里的像素画：晨星镇 + 星辉塔
  const sx = 276;
  const sy = 90;
  const sw = 92;
  const sh = 60;
  ctx.fillStyle = '#101532';
  ctx.fillRect(sx, sy, sw, sh);
  for (let i = 0; i < 18; i++) {
    const px = sx + Math.floor(((((Math.sin(i * 23.1) * 999) % 1) + 1) % 1) * sw);
    const py = sy + Math.floor(((((Math.sin(i * 41.7) * 999) % 1) + 1) % 1) * (sh * 0.55));
    ctx.fillStyle = i % 3 === 0 ? '#ffe89a' : '#cfe2ff';
    ctx.fillRect(px, py, 1, 1);
  }
  ctx.fillStyle = '#f2ecd0';
  ctx.fillRect(sx + 12, sy + 10, 6, 7);
  ctx.fillRect(sx + 10, sy + 12, 10, 3);
  // 远山 / 草地
  for (let x = 0; x < sw; x += 4) {
    const hh = 10 + Math.round(Math.sin((x + sx) * 0.08) * 4);
    ctx.fillStyle = '#17332d';
    ctx.fillRect(sx + x, sy + sh - 18 - hh, 4, hh + 18);
  }
  ctx.fillStyle = '#234a3c';
  ctx.fillRect(sx, sy + sh - 14, sw, 14);
  // 晨星镇屋顶
  const roofs: [number, number, number, number][] = [
    [sx + 6, sy + sh - 22, 16, 10],
    [sx + 26, sy + sh - 20, 14, 8],
    [sx + 44, sy + sh - 25, 18, 12],
    [sx + 66, sy + sh - 21, 16, 10],
  ];
  for (const [hx, hy, hw, hh] of roofs) {
    ctx.fillStyle = '#0b1020';
    ctx.fillRect(hx, hy, hw, hh);
    ctx.fillStyle = '#3b4f86';
    ctx.fillRect(hx - 1, hy - 3, hw + 2, 4);
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(hx + 4, hy + 4, 3, 3);
  }
  // 星辉塔
  const tx = sx + 64;
  const ty = sy + sh - 44;
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(tx + 3, ty, 9, 24);
  for (let i = 0; i < 4; i++) {
    const rw = 15 - i * 3;
    ctx.fillStyle = i % 2 === 0 ? '#3b3078' : '#4e41a0';
    ctx.fillRect(tx + 7 - rw / 2, ty - 4 - (i + 1) * 3, rw, 3);
  }
  ctx.fillStyle = '#7fe7ff';
  ctx.fillRect(tx + 6, ty - 18, 3, 4);
  // 画里的蓝斗篷小人
  const figureShift = state.canvasBeat >= 1 ? Math.min(8, Math.round(state.figureT * 5)) : 0;
  const figBob = state.canvasBeat >= 1 ? Math.round(Math.abs(Math.sin(state.figureT * 6)) * 2) : 0;
  const fx = sx + 24 + figureShift;
  const figY = sy + sh - 30 - figBob;
  ctx.fillStyle = 'rgba(4,6,16,0.5)';
  ctx.fillRect(fx + 1, figY + 15, 8, 2);
  ctx.fillStyle = '#2b4a8c';
  ctx.fillRect(fx + 1, figY + 5, 7, 9);
  ctx.fillStyle = '#4a86e8';
  ctx.fillRect(fx + 2, figY + 5, 3, 9);
  ctx.fillStyle = '#7fe7ff';
  ctx.fillRect(fx + 1, figY + 13, 7, 2);
  ctx.fillStyle = '#f0c75a';
  ctx.fillRect(fx + 2, figY + 12, 5, 1);
  ctx.fillStyle = '#e8c2a0';
  ctx.fillRect(fx + 2, figY + 1, 5, 5);
  ctx.fillStyle = '#2c3f7a';
  ctx.fillRect(fx + 1, figY, 7, 3);
  ctx.fillRect(fx + 4, figY + 2, 5, 2);
  if (state.canvasBeat >= 1) {
    // 自己多出来的一笔：从塔尖滑向画布右上角
    const p = Math.min(1, state.strokeT / 1.6);
    ctx.strokeStyle = 'rgba(255,226,120,0.95)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tx + 7, ty - 20);
    ctx.lineTo(tx + 7 + (sx + sw - 8 - tx - 7) * p, ty - 20 + (sy + 6 - (ty - 20)) * p);
    ctx.stroke();
    ctx.fillStyle = '#fff6d0';
    ctx.fillRect(
      Math.round(tx + 7 + (sx + sw - 8 - tx - 7) * p) - 1,
      Math.round(ty - 20 + (sy + 6 - (ty - 20)) * p) - 1,
      3,
      3,
    );
    // 屏幕边缘溢出的像素
    const leak = 0.4 + 0.6 * Math.abs(Math.sin(t * 3));
    ctx.fillStyle = `rgba(127,231,255,${leak.toFixed(2)})`;
    ctx.fillRect(274, 96 + Math.floor((t * 22) % 40), 2, 2);
    ctx.fillStyle = `rgba(255,122,217,${(leak * 0.8).toFixed(2)})`;
    ctx.fillRect(370, 104 + Math.floor((t * 17) % 36), 2, 2);
  }
  // 屏幕反光
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.fillRect(277, 91, 30, 3);
  ctx.fillRect(277, 91, 3, 22);

  // 书架与时钟
  ctx.fillStyle = '#3a2a36';
  ctx.fillRect(372, 54, 88, 5);
  ctx.fillRect(372, 88, 88, 5);
  const books: [number, string, number][] = [
    [376, '#c94a4a', 16],
    [382, '#3f68b8', 20],
    [390, '#d8b264', 14],
    [397, '#4a8f52', 18],
    [406, '#7a5aa8', 16],
  ];
  for (const [bx, c, bh] of books) {
    ctx.fillStyle = c;
    ctx.fillRect(bx, 54 - bh, 6, bh);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(bx + 1, 54 - bh + 2, 2, 3);
  }
  ctx.fillStyle = '#4a3a30';
  ctx.fillRect(430, 40, 10, 14);
  ctx.fillStyle = '#e8dcc8';
  ctx.fillRect(446, 60, 10, 14);
  // 时钟（02:07）
  ctx.fillStyle = '#1a1730';
  ctx.fillRect(284, 40, 28, 16);
  ctx.fillStyle = '#2f2a52';
  ctx.fillRect(285, 41, 26, 14);
  drawText(ctx, '02:07', 298, 44, 10, '#ffc0c0', 'center', 700, false);

  // 台灯
  ctx.fillStyle = '#3b3550';
  ctx.fillRect(396, 154, 18, 5);
  ctx.fillRect(403, 122, 4, 33);
  ctx.fillStyle = '#c9a25a';
  ctx.fillRect(392, 106, 26, 17);
  ctx.fillStyle = '#f0c75a';
  ctx.fillRect(393, 106, 24, 5);
  ctx.fillStyle = '#ffe89a';
  ctx.fillRect(398, 111, 14, 4);
  ctx.fillStyle = '#8a6a3a';
  ctx.fillRect(391, 120, 28, 3);

  // 主角（现代：卫衣 + 乱发 + 拖鞋）
  const px = Math.round(state.x);
  const step = state.moving ? Math.sin(state.walkT * 11) : 0;
  const bob = state.moving ? (Math.abs(step) > 0.6 ? -1 : 0) : 0;
  const fy = FLOOR_Y;
  ctx.fillStyle = 'rgba(4,6,16,0.4)';
  ctx.fillRect(px - 12, fy - 1, 24, 4);
  // 腿
  ctx.fillStyle = '#3a4668';
  ctx.fillRect(px - 7, fy - 14 + bob + Math.round(step * 2), 6, 13);
  ctx.fillRect(px + 1, fy - 14 + bob - Math.round(step * 2), 6, 13);
  ctx.fillStyle = '#2c3652';
  ctx.fillRect(px - 7, fy - 14 + bob + Math.round(step * 2), 6, 2);
  ctx.fillRect(px + 1, fy - 14 + bob - Math.round(step * 2), 6, 2);
  // 拖鞋
  ctx.fillStyle = '#8a7fa8';
  ctx.fillRect(px - 9, fy - 2 + Math.round(step * 2), 9, 3);
  ctx.fillRect(px + 0, fy - 2 - Math.round(step * 2), 9, 3);
  // 卫衣
  ctx.fillStyle = '#4c5578';
  ctx.fillRect(px - 10, fy - 35 + bob, 20, 22);
  ctx.fillStyle = '#5e6a94';
  ctx.fillRect(px - 10, fy - 35 + bob, 20, 4);
  ctx.fillStyle = '#3a4160';
  ctx.fillRect(px - 10, fy - 17 + bob, 20, 3);
  ctx.fillRect(px - 5, fy - 24 + bob, 10, 2);
  // 连帽 / 领口
  ctx.fillStyle = '#3f4868';
  ctx.fillRect(px - 8, fy - 38 + bob, 16, 5);
  // 头
  ctx.fillStyle = '#e8c2a0';
  ctx.fillRect(px - 7, fy - 48 + bob, 14, 12);
  ctx.fillStyle = '#d4a785';
  ctx.fillRect(px + 2, fy - 46 + bob, 4, 9);
  // 乱发
  ctx.fillStyle = '#262033';
  ctx.fillRect(px - 8, fy - 51 + bob, 16, 6);
  ctx.fillRect(px - 9, fy - 47 + bob, 4, 8);
  ctx.fillRect(px + 5, fy - 47 + bob, 4, 6);
  ctx.fillRect(px - 4, fy - 53 + bob, 6, 3);
  // 眼睛（按朝向）
  ctx.fillStyle = '#1b1730';
  if (state.facing > 0) {
    ctx.fillRect(px + 1, fy - 44 + bob, 2, 2);
    ctx.fillRect(px + 5, fy - 44 + bob, 2, 2);
  } else {
    ctx.fillRect(px - 6, fy - 44 + bob, 2, 2);
    ctx.fillRect(px - 2, fy - 44 + bob, 2, 2);
  }
  // 手臂（靠近画布窗口时伸向屏幕）
  ctx.fillStyle = '#4c5578';
  if (state.facing > 0) ctx.fillRect(px + 9, fy - 31 + bob, 5, 14);
  else ctx.fillRect(px - 14, fy - 31 + bob, 5, 14);
  ctx.fillStyle = '#e8c2a0';
  if (state.facing > 0) ctx.fillRect(px + 10, fy - 19 + bob, 5, 4);
  else ctx.fillRect(px - 15, fy - 19 + bob, 5, 4);

  // 暖灯叠加光
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(406, 124, 4, 406, 124, 190);
  const flick = 0.92 + 0.08 * Math.sin(t * 5.5);
  g.addColorStop(0, `rgba(255,190,110,${(0.22 * flick).toFixed(3)})`);
  g.addColorStop(0.45, `rgba(255,160,90,${(0.09 * flick).toFixed(3)})`);
  g.addColorStop(1, 'rgba(255,150,80,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  // 屏幕冷光
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g2 = ctx.createRadialGradient(322, 118, 4, 322, 118, 92);
  g2.addColorStop(0, 'rgba(110,190,255,0.12)');
  g2.addColorStop(1, 'rgba(110,190,255,0)');
  ctx.fillStyle = g2;
  ctx.fillRect(220, 30, 210, 180);
  ctx.restore();
  // 暗角
  ctx.fillStyle = 'rgba(4,5,14,0.25)';
  ctx.fillRect(0, 0, W, 6);
  ctx.fillRect(0, H - 6, W, 6);
  ctx.fillRect(0, 0, 6, H);
  ctx.fillRect(W - 6, 0, 6, H);
}
