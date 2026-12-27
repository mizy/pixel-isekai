import { VALLEY, WORLD, type Monster } from '../../data';
import type { ValleyWorld } from '../../world';
import type { DungeonState } from './rules';

export type AreaId = 'world' | 'dungeon' | typeof VALLEY.id;
export type ValleyVisit = {
  readonly data: ValleyWorld;
  readonly returnPos: Readonly<{ x: number; y: number }>;
  readonly monsters: readonly Monster[];
};
type Selection =
  | Readonly<{ id: 'world' }>
  | Readonly<{ id: 'dungeon'; dungeon: DungeonState }>
  | Readonly<{ id: typeof VALLEY.id; valley: ValleyVisit }>;

/** One selected area per session. Dungeon/valley data belong to the existing encounter owners.
 * No independent boolean, global selection, coordinates or scene effects are written here. */
export function createActiveArea() {
  const first = Object.freeze({ id: 'world' } as const);
  let current: Selection = first;
  function enterDungeon(dungeon: DungeonState): boolean {
    if (current.id !== 'world') return false;
    current = Object.freeze({ id: 'dungeon', dungeon });
    return true;
  }
  function enterValley(valley: ValleyVisit): boolean {
    if (current.id !== 'world') return false;
    current = Object.freeze({ id: VALLEY.id, valley });
    return true;
  }
  function leave(id: Exclude<AreaId, 'world'>): boolean {
    if (current.id !== id) return false;
    current = first;
    return true;
  }
  function reset() { current = first; }
  const id = (): AreaId => current.id;
  const dungeon = () => current.id === 'dungeon' ? current.dungeon : null;
  const valley = () => current.id === VALLEY.id ? current.valley : null;
  function bounds() {
    const dims = current.id === 'dungeon' ? current.dungeon.data
      : current.id === VALLEY.id ? current.valley.data.query : null;
    return Object.freeze({ width: dims?.width ?? WORLD, height: dims?.height ?? WORLD });
  }
  return Object.freeze({ id, dungeon, valley, bounds, enterDungeon, enterValley, leave, reset });
}
