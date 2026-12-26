import { YIELD_AMOUNT, YIELD_INTERVAL_HOURS } from '../../data';

type Holding = Readonly<{ captured: boolean; anchorLevel: number; nextYieldAbs: number }>;

/** One settlement per due interval. Re-entering the game never banks offline time. */
export function strongholdIncome(holding: Holding, now: number) {
  const { captured, anchorLevel, nextYieldAbs } = holding;
  if (!captured || !Number.isFinite(now) || now < 0 || !Number.isFinite(nextYieldAbs)) return null;
  if (nextYieldAbs > now || (anchorLevel !== 1 && anchorLevel !== 2)) return null;
  const reward = nextYieldAbs > 0 ? Object.freeze({ ...YIELD_AMOUNT[anchorLevel] }) : null;
  return Object.freeze({ nextYieldAbs: now + YIELD_INTERVAL_HOURS, reward });
}
