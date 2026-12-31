import { offset, type Position } from '../movement/step';

// Move away from the approaching opponent toward a visible, stationary stone.
// The action is chosen later from a fresh reach and ballistic check.
export function stoneRetreat(
  self: Position,
  foe: Position,
  stones: readonly (Position & { id: number })[],
  safe: (from: Position, to: Position) => boolean,
) {
  const danger = offset(self, foe);
  if (danger.distance < 28 || danger.distance > 108) return;
  let best = 0;
  let choice: Readonly<{ id: number; x: number; y: number }> | undefined;
  for (const stone of stones) {
    const path = offset(self, stone);
    const separation = offset(stone, foe).distance;
    if (
      path.distance < 16 ||
      path.distance > 64 ||
      separation < danger.distance + path.distance * 0.6 ||
      !safe(self, stone) ||
      !safe(stone, foe)
    )
      continue;
    const score = separation - danger.distance - path.distance * 0.35;
    if (score > best || (score === best && choice && stone.id < choice.id)) {
      best = score;
      choice = Object.freeze({ id: stone.id, x: stone.x, y: stone.y });
    }
  }
  return choice;
}
