import { ACTION_SAMPLING } from '../../data';

const { ringWidth, ringHeight, ringSteps } = ACTION_SAMPLING;

export function sampleCastRing(cast: number, scale: number) {
  if (!(cast > 0 && cast < 1)) return null;
  const phase = Math.min(ringSteps - 1, Math.max(1, Math.round(cast * ringSteps))) / ringSteps;
  return { phase, width: ringWidth * scale, height: ringHeight * scale } as const;
}

// 法阵贴地，独立于身体起伏。GPU 只上传法阵透明层，无角色像素。
export function drawCastRing(c: CanvasRenderingContext2D, cast: number) {
  c.save();
  c.scale(1, 0.42);
  c.rotate(cast * 3);
  c.globalAlpha = 0.7 * Math.min(1, (1 - cast) * 6);
  c.strokeStyle = '#81fff6';
  c.lineWidth = 1.4;
  for (let i = 0; i < 6; i++) {
    c.rotate(Math.PI / 3);
    c.beginPath();
    c.arc(0, 0, 12 + cast * 9, 0, 0.85);
    c.stroke();
    c.fillStyle = '#fff4a5';
    c.fillRect(10 + cast * 9, -1, 2, 2);
  }
  c.restore();
}

export type CastFrameResolver = (cast: number) => HTMLCanvasElement | null;

export function createCastFrames(): CastFrameResolver {
  const frames = new Map<number, HTMLCanvasElement>();
  return (cast) => {
    const ring = sampleCastRing(cast, 1);
    if (!ring) return null;
    const key = ring.phase;
    const previous = frames.get(key);
    if (previous) return previous;
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = ringWidth * 2;
    canvas.height = ringHeight * 2;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.translate(ringWidth, ringHeight);
    ctx.scale(2, 2);
    drawCastRing(ctx, key);
    frames.set(key, canvas);
    return canvas;
  };
}
