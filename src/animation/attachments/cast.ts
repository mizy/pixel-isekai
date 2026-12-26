import { ACTION_SAMPLING } from '../../data';

const { ringWidth, ringHeight, ringSteps } = ACTION_SAMPLING;

export function sampleCastRing(cast: number, scale: number) {
  if (!(cast > 0 && cast < 1)) return null;
  const phase = Math.min(ringSteps - 1, Math.max(1, Math.round(cast * ringSteps))) / ringSteps;
  return { phase, width: ringWidth * scale, height: ringHeight * scale } as const;
}

// 法阵贴地，独立于身体起伏。GPU 只上传法阵透明层，无角色像素。
export function drawCastRing(c: CanvasRenderingContext2D, cast: number) {
  if (!(cast > 0 && cast < 1)) return;
  const radius = 12 + cast * 9;
  const angle = cast * 3;
  const step = Math.PI / 3;
  const fade = Math.min(1, (1 - cast) * 6);
  c.save();
  try {
    c.globalAlpha *= fade;
    c.save();
    try {
      c.scale(1, 0.42);
      c.rotate(angle);
      c.strokeStyle = '#81fff6';
      c.lineWidth = 1.4;
      c.globalAlpha *= 0.7;
      for (let i = 0; i < 6; i++) {
        c.beginPath();
        c.arc(0, 0, radius, 0, 0.85);
        c.stroke();
        // 内圈短刻度与外圈缺口错开，蓄力时向外靠拢。
        c.fillStyle = '#49cce9';
        c.fillRect(radius - 5 + Math.floor(cast * 3), -1, 1, 3);
        c.rotate(step);
      }
    } finally {
      c.restore();
    }

    // 直接在投影后的像素格上绘制，菱形不随地面压扁。
    const lit = Math.floor(cast * 12) % 6;
    for (let i = 0; i < 6; i++) {
      const gap = angle + i * step - 0.1;
      const x = Math.round(Math.cos(gap) * radius);
      const y = Math.round(Math.sin(gap) * radius * 0.42);
      const bright = i === lit || cast > 0.78;
      c.fillStyle = '#205785';
      c.fillRect(x - 1, y - 1, 3, 3);
      c.fillStyle = bright ? '#fff4a5' : '#81fff6';
      if (bright) {
        c.fillRect(x - 1, y - 1, 3, 3);
        c.fillRect(x - 2, y, 5, 1);
      } else {
        c.fillRect(x - 1, y, 3, 1);
      }
      c.fillRect(x, y - (bright ? 2 : 1), 1, bright ? 5 : 3);
      c.fillStyle = bright ? '#fffef2' : '#205785';
      c.fillRect(x, y, 1, 1);
    }
  } finally {
    c.restore();
  }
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
