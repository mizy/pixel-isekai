import { offset, type Position } from '../../movement/step';

export type PlayerSight = Position & Readonly<{ invulnT: number }>;

export function perceive(actor: Position, player: PlayerSight | null) {
  return player && { ...offset(actor, player), vulnerable: player.invulnT < 1.5 };
}
