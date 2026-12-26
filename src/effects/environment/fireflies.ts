import { FIREFLIES as fx } from '../../data';
import type { NightEnvironmentView } from './night';

const gold = fx.gold.join(',');
const mint = fx.mint.join(',');

export function fireflyCount(view: Pick<NightEnvironmentView, 'night' | 'firstPageFinalized'>) {
  return view.night > fx.threshold ? (view.firstPageFinalized ? fx.finalizedCount : fx.count) : 0;
}

// 萤火虫：夜里从森林/草地飘出，只读取夜间系数与视口，不改写调用方绘制状态。
export function paintNightFireflies(
  ctx: CanvasRenderingContext2D,
  view: NightEnvironmentView,
): void {
  const count = fireflyCount(view);
  if (!count) return;
  ctx.save();
  try {
    ctx.globalCompositeOperation = 'lighter';
    const { night, time, viewW, viewH } = view;
    for (let i = 0; i < count; i++) {
      const sp = fx.speed + (i % fx.speedGroups) * fx.speedStep;
      const x = (Math.sin(i * fx.xPhase + time * sp) * 0.5 + 0.5) * viewW;
      const y = (Math.cos(i * fx.yPhase + time * sp * fx.yRate) * 0.5 + 0.5) * viewH;
      const a = night * (fx.alpha + fx.pulse * Math.abs(Math.sin(time * fx.frequency + i * fx.pulsePhase)));
      const color = i % fx.goldEvery === 0 ? gold : mint;
      const side = i % fx.largeEvery === 0 ? 2 : 1;
      ctx.fillStyle = `rgba(${color},${a.toFixed(2)})`;
      ctx.fillRect(Math.round(x), Math.round(y), side, side);
    }
  } finally {
    ctx.restore();
  }
}
