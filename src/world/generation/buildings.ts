import type { EnvAssets } from '../../assets';
import type { Building } from '../../data';
import { TILE } from '../../data';
import { drawEnvSprite } from './artwork';
import { drawDungeon, drawTower } from './monuments';
import { paintDungeonFootTrim } from './ruin-life-art';

export function drawBuilding(
  ctx: CanvasRenderingContext2D,
  b: Building,
  env: EnvAssets | null = null,
  houseIndex = 0,
): void {
  // AI 环境美术优先：只换皮（贴合原占地，门位/碰撞保持程序化数据）
  const aiSprite =
    b.kind === 'house'
      ? env?.houses?.[houseIndex % Math.max(1, env.houses.length)]
      : env?.buildings?.[b.kind];
  if (aiSprite) {
    drawEnvSprite(ctx, aiSprite, b.tx * TILE, b.tz * TILE, env?.hdScale ?? 3);
    if(b.kind==='dungeon')paintDungeonFootTrim(ctx,b,env);
    return;
  }
  if (b.kind === 'tower') {
    drawTower(ctx, b);
    return;
  }
  if (b.kind === 'dungeon') {
    drawDungeon(ctx, b);
    return;
  }
  const x = b.tx * TILE;
  const y = b.tz * TILE;
  const w = b.tw * TILE;
  const h = b.th * TILE;
  // 阴影
  ctx.fillStyle = 'rgba(4,6,16,0.38)';
  ctx.fillRect(x + 6, y + 8, w, h);
  // 墙体
  ctx.fillStyle = b.wallDark;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = b.wall;
  ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
  const frontH = 13;
  const fy = y + h - frontH;
  // 正面墙（木骨架 + 灰泥）
  ctx.fillStyle = b.wall;
  ctx.fillRect(x + 2, fy, w - 4, frontH - 2);
  ctx.fillStyle = '#4a3524';
  const beamStep = 24;
  for (let bx = x + 2; bx < x + w - 2; bx += beamStep) ctx.fillRect(bx, fy, 2, frontH - 2);
  ctx.fillRect(x + 2, fy, w - 4, 2);
  ctx.fillStyle = b.wallDark;
  ctx.fillRect(x + 2, y + h - 3, w - 4, 3);
  ctx.fillStyle = '#6a6f88';
  ctx.fillRect(x + 2, y + h - 5, w - 4, 2);

  // 屋顶
  const roofY = y + 2;
  const roofH = h - frontH - 2;
  ctx.fillStyle = b.roofDark;
  ctx.fillRect(x + 1, roofY, w - 2, roofH);
  ctx.fillStyle = b.roof;
  ctx.fillRect(x + 4, roofY + 2, w - 8, roofH - 4);
  // 瓦片横纹
  for (let ry = roofY + 5; ry < roofY + roofH - 3; ry += 6) {
    ctx.fillStyle = b.roofDark;
    ctx.fillRect(x + 4, ry, w - 8, 1);
    ctx.fillStyle = b.roofLight;
    for (let rx = x + 6 + ((ry / 6) % 2) * 4; rx < x + w - 8; rx += 12) {
      ctx.fillRect(rx, ry - 2, 3, 1);
    }
  }
  // 屋脊与斜脊
  ctx.fillStyle = b.roofLight;
  ctx.fillRect(x + 4, roofY + roofH - 3, w - 8, 2);
  ctx.fillStyle = b.roofDark;
  ctx.fillRect(x + 4, roofY + roofH - 1, w - 8, 1);
  ctx.fillStyle = b.roofLight;
  ctx.fillRect(x + 8, roofY + 2, w - 16, 2);
  // 屋顶高光角
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(x + 6, roofY + 4, w / 3, 2);
  // 烟囱
  const chx = x + w - 28;
  ctx.fillStyle = '#565b74';
  ctx.fillRect(chx, roofY - 8, 10, 16);
  ctx.fillStyle = '#7a819e';
  ctx.fillRect(chx, roofY - 8, 10, 3);
  ctx.fillStyle = '#2f3346';
  ctx.fillRect(chx + 2, roofY - 8, 6, 2);
  // 烟
  ctx.fillStyle = 'rgba(200,210,230,0.28)';
  ctx.fillRect(chx + 1, roofY - 14, 6, 4);
  ctx.fillStyle = 'rgba(200,210,230,0.18)';
  ctx.fillRect(chx + 4, roofY - 20, 8, 5);

  // 大门
  const doorW = 14;
  const doorX = Math.round(x + w / 2 - doorW / 2);
  ctx.fillStyle = '#2a1a10';
  ctx.fillRect(doorX - 2, fy + 1, doorW + 4, frontH);
  ctx.fillStyle = '#6b4226';
  ctx.fillRect(doorX, fy + 2, doorW, frontH);
  ctx.fillStyle = '#4a2c18';
  ctx.fillRect(doorX + doorW / 2 - 1, fy + 2, 2, frontH);
  ctx.fillStyle = '#f0c75a';
  ctx.fillRect(doorX + 3, fy + 7, 2, 2);
  ctx.fillRect(doorX + doorW - 5, fy + 7, 2, 2);
  // 门槛
  ctx.fillStyle = '#7a819e';
  ctx.fillRect(doorX - 3, y + h - 2, doorW + 6, 3);

  // 窗户
  const winY = fy + 3;
  const winPositions = [x + 10, x + w - 22];
  for (const wx of winPositions) {
    if (wx + 12 > doorX - 4 && wx < doorX + doorW + 4) continue;
    ctx.fillStyle = '#3a2a20';
    ctx.fillRect(wx - 1, winY - 1, 14, 9);
    ctx.fillStyle = b.kind === 'smithy' ? '#ff9a4a' : '#ffd98a';
    ctx.fillRect(wx, winY, 12, 7);
    ctx.fillStyle = '#3a2a20';
    ctx.fillRect(wx + 5, winY, 2, 7);
    ctx.fillRect(wx, winY + 3, 12, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(wx + 1, winY + 1, 3, 2);
  }
  if (b.tw >= 10) {
    const midW = x + w / 2;
    for (const wx of [midW - 34, midW + 22]) {
      if (wx + 12 > doorX - 4 && wx < doorX + doorW + 4) continue;
      ctx.fillStyle = '#3a2a20';
      ctx.fillRect(wx - 1, winY - 1, 14, 9);
      ctx.fillStyle = '#ffd98a';
      ctx.fillRect(wx, winY, 12, 7);
      ctx.fillStyle = '#3a2a20';
      ctx.fillRect(wx + 5, winY, 2, 7);
      ctx.fillRect(wx, winY + 3, 12, 1);
    }
  }

  // 屋顶上的地标装饰
  const rcx = x + w / 2;
  if (b.kind === 'guild') {
    // 公会蓝金旗帜 + 剑盾徽记
    ctx.fillStyle = '#2a1a10';
    ctx.fillRect(rcx - 15, roofY + 8, 30, 24);
    ctx.fillStyle = '#28437a';
    ctx.fillRect(rcx - 13, roofY + 10, 26, 20);
    ctx.fillStyle = '#f0c75a';
    ctx.fillRect(rcx - 13, roofY + 10, 26, 2);
    ctx.fillRect(rcx - 2, roofY + 13, 4, 12);
    ctx.fillRect(rcx - 6, roofY + 16, 12, 3);
    ctx.fillStyle = '#7fe7ff';
    ctx.fillRect(rcx - 1, roofY + 12, 2, 2);
    // 两面侧旗
    for (const fx of [x + 12, x + w - 20]) {
      ctx.fillStyle = '#283254';
      ctx.fillRect(fx, roofY + 6, 8, 16);
      ctx.fillStyle = '#3d568f';
      ctx.fillRect(fx + 1, roofY + 7, 6, 12);
      ctx.fillStyle = '#f0c75a';
      ctx.fillRect(fx + 3, roofY + 10, 2, 5);
    }
  } else if (b.kind === 'smithy') {
    // 铁砧招牌（屋顶前缘）
    ctx.fillStyle = '#2a1a10';
    ctx.fillRect(rcx - 14, fy - 12, 28, 14);
    ctx.fillStyle = '#4a3a30';
    ctx.fillRect(rcx - 12, fy - 10, 24, 10);
    ctx.fillStyle = '#c9d2e8';
    ctx.fillRect(rcx - 8, fy - 8, 14, 3);
    ctx.fillRect(rcx - 4, fy - 5, 4, 4);
    ctx.fillRect(rcx - 10, fy - 4, 14, 2);
    // 炉火外溢
    ctx.fillStyle = 'rgba(255,140,60,0.55)';
    ctx.fillRect(x + 8, y + h - 8, 10, 6);
  } else if (b.kind === 'tavern') {
    // 醉月鹿招牌：木牌 + 月牙 + 鹿角
    ctx.fillStyle = '#2a1a10';
    ctx.fillRect(rcx - 16, fy - 14, 32, 16);
    ctx.fillStyle = '#c9b78f';
    ctx.fillRect(rcx - 14, fy - 12, 28, 12);
    ctx.fillStyle = '#b8862f';
    ctx.fillRect(rcx - 14, fy - 12, 28, 2);
    ctx.fillStyle = '#8a5a2e';
    // 鹿头剪影
    ctx.fillRect(rcx - 2, fy - 8, 4, 6);
    ctx.fillRect(rcx - 5, fy - 9, 2, 2);
    ctx.fillRect(rcx + 3, fy - 9, 2, 2);
    ctx.fillRect(rcx - 6, fy - 11, 2, 2);
    ctx.fillRect(rcx + 4, fy - 11, 2, 2);
    ctx.fillStyle = '#f0c75a';
    ctx.fillRect(rcx - 10, fy - 9, 3, 3);
    // 门口灯笼
    ctx.fillStyle = '#ffd27a';
    ctx.fillRect(doorX - 6, fy + 2, 3, 4);
    ctx.fillRect(doorX + doorW + 3, fy + 2, 3, 4);
  } else {
    // 民居：花箱 / 小窗
    ctx.fillStyle = '#3a2a20';
    ctx.fillRect(rcx - 12, fy - 9, 24, 9);
    ctx.fillStyle = b.accent;
    ctx.fillRect(rcx - 10, fy - 7, 4, 3);
    ctx.fillRect(rcx - 4, fy - 7, 4, 3);
    ctx.fillRect(rcx + 2, fy - 7, 4, 3);
    ctx.fillStyle = '#6b4a2c';
    ctx.fillRect(rcx - 11, fy - 4, 22, 3);
  }
}
