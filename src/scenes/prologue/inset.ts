/** 终章裂隙闪回：现代房间的一角（暖灯 / 显示器里的画 / 数位板与手）——供终章对话期间叠画 */
export function drawModernInset(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  time: number,
): void {
  ctx.save();
  // 外框 + 暗角
  ctx.fillStyle = 'rgba(6,7,18,0.92)';
  ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
  ctx.fillStyle = '#221d33';
  ctx.fillRect(x, y, w, h);
  // 墙面
  for (let ix = 0; ix < w; ix += 22) {
    ctx.fillStyle = ix % 44 === 0 ? '#262039' : '#201b30';
    ctx.fillRect(x + ix, y, 11, Math.floor(h * 0.62));
  }
  // 桌面
  ctx.fillStyle = '#5a3d2c';
  ctx.fillRect(x, y + h - Math.floor(h * 0.36), w, 5);
  // 窗（左上）
  ctx.fillStyle = '#3c2c3a';
  ctx.fillRect(x + 10, y + 10, Math.floor(w * 0.3), Math.floor(h * 0.4));
  ctx.fillStyle = '#101a40';
  ctx.fillRect(x + 14, y + 14, Math.floor(w * 0.3) - 8, Math.floor(h * 0.4) - 8);
  ctx.fillStyle = '#0b1024';
  for (let i = 0; i < 6; i++) {
    const bh = 8 + ((i * 7) % 14);
    ctx.fillRect(x + 16 + i * 9, y + h * 0.4 + 6 - bh, 7, bh);
    ctx.fillStyle = (i + Math.floor(time * 2)) % 3 === 0 ? '#ffd98a' : '#22305a';
    ctx.fillRect(x + 18 + i * 9, y + h * 0.4 + 8 - bh, 2, 2);
    ctx.fillStyle = '#0b1024';
  }
  // 显示器里的画
  const mx = x + Math.floor(w * 0.44);
  const my = y + Math.floor(h * 0.2);
  const mw = Math.floor(w * 0.34);
  const mh = Math.floor(h * 0.52);
  ctx.fillStyle = '#14121f';
  ctx.fillRect(mx - 4, my - 4, mw + 8, mh + 8);
  ctx.fillStyle = '#101532';
  ctx.fillRect(mx, my, mw, mh);
  ctx.fillStyle = '#234a3c';
  ctx.fillRect(mx, my + mh - 10, mw, 10);
  ctx.fillStyle = '#3b4f86';
  ctx.fillRect(mx + 5, my + mh - 18, 12, 8);
  ctx.fillStyle = '#4e41a0';
  ctx.fillRect(mx + mw - 18, my + 8, 8, mh - 20);
  ctx.fillStyle = '#7fe7ff';
  ctx.fillRect(mx + mw - 16, my + 5, 4, 4);
  ctx.fillStyle = '#ffd98a';
  ctx.fillRect(mx + 8, my + mh - 15, 3, 3);
  // 数位板 + 手
  const tx = x + Math.floor(w * 0.16);
  const ty = y + h - Math.floor(h * 0.3);
  ctx.fillStyle = '#16182c';
  ctx.fillRect(tx, ty, 46, 20);
  ctx.fillStyle = '#2a3050';
  ctx.fillRect(tx + 3, ty + 3, 40, 14);
  ctx.fillStyle = '#7fe7ff';
  ctx.fillRect(tx + 8, ty + 7, 8, 2);
  ctx.fillStyle = '#4c5578';
  ctx.fillRect(tx + 28, ty - 4, 26, 10);
  ctx.fillStyle = '#e8c2a0';
  ctx.fillRect(tx + 48, ty - 2, 16, 8);
  ctx.fillRect(tx + 58, ty + 3, 8, 4);
  // 暖灯
  ctx.fillStyle = '#f0c75a';
  ctx.fillRect(x + w - 26, y + Math.floor(h * 0.42), 16, 10);
  ctx.fillStyle = '#3b3550';
  ctx.fillRect(x + w - 20, y + Math.floor(h * 0.42) + 10, 4, Math.floor(h * 0.24));
  const g = ctx.createRadialGradient(
    x + w - 18,
    y + Math.floor(h * 0.48),
    2,
    x + w - 18,
    y + Math.floor(h * 0.48),
    w * 0.7,
  );
  g.addColorStop(0, 'rgba(255,190,110,0.22)');
  g.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  // 故障扫线
  for (let i = 0; i < 4; i++) {
    const gy = y + Math.floor(((Math.sin(time * 9 + i * 3.7) * 0.5 + 0.5) * h) | 0);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(127,231,255,0.35)' : 'rgba(255,95,210,0.35)';
    ctx.fillRect(x + ((i * 37) % Math.max(1, w - 40)), gy, 30 + i * 8, 2);
  }
  ctx.restore();
}
