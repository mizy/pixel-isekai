import { type PoiKind } from '../../data';
import { type CampPoiArt,paintCampPoiTent,paintCampPoiHearth } from './camp-poi-art';

/** 沿路发现点的程序化精灵（动态绘制：宝箱开启后换外观、火堆随时间闪动） */
export function drawPoiSprite(
  ctx: CanvasRenderingContext2D,
  kind: PoiKind,
  x: number,
  y: number,
  opened: boolean,
  time: number,
  campArt?: CampPoiArt,
): void {
  const px = Math.round(x);
  const py = Math.round(y);
  ctx.fillStyle = 'rgba(4,6,16,0.34)';
  ctx.fillRect(px - 10, py + 1, 22, 4);
  if (kind === 'chest') {
    ctx.fillStyle = '#3a2418';
    ctx.fillRect(px - 10, py - 12, 20, 13);
    ctx.fillStyle = '#8a6238';
    ctx.fillRect(px - 9, py - 11, 18, 11);
    ctx.fillStyle = '#5c4028';
    ctx.fillRect(px - 9, py - 6, 18, 2);
    ctx.fillStyle = '#c9d2e8';
    ctx.fillRect(px - 4, py - 11, 2, 11);
    ctx.fillRect(px + 3, py - 11, 2, 11);
    ctx.fillStyle = '#f0c75a';
    ctx.fillRect(px - 2, py - 7, 4, 4);
    if (!opened) {
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(px - 11, py - 16, 22, 5);
      ctx.fillStyle = '#a07044';
      ctx.fillRect(px - 10, py - 15, 20, 2);
      ctx.fillStyle = '#3f7a4f';
      ctx.fillRect(px - 8, py - 18, 6, 3);
      ctx.fillRect(px + 2, py - 17, 7, 3);
      ctx.fillRect(px - 3, py - 20, 3, 5);
      const glint = 0.5 + 0.5 * Math.sin(time * 3);
      ctx.fillStyle = `rgba(255,232,154,${(0.35 + glint * 0.55).toFixed(2)})`;
      ctx.fillRect(px + 6, py - 19, 2, 2);
    } else {
      ctx.fillStyle = '#2a1a10';
      ctx.fillRect(px - 9, py - 12, 18, 5);
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(px - 11, py - 20, 22, 4);
      ctx.fillStyle = '#7a5634';
      ctx.fillRect(px - 10, py - 19, 20, 2);
      ctx.fillStyle = '#3f7a4f';
      ctx.fillRect(px - 7, py - 16, 4, 3);
      ctx.fillRect(px + 4, py - 15, 3, 3);
    }
    return;
  }
  if (kind === 'camp') {
    // 帐篷
    if(campArt)paintCampPoiTent(ctx,campArt,px,py);
    else {
    ctx.fillStyle = '#4a3a2e';
    ctx.fillRect(px - 22, py - 14, 18, 14);
    ctx.fillStyle = '#6e5a44';
    ctx.beginPath();
    ctx.moveTo(px - 13, py - 30);
    ctx.lineTo(px - 4, py - 14);
    ctx.lineTo(px - 22, py - 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2a1a10';
    ctx.fillRect(px - 15, py - 17, 5, 17);
    ctx.fillStyle = '#8a724f';
    ctx.fillRect(px - 22, py - 14, 18, 2);
    }
    // 火塘
    if(campArt?.hearth)paintCampPoiHearth(ctx,campArt,px,py);
    else {
    ctx.fillStyle = '#5a5f7c';
    ctx.fillRect(px + 2, py - 3, 12, 3);
    ctx.fillStyle = '#7a819e';
    ctx.fillRect(px + 4, py - 5, 3, 2);
    ctx.fillRect(px + 9, py - 5, 3, 2);
    }
    const f = Math.floor(time * 8) % 3;
    ctx.fillStyle = 'rgba(255,154,74,0.22)';
    ctx.fillRect(px + 1, py - 18, 14, 14);
    ctx.fillStyle = '#ff9a4a';
    ctx.fillRect(px + 5, py - 10 - f, 6, 7);
    ctx.fillStyle = '#ffd45a';
    ctx.fillRect(px + 7, py - 8 - f, 2, 4);
    return;
  }
  if (kind === 'fishing') {
    // 木桩 + 钓竿 + 鱼漂
    ctx.fillStyle = '#4a3220';
    ctx.fillRect(px - 12, py - 12, 4, 14);
    ctx.fillStyle = '#8a6238';
    ctx.fillRect(px - 11, py - 12, 2, 14);
    ctx.fillStyle = '#6e5a44';
    ctx.fillRect(px - 14, py - 22, 3, 12);
    ctx.fillStyle = '#c9b78f';
    ctx.fillRect(px - 13, py - 22, 2, 4);
    ctx.fillStyle = 'rgba(230,240,255,0.75)';
    ctx.fillRect(px - 12, py - 22, 1, 8);
    ctx.fillRect(px - 6, py - 14, 1, 6);
    const bob = Math.round(Math.sin(time * 3) * 1);
    ctx.fillStyle = '#d63a4c';
    ctx.fillRect(px - 7, py - 8 + bob, 3, 3);
    ctx.fillStyle = '#f5f3ea';
    ctx.fillRect(px - 7, py - 5 + bob, 3, 2);
    return;
  }
  if (kind === 'stele') {
    // 断碑：半截石碑 + 断口 + 发光符文
    ctx.fillStyle = '#3a3550';
    ctx.fillRect(px - 8, py - 16, 16, 17);
    ctx.fillStyle = '#6a6490';
    ctx.fillRect(px - 6, py - 14, 12, 14);
    ctx.fillStyle = '#8a84b0';
    ctx.fillRect(px - 6, py - 14, 3, 14);
    ctx.fillStyle = '#4a4568';
    ctx.fillRect(px + 1, py - 19, 5, 4);
    ctx.fillRect(px - 7, py - 18, 4, 3);
    const glow = 0.45 + 0.35 * Math.sin(time * 2.4);
    ctx.fillStyle = `rgba(127,231,255,${glow.toFixed(2)})`;
    ctx.fillRect(px - 2, py - 11, 4, 2);
    ctx.fillRect(px - 1, py - 9, 2, 5);
    ctx.fillRect(px - 3, py - 3, 6, 1);
    ctx.fillStyle = '#3f6250';
    ctx.fillRect(px - 6, py - 3, 4, 3);
    return;
  }
  // traveler：背着行囊、戴破草帽的小人；未交谈时头顶浮着问号
  ctx.fillStyle = '#3b4a6b';
  ctx.fillRect(px - 5, py - 14, 10, 12);
  ctx.fillStyle = '#5a6a92';
  ctx.fillRect(px - 4, py - 13, 5, 9);
  ctx.fillStyle = '#2a1a10';
  ctx.fillRect(px - 5, py - 4, 4, 4);
  ctx.fillRect(px + 2, py - 4, 4, 4);
  ctx.fillStyle = '#e8c9a0';
  ctx.fillRect(px - 4, py - 21, 8, 7);
  ctx.fillStyle = '#2a1a10';
  ctx.fillRect(px - 2, py - 18, 1, 2);
  ctx.fillRect(px + 2, py - 18, 1, 2);
  ctx.fillStyle = '#c9a53f';
  ctx.fillRect(px - 8, py - 23, 16, 3);
  ctx.fillStyle = '#e0bd58';
  ctx.fillRect(px - 5, py - 27, 10, 4);
  ctx.fillStyle = '#7a5634';
  ctx.fillRect(px + 4, py - 15, 5, 9);
  ctx.fillStyle = '#a07044';
  ctx.fillRect(px + 5, py - 14, 3, 3);
  if (!opened) {
    const bob = Math.round(Math.sin(time * 3) * 2);
    ctx.fillStyle = '#0b0c1a';
    ctx.fillRect(px - 5, py - 40 + bob, 10, 12);
    ctx.fillStyle = '#ffd45a';
    ctx.fillRect(px - 4, py - 39 + bob, 8, 10);
    ctx.fillStyle = '#3a2a10';
    ctx.fillRect(px - 1, py - 37 + bob, 2, 4);
    ctx.fillRect(px - 1, py - 31 + bob, 2, 2);
  }
}

export function drawLampPole(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = 'rgba(4,6,16,0.4)';
  ctx.fillRect(x - 3, y + 8, 8, 3);
  ctx.fillStyle = '#2f3346';
  ctx.fillRect(x - 3, y + 6, 8, 3);
  ctx.fillStyle = '#5a6182';
  ctx.fillRect(x - 1, y - 4, 2, 12);
  ctx.fillStyle = '#8a92b5';
  ctx.fillRect(x - 1, y - 4, 1, 12);
  ctx.fillStyle = '#2f3346';
  ctx.fillRect(x - 4, y - 9, 8, 6);
  ctx.fillStyle = '#ffd98a';
  ctx.fillRect(x - 3, y - 8, 6, 4);
  ctx.fillStyle = '#fff6d8';
  ctx.fillRect(x - 2, y - 8, 2, 2);
  ctx.fillStyle = '#f0c75a';
  ctx.fillRect(x - 4, y - 11, 8, 2);
  ctx.fillRect(x - 2, y - 13, 4, 2);
}

export function drawPortalBase(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  // 石台上悬浮的传送门符文（动态光效叠加在游戏渲染里）
  ctx.fillStyle = 'rgba(10,14,40,0.5)';
  ctx.fillRect(x - 22, y + 8, 44, 8);
  ctx.fillStyle = '#1a2548';
  ctx.fillRect(x - 26, y - 2, 52, 10);
  ctx.fillStyle = '#3d568f';
  ctx.fillRect(x - 22, y - 14, 44, 14);
  ctx.fillStyle = '#7fe7ff';
  ctx.fillRect(x - 18, y - 8, 4, 4);
  ctx.fillRect(x + 12, y - 10, 4, 4);
  ctx.fillStyle = '#ff7ad9';
  ctx.fillRect(x - 4, y - 6, 6, 6);
  ctx.fillRect(x + 6, y - 16, 4, 4);
  ctx.fillStyle = '#e8fdff';
  ctx.fillRect(x - 15, y - 12, 3, 3);
  ctx.fillRect(x + 9, y - 6, 3, 3);
}
