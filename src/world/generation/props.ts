import type { EnvAssets } from '../../assets';
import type { WorldProp } from '../../data';
import { drawEnvSprite, envPropVariant } from './artwork';

export function drawProp(ctx: CanvasRenderingContext2D, p: WorldProp, env: EnvAssets | null = null): void {
  const x = Math.round(p.x);
  const y = Math.round(p.y);
  const aiList = env?.props?.[p.kind];
  if (aiList && aiList.length) {
    const aiSprite = aiList[Math.abs(envPropVariant(p)) % aiList.length];
    if (aiSprite) {
      drawEnvSprite(ctx, aiSprite, x, y);
      return;
    }
  }
  switch (p.kind) {
    case 'tree': {
      const r = p.r ?? 8;
      ctx.fillStyle = 'rgba(4,6,16,0.35)';
      ctx.fillRect(x - r, y - 2, r * 2, 5);
      ctx.fillStyle = '#3a2418';
      ctx.fillRect(x - 3, y - 8, 6, 10);
      ctx.fillStyle = '#5b3c26';
      ctx.fillRect(x - 2, y - 8, 3, 9);
      ctx.fillStyle = '#163a30';
      ctx.fillRect(x - r, y - 20, r * 2, r * 2);
      ctx.fillStyle = '#1e5741';
      ctx.fillRect(x - r + 2, y - 24, r * 2 - 4, r * 2 - 2);
      ctx.fillStyle = '#2d7a58';
      ctx.fillRect(x - r + 4, y - 26, r * 2 - 8, r * 2 - 8);
      ctx.fillStyle = '#48996f';
      ctx.fillRect(x - r + 4, y - 26, Math.max(4, r - 4), 4);
      ctx.fillRect(x - r + 12, y - 16, 4, 4);
      ctx.fillStyle = '#63b988';
      ctx.fillRect(x - r + 6, y - 24, 3, 3);
      ctx.fillRect(x + 2, y - 12, 3, 3);
      break;
    }
    case 'pillar': {
      const v = p.variant ?? 0;
      const height = v === 0 ? 22 : v === 1 ? 16 : v === 3 ? 26 : 12;
      ctx.fillStyle = 'rgba(4,6,16,0.35)';
      ctx.fillRect(x - 8, y - 2, 16, 5);
      ctx.fillStyle = '#3a3550';
      ctx.fillRect(x - 7, y - 5, 14, 5);
      ctx.fillStyle = '#6a6490';
      ctx.fillRect(x - 5, y - height, 10, height - 4);
      ctx.fillStyle = '#8a84b0';
      ctx.fillRect(x - 5, y - height, 3, height - 4);
      ctx.fillStyle = '#4a4568';
      ctx.fillRect(x + 3, y - height, 2, height - 4);
      ctx.fillStyle = '#5c567e';
      ctx.fillRect(x - 7, y - height - 2, 14, 4);
      // 断口
      ctx.fillStyle = '#6a6490';
      if (v !== 3) {
        ctx.fillRect(x - 4, y - height - 5, 3, 3);
        ctx.fillRect(x + 1, y - height - 3, 2, 2);
      }
      // 青苔
      ctx.fillStyle = '#3f6250';
      ctx.fillRect(x - 5, y - 8, 4, 3);
      ctx.fillRect(x + 2, y - height + 4, 2, 3);
      if (v === 3) {
        // 传送门石柱顶端的魔晶
        ctx.fillStyle = '#2c2160';
        ctx.fillRect(x - 4, y - height - 8, 8, 8);
        ctx.fillStyle = '#7fe7ff';
        ctx.fillRect(x - 2, y - height - 6, 4, 5);
        ctx.fillStyle = '#e8fdff';
        ctx.fillRect(x - 1, y - height - 5, 2, 2);
      }
      break;
    }
    case 'fence': {
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(x - 8, y - 9, 36, 2);
      ctx.fillRect(x - 8, y - 5, 36, 2);
      ctx.fillStyle = '#7a5634';
      ctx.fillRect(x - 7, y - 11, 4, 12);
      ctx.fillRect(x + 3, y - 11, 4, 12);
      ctx.fillStyle = '#9a7248';
      ctx.fillRect(x - 7, y - 11, 2, 2);
      ctx.fillRect(x + 3, y - 11, 2, 2);
      if (p.variant === 2) {
        ctx.fillStyle = '#5a3d26';
        ctx.fillRect(x - 3, y - 14, 6, 14);
        ctx.fillStyle = '#f0c75a';
        ctx.fillRect(x - 1, y - 12, 2, 3);
      }
      break;
    }
    case 'barrel': {
      ctx.fillStyle = 'rgba(4,6,16,0.3)';
      ctx.fillRect(x - 5, y + 1, 12, 3);
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(x - 5, y - 10, 10, 12);
      ctx.fillStyle = '#7a5634';
      ctx.fillRect(x - 4, y - 10, 8, 11);
      ctx.fillStyle = '#5c4028';
      ctx.fillRect(x - 4, y - 7, 8, 1);
      ctx.fillRect(x - 4, y - 2, 8, 1);
      ctx.fillStyle = '#a07a4e';
      ctx.fillRect(x - 3, y - 9, 2, 8);
      break;
    }
    case 'crate': {
      ctx.fillStyle = 'rgba(4,6,16,0.3)';
      ctx.fillRect(x - 6, y + 1, 14, 3);
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(x - 6, y - 10, 12, 12);
      ctx.fillStyle = '#8a6238';
      ctx.fillRect(x - 5, y - 9, 10, 10);
      ctx.fillStyle = '#5c4028';
      ctx.fillRect(x - 5, y - 5, 10, 2);
      ctx.fillRect(x - 1, y - 9, 2, 10);
      ctx.fillStyle = '#b08a5a';
      ctx.fillRect(x - 4, y - 8, 4, 1);
      break;
    }
    case 'anvil': {
      ctx.fillStyle = 'rgba(4,6,16,0.35)';
      ctx.fillRect(x - 8, y, 16, 4);
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(x - 6, y - 6, 12, 6);
      ctx.fillStyle = '#6b4a2c';
      ctx.fillRect(x - 5, y - 6, 10, 2);
      ctx.fillStyle = '#22243a';
      ctx.fillRect(x - 9, y - 13, 18, 4);
      ctx.fillRect(x - 5, y - 9, 10, 3);
      ctx.fillStyle = '#aab5cf';
      ctx.fillRect(x - 8, y - 13, 15, 2);
      ctx.fillStyle = '#5c6688';
      ctx.fillRect(x - 4, y - 8, 8, 1);
      // 火星
      ctx.fillStyle = '#ffb04a';
      ctx.fillRect(x + 8, y - 16, 2, 2);
      ctx.fillRect(x - 12, y - 18, 2, 2);
      break;
    }
    case 'fountain': {
      // 喷泉：石盆 + 中央水晶剑
      ctx.fillStyle = 'rgba(4,6,16,0.35)';
      ctx.fillRect(x - 22, y + 6, 48, 10);
      const stone = '#7a819e',
        stoneL = '#a8b0cc',
        stoneD = '#4c5370';
      // 外圈石盆（阶梯像素椭圆）
      for (let i = 0; i < 8; i++) {
        const rw = [28, 38, 44, 46, 46, 44, 38, 28][i]!;
        ctx.fillStyle = i < 2 ? stoneL : i < 5 ? stone : stoneD;
        ctx.fillRect(x - rw / 2, y - 14 + i * 3, rw, 3);
      }
      // 水面
      ctx.fillStyle = '#2a5f9c';
      for (let i = 0; i < 4; i++) {
        const rw = [26, 34, 36, 30][i]!;
        ctx.fillRect(x - rw / 2, y - 9 + i * 3, rw, 3);
      }
      ctx.fillStyle = '#4f9fdc';
      ctx.fillRect(x - 14, y - 8, 10, 2);
      ctx.fillRect(x + 4, y - 5, 12, 2);
      ctx.fillStyle = '#b8ecff';
      ctx.fillRect(x - 10, y - 8, 4, 1);
      ctx.fillRect(x + 8, y - 4, 3, 1);
      // 中央基座
      ctx.fillStyle = stoneD;
      ctx.fillRect(x - 7, y - 16, 14, 10);
      ctx.fillStyle = stone;
      ctx.fillRect(x - 5, y - 26, 10, 14);
      ctx.fillStyle = stoneL;
      ctx.fillRect(x - 5, y - 26, 3, 14);
      ctx.fillStyle = stoneD;
      ctx.fillRect(x - 8, y - 28, 16, 3);
      // 水晶剑
      ctx.fillStyle = '#2b4a8c';
      ctx.fillRect(x - 2, y - 46, 4, 20);
      ctx.fillStyle = '#7fe7ff';
      ctx.fillRect(x - 1, y - 45, 2, 18);
      ctx.fillStyle = '#e8fdff';
      ctx.fillRect(x - 1, y - 44, 1, 10);
      ctx.fillStyle = '#f0c75a';
      ctx.fillRect(x - 6, y - 27, 12, 3);
      ctx.fillStyle = '#b8862f';
      ctx.fillRect(x - 2, y - 24, 4, 5);
      ctx.fillStyle = '#7fe7ff';
      ctx.fillRect(x + 7, y - 36, 2, 2);
      ctx.fillRect(x - 10, y - 32, 2, 2);
      break;
    }
    case 'board': {
      ctx.fillStyle = 'rgba(4,6,16,0.32)';
      ctx.fillRect(x - 9, y + 1, 20, 4);
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(x - 9, y - 12, 3, 16);
      ctx.fillRect(x + 6, y - 12, 3, 16);
      ctx.fillStyle = '#3a2418';
      ctx.fillRect(x - 12, y - 28, 24, 20);
      ctx.fillStyle = '#8a6238';
      ctx.fillRect(x - 11, y - 27, 22, 18);
      ctx.fillStyle = '#e9dcc0';
      ctx.fillRect(x - 9, y - 25, 7, 9);
      ctx.fillRect(x - 1, y - 24, 8, 7);
      ctx.fillRect(x - 6, y - 15, 11, 5);
      ctx.fillStyle = '#7a6a52';
      ctx.fillRect(x - 8, y - 23, 5, 1);
      ctx.fillRect(x - 8, y - 21, 5, 1);
      ctx.fillRect(x - 8, y - 19, 4, 1);
      ctx.fillRect(x, y - 22, 5, 1);
      ctx.fillRect(x, y - 20, 5, 1);
      ctx.fillStyle = '#d63a4c';
      ctx.fillRect(x - 7, y - 26, 2, 2);
      ctx.fillRect(x + 4, y - 25, 2, 2);
      ctx.fillStyle = '#f0c75a';
      ctx.fillRect(x - 1, y - 26, 2, 2);
      break;
    }
    case 'sign': {
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(x - 1, y - 14, 3, 16);
      ctx.fillStyle = '#8a6238';
      ctx.fillRect(x - 8, y - 18, 16, 8);
      ctx.fillStyle = '#5c4028';
      ctx.fillRect(x - 8, y - 11, 16, 1);
      ctx.fillStyle = '#f0c75a';
      if (p.variant === 0) ctx.fillRect(x + 3, y - 16, 3, 2);
      else if (p.variant === 1) ctx.fillRect(x - 6, y - 16, 6, 2);
      else if (p.variant === 2) ctx.fillRect(x - 1, y - 17, 2, 4);
      else ctx.fillRect(x - 5, y - 15, 10, 1);
      break;
    }
    case 'well': {
      ctx.fillStyle = 'rgba(4,6,16,0.35)';
      ctx.fillRect(x - 10, y, 22, 5);
      ctx.fillStyle = '#4c5370';
      ctx.fillRect(x - 10, y - 8, 20, 10);
      ctx.fillStyle = '#7a819e';
      ctx.fillRect(x - 10, y - 10, 20, 4);
      ctx.fillStyle = '#12243f';
      ctx.fillRect(x - 6, y - 9, 12, 3);
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(x - 9, y - 24, 3, 16);
      ctx.fillRect(x + 7, y - 24, 3, 16);
      ctx.fillStyle = '#3a2418';
      ctx.fillRect(x - 12, y - 28, 24, 5);
      ctx.fillStyle = '#8a5a2e';
      ctx.fillRect(x - 10, y - 28, 20, 2);
      ctx.fillStyle = '#c9d2e8';
      ctx.fillRect(x - 1, y - 20, 3, 5);
      break;
    }
    case 'grave': {
      ctx.fillStyle = 'rgba(4,6,16,0.35)';
      ctx.fillRect(x - 9, y, 18, 4);
      ctx.fillStyle = '#3a3550';
      ctx.fillRect(x - 8, y - 18, 16, 19);
      ctx.fillStyle = '#6a6490';
      ctx.fillRect(x - 6, y - 16, 12, 16);
      ctx.fillStyle = '#8a84b0';
      ctx.fillRect(x - 6, y - 16, 3, 16);
      // 发光符文
      ctx.fillStyle = '#7fe7ff';
      ctx.fillRect(x - 2, y - 12, 4, 2);
      ctx.fillRect(x - 1, y - 10, 2, 5);
      ctx.fillRect(x - 3, y - 4, 6, 1);
      ctx.fillStyle = '#ff7ad9';
      ctx.fillRect(x + 2, y - 13, 1, 2);
      ctx.fillStyle = '#3f6250';
      ctx.fillRect(x - 6, y - 3, 4, 3);
      break;
    }
  }
}
