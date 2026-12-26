import type { perceive } from '../perception/range';

// 只选择本步关注的目标，远处仍逐步推进漫游与计时。
export function attention(sight: ReturnType<typeof perceive>, aggroR: number) {
  return sight?.vulnerable && sight.distance < aggroR ? sight : null;
}

export function npcAttention(distance: number, wanders: boolean) {
  return distance < (wanders ? 26 : 48);
}
