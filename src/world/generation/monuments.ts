import type { EnvSprite } from '../../assets';
import type { Building, Stall } from '../../data';
import { TILE } from '../../data';
import { drawEnvSprite } from './artwork';
import { hash2 } from './tiles';

export function drawTower(ctx: CanvasRenderingContext2D, b: Building): void {
  const x = b.tx * TILE;
  const y = b.tz * TILE;
  const w = b.tw * TILE;
  const h = b.th * TILE;
  // 阴影
  ctx.fillStyle = 'rgba(4,6,16,0.42)';
  ctx.fillRect(x + 6, y + 8, w, h);
  // 底座
  ctx.fillStyle = b.wallDark;
  ctx.fillRect(x, y + 16, w, h - 16);
  ctx.fillStyle = b.wall;
  ctx.fillRect(x + 3, y + 19, w - 6, h - 22);
  // 砖纹
  ctx.fillStyle = b.wallDark;
  for (let ry = y + 27; ry < y + h - 8; ry += 10) {
    ctx.fillRect(x + 3, ry, w - 6, 1);
    for (let rx = x + 8 + ((ry / 10) % 2) * 10; rx < x + w - 6; rx += 20) ctx.fillRect(rx, ry - 9, 1, 9);
  }
  // 正面符文环与门
  const doorX = Math.round(x + w / 2 - 7);
  ctx.fillStyle = '#1a1630';
  ctx.fillRect(doorX - 2, y + h - 22, 18, 22);
  ctx.fillStyle = '#4b3a8f';
  ctx.fillRect(doorX, y + h - 20, 14, 20);
  ctx.fillStyle = '#7fe7ff';
  ctx.fillRect(doorX + 5, y + h - 16, 4, 4);
  ctx.fillRect(doorX + 6, y + h - 10, 2, 5);
  ctx.fillStyle = '#f0c75a';
  ctx.fillRect(doorX + 11, y + h - 10, 2, 2);
  // 塔身（向上伸出 footprint）
  const bodyW = w - 20;
  const bx = x + 10;
  const topY = y - 44;
  const bodyBottom = y + 90;
  ctx.fillStyle = b.wallDark;
  ctx.fillRect(bx - 3, topY, bodyW + 6, bodyBottom - topY);
  ctx.fillStyle = b.wall;
  ctx.fillRect(bx, topY + 3, bodyW, bodyBottom - topY - 3);
  ctx.fillStyle = '#9299ba';
  ctx.fillRect(bx, topY + 3, 5, bodyBottom - topY - 3);
  ctx.fillStyle = b.wallDark;
  for (let ry = topY + 16; ry < bodyBottom - 6; ry += 12) {
    ctx.fillRect(bx, ry, bodyW, 1);
    for (let rx = bx + 8 + ((ry / 12) % 2) * 9; rx < bx + bodyW - 4; rx += 18)
      ctx.fillRect(rx, ry - 11, 1, 11);
  }
  // 塔身细窗（发光）
  for (const [wy, lit] of [
    [topY + 14, true],
    [topY + 42, false],
    [topY + 70, true],
  ] as [number, boolean][]) {
    const wx = bx + bodyW / 2 - 4;
    ctx.fillStyle = '#1a1630';
    ctx.fillRect(wx - 1, wy - 1, 10, 16);
    ctx.fillStyle = lit ? '#ffd98a' : '#2a2f52';
    ctx.fillRect(wx, wy, 8, 14);
    ctx.fillStyle = '#1a1630';
    ctx.fillRect(wx + 3, wy, 2, 14);
  }
  // 城垛
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = b.wallDark;
    ctx.fillRect(x + 2 + i * 15, topY + 26, 10, 10);
  }
  // 锥形尖顶
  const roofBaseY = topY + 2;
  for (let i = 0; i < 10; i++) {
    const t = i / 10;
    const rw = Math.round((bodyW + 10) * (1 - t));
    const rx = x + w / 2 - rw / 2;
    ctx.fillStyle = i % 2 === 0 ? b.roof : b.roofDark;
    ctx.fillRect(Math.round(rx), roofBaseY - (i + 1) * 5, rw, 5);
  }
  ctx.fillStyle = b.roofLight;
  ctx.fillRect(x + w / 2 - 2, roofBaseY - 56, 4, 8);
  // 檐口
  ctx.fillStyle = b.roofLight;
  ctx.fillRect(x + 4, roofBaseY, w - 8, 3);
  ctx.fillStyle = b.roofDark;
  ctx.fillRect(x + 4, roofBaseY + 3, w - 8, 2);
  // 塔顶水晶
  const cx = x + w / 2;
  const cy = roofBaseY - 62;
  ctx.fillStyle = '#2c2160';
  ctx.fillRect(cx - 4, cy - 4, 8, 8);
  ctx.fillStyle = '#7fe7ff';
  ctx.fillRect(cx - 2, cy - 2, 4, 6);
  ctx.fillStyle = '#e8fdff';
  ctx.fillRect(cx - 1, cy - 1, 2, 3);
  // 顶部魔法光环
  ctx.strokeStyle = 'rgba(127,231,255,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(cx - 7.5, cy - 7.5, 15, 15);
}

export function drawDungeon(ctx: CanvasRenderingContext2D, b: Building): void {
  const x = b.tx * TILE;
  const y = b.tz * TILE;
  const w = b.tw * TILE;
  const h = b.th * TILE;
  // 阴影
  ctx.fillStyle = 'rgba(4,6,16,0.4)';
  ctx.fillRect(x + 6, y + 8, w, h);
  // 岩丘轮廓（分层大块像素）
  const layers: [number, number, number, number, string][] = [
    [x + 4, y + 22, w - 8, h - 22, '#2d3145'],
    [x + 10, y + 10, w - 20, h - 14, '#3a3f57'],
    [x + 20, y + 2, w - 40, h - 12, '#464c68'],
    [x + 12, y + 30, w - 24, h - 34, '#343950'],
  ];
  for (const [rx, ry, rw, rh, c] of layers) {
    ctx.fillStyle = c;
    ctx.fillRect(rx, ry, rw, rh);
  }
  // 裂石岩丘：折面与横向断层只在原实体尺度内，入口、灯及其碰撞不变。
  const ledges: [number, number, number, number, string][] = [
    [x+20,y+2,w-40,6,'#555b73'], [x+26,y+9,32,8,'#4b526b'],
    [x+58,y+12,w-72,9,'#424962'],
    [x+10,y+23,18,28,'#454d64'], [x+8,y+48,18,28,'#383f53'],
    [x+16,y+68,20,h-76,'#4a5066'], [x+w-26,y+21,16,32,'#4a5168'],
    [x+w-30,y+52,22,24,'#343c50'], [x+w-27,y+76,20,h-80,'#4a5066'],
    [x+28,y+20,w-56,6,'#373e55'],
    [x+23,y+36,15,11,'#4a526a'],[x+w-40,y+36,16,12,'#3f465d'],
  ];
  for(const [rx,ry,rw,rh,color] of ledges){
    ctx.fillStyle=color;ctx.fillRect(rx,ry,rw,rh);
  }
  // 错缝石面裂缝与层理。尺寸与旧岩丘样式同一范围。
  for(const [rx,ry,rw] of [[x+12,y+51,15],[x+18,y+69,19],[x+26,y+18,28],
    [x+w-28,y+52,17],[x+w-30,y+75,18],[x+54,y+12,16]]){
    ctx.fillStyle='#292f43';ctx.fillRect(rx,ry,rw,2);
    ctx.fillStyle='#60677c';ctx.fillRect(rx+2,ry-1,rw-5,1);
  }
  // 岩面裂纹 / 高光
  ctx.fillStyle = '#5a6182';
  for (let i = 0; i < 14; i++) {
    const px = x + 14 + Math.floor(hash2(b.tx * 7 + i, i * 13) * (w - 28));
    const py = y + 8 + Math.floor(hash2(i * 5, b.tz + i) * (h - 30));
    ctx.fillRect(px, py, 6, 2);
  }
  ctx.fillStyle = '#1f2233';
  for (let i = 0; i < 10; i++) {
    const px = x + 12 + Math.floor(hash2(i * 3 + 2, b.tz * 3 + i) * (w - 24));
    const py = y + 20 + Math.floor(hash2(b.tx + i * 9, i * 7) * (h - 40));
    ctx.fillRect(px, py, 2, 8);
  }
  // 青苔
  ctx.fillStyle = '#3f6250';
  for (const [mx, my, mw] of [
    [x + 12, y + 24, 14],
    [x + w - 34, y + 16, 16],
    [x + 20, y + 44, 12],
  ] as [number, number, number][]) {
    ctx.fillRect(mx, my, mw, 3);
    ctx.fillRect(mx + 3, my - 2, mw - 8, 2);
  }
  // 石拱门
  const cx = x + w / 2;
  const baseY = y + h - 2;
  const archW = 44;
  const archH = 46;
  const ax = cx - archW / 2;
  const ay = baseY - archH;
  ctx.fillStyle = '#141622';
  ctx.fillRect(ax - 6, ay + 10, archW + 12, archH - 10);
  // 拱顶石块
  const stones: [number, number, number, number][] = [
    [ax - 6, ay + 22, 12, 24],
    [ax + archW - 6, ay + 22, 12, 24],
    [ax - 2, ay + 10, 12, 14],
    [ax + archW - 10, ay + 10, 12, 14],
    [ax + 10, ay + 2, 12, 12],
    [ax + archW - 22, ay + 2, 12, 12],
    [ax + 20, ay - 2, 4, 10],
  ];
  for (const [sx, sy, sw, sh] of stones) {
    ctx.fillStyle = '#8088ab';
    ctx.fillRect(sx, sy, sw, sh);
    ctx.fillStyle = '#b0b8d8';
    ctx.fillRect(sx, sy, sw, 2);
    ctx.fillStyle = '#4c5270';
    ctx.fillRect(sx, sy + sh - 2, sw, 2);
    if(sw>=12&&sh>=12){
      ctx.fillStyle='#68718b';ctx.fillRect(sx+3,sy+4,sw-5,1);
      ctx.fillRect(sx+sw-5,sy+5,1,Math.min(6,sh-8));
      ctx.fillStyle='#8e97b3';ctx.fillRect(sx+2,sy+sh-6,4,1);
    }
  }
  // 门洞（阶梯向下）
  ctx.fillStyle = '#07060f';
  ctx.fillRect(ax + 8, ay + 20, archW - 16, archH - 20);
  ctx.fillStyle = '#1a1630';
  ctx.fillRect(ax + 12, ay + 26, archW - 24, 6);
  ctx.fillRect(ax + 15, ay + 33, archW - 30, 6);
  ctx.fillRect(ax + 18, ay + 40, archW - 36, 5);
  // 门洞幽光符文
  ctx.fillStyle = '#a06bff';
  const runes: [number, number][] = [
    [cx - 10, ay + 8],
    [cx + 6, ay + 12],
    [cx - 3, ay + 4],
    [cx + 11, ay + 22],
    [cx - 12, ay + 26],
  ];
  for (const [rx, ry] of runes) {
    ctx.fillRect(rx, ry, 4, 2);
    ctx.fillRect(rx + 1, ry - 2, 2, 2);
  }
  ctx.fillStyle = '#7fe7ff';
  ctx.fillRect(cx - 2, ay + 18, 4, 2);
  // 两侧火把
  for (const fx of [ax - 10, ax + archW + 2]) {
    ctx.fillStyle = '#3a2a20';
    ctx.fillRect(fx + 2, ay + 28, 3, 14);
    ctx.fillStyle = '#ffb04a';
    ctx.fillRect(fx, ay + 22, 7, 7);
    ctx.fillStyle = '#fff0a8';
    ctx.fillRect(fx + 2, ay + 24, 3, 3);
    ctx.fillStyle = '#ff7a3c';
    ctx.fillRect(fx + 1, ay + 20, 5, 2);
  }
  // 门前骸骨
  ctx.fillStyle = '#d8d2c0';
  ctx.fillRect(ax - 18, baseY - 6, 6, 5);
  ctx.fillRect(ax - 16, baseY - 3, 2, 2);
  ctx.fillStyle = '#141622';
  ctx.fillRect(ax - 17, baseY - 5, 1, 1);
  ctx.fillRect(ax - 15, baseY - 5, 1, 1);
  // 踏脚石
  ctx.fillStyle = '#565b74';
  ctx.fillRect(cx - 22, baseY - 2, 44, 4);
  ctx.fillStyle = '#7a819e';
  ctx.fillRect(cx - 18, baseY - 2, 36, 1);
}

export function drawStall(ctx: CanvasRenderingContext2D, s: Stall, aiSprite?: EnvSprite | null): void {
  const x = s.tx * TILE;
  const y = s.tz * TILE;
  if (aiSprite) {
    drawEnvSprite(ctx, aiSprite, x, y);
    return;
  }
  const w = 48;
  const h = 32;
  ctx.fillStyle = 'rgba(4,6,16,0.36)';
  ctx.fillRect(x + 4, y + 6, w, h);
  // 立柱
  ctx.fillStyle = '#4a3220';
  ctx.fillRect(x + 2, y + 8, 3, h - 12);
  ctx.fillRect(x + w - 5, y + 8, 3, h - 12);
  // 柜台
  ctx.fillStyle = '#5b3c22';
  ctx.fillRect(x + 2, y + 20, w - 4, 10);
  ctx.fillStyle = '#8a6238';
  ctx.fillRect(x + 2, y + 19, w - 4, 3);
  ctx.fillStyle = '#3c2816';
  ctx.fillRect(x + 2, y + 26, w - 4, 1);
  for (let px = x + 10; px < x + w - 4; px += 12) ctx.fillRect(px, y + 21, 1, 8);
  // 商品：药水 / 卷轴 / 果实 / 面包
  const goods: [number, string, string][] = [
    [6, '#d63a4c', '#ffc4cc'],
    [12, '#4fa8f2', '#d8f2ff'],
    [19, '#e9dcc0', '#c8b896'],
    [26, '#f0c75a', '#fff0a8'],
    [33, '#6fd38a', '#d8ffd0'],
    [39, '#d67adf', '#ffe0ff'],
  ];
  for (const [gx, c, hi] of goods) {
    ctx.fillStyle = c;
    ctx.fillRect(x + gx, y + 15, 4, 5);
    ctx.fillStyle = hi;
    ctx.fillRect(x + gx, y + 15, 2, 2);
  }
  // 遮阳棚（条纹 + 波浪边）
  const rows = 8;
  for (let i = 0; i < rows; i++) {
    const stripe = i % 2 === 0 ? s.color : '#e9dcc0';
    ctx.fillStyle = stripe;
    ctx.fillRect(x + i * 6, y + 4, 6, 12);
  }
  ctx.fillStyle = s.colorDark;
  ctx.fillRect(x, y + 3, w, 2);
  for (let i = 0; i < rows; i++) {
    ctx.fillStyle = i % 2 === 0 ? s.colorDark : '#b8a888';
    ctx.fillRect(x + i * 6, y + 16, 6, 2);
    ctx.fillStyle = i % 2 === 0 ? s.color : '#e9dcc0';
    ctx.fillRect(x + i * 6 + 1, y + 18, 4, 2);
  }
}
