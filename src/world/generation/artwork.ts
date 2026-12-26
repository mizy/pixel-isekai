import type { EnvSprite } from '../../assets';
import type { WorldProp } from '../../data';
import { hash2, solidBottomPad } from './tiles';

// ======================= 静态绘制辅助 =======================

/**
 * 绘制 AI 环境精灵：env.json 的 ox/oy 为逻辑像素锚点；图片是 3× HD 像素，
 * 按 naturalWidth / hdScale 还原逻辑尺寸（在 3× ctx 变换下 1:1 输出）。
 */
export function drawEnvSprite(
  ctx: CanvasRenderingContext2D,
  s: EnvSprite,
  x: number,
  y: number,
  hdScale = 3,
): void {
  const sw = s.img.naturalWidth || s.img.width;
  const sh = s.img.naturalHeight || s.img.height;
  const w = sw / hdScale;
  const h = sh / hdScale;
  ctx.imageSmoothingEnabled = false;
  // 高清素材底部的半透明羽化同样会显出浮空，按逻辑像素补回地面。
  const drop = solidBottomPad(s.img, 0, 0, sw, sh) / hdScale;
  ctx.drawImage(s.img, 0, 0, sw, sh, Math.round(x + s.ox), Math.round(y + s.oy + drop), w, h);
}

/** AI 场景道具变体选择：树按位置确定性取 3 种之一，其余按 p.variant */
export function envPropVariant(p: WorldProp): number {
  if (p.kind === 'tree') {
    return Math.floor(hash2(Math.round(p.x), Math.round(p.y * 3)) * 3);
  }
  return p.variant ?? 0;
}
