import { VALLEY, WORLD, type Monster, type InteriorId } from '../../data';
import type { createInteriorRoom, ValleyWorld } from '../../world';
import type { DungeonState } from './rules';

type InnVisit=Readonly<{id:InteriorId;data:ReturnType<typeof createInteriorRoom>;returnPos:Readonly<{x:number;y:number}>}>;
export type AreaId = InteriorId | 'world' | 'dungeon' | typeof VALLEY.id;
export type ValleyVisit = {
  readonly data: ValleyWorld;
  readonly returnPos: Readonly<{ x: number; y: number }>;
  readonly monsters: readonly Monster[];
};
type Selection =
  | Readonly<{id:InteriorId;inn:InnVisit}>
  | Readonly<{ id: 'world' }>
  | Readonly<{ id: 'dungeon'; dungeon: DungeonState }>
  | Readonly<{ id: typeof VALLEY.id; valley: ValleyVisit }>;

/** One selected area per session. Dungeon/valley data belong to the existing encounter owners.
 * No independent boolean, global selection, coordinates or scene effects are written here. */
export function createActiveArea() {
  const first = Object.freeze({ id: 'world' } as const);
  let current: Selection = first;
  const inn=()=>'inn' in current?current.inn:null;
  function enterInn(visit:Omit<InnVisit,'id'>,id:InteriorId='moon-deer-tavern') {
    if(current.id!=='world')return false;
    current=Object.freeze({id,inn:Object.freeze({...visit,id})});
    return true;
  }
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
  function enrollValleyMonster(visit:ValleyVisit,monster:Monster):boolean{
    if(current.id!==VALLEY.id||current.valley!==visit||visit.monsters.some(m=>m.kind===monster.kind))return false;
    current=Object.freeze({id:VALLEY.id,valley:Object.freeze({...visit,monsters:Object.freeze([...visit.monsters,monster])})});
    return true;
  }
  /** Same-region terrain revision, not a new encounter or scene lifetime. */
  function canRestoreValleyBridge(visit:ValleyVisit,data:ValleyWorld):boolean {
    return current.id===VALLEY.id && current.valley===visit && !visit.data.query.bridgeRestored &&
      data.query.bridgeRestored && data.query.id===visit.data.query.id &&
      data.query.width===visit.data.query.width && data.query.height===visit.data.query.height;
  }
  function restoreValleyBridge(visit:ValleyVisit,data:ValleyWorld):boolean {
    if(!canRestoreValleyBridge(visit,data))return false;
    current = Object.freeze({id: VALLEY.id, valley: Object.freeze({...visit, data})});
    visit.data.surface.disposeTerrain();
    return true;
  }
  function leave(id: Exclude<AreaId, 'world'>): boolean {
    if (current.id !== id) return false;
    reset();
    return true;
  }
  function reset() {
    const previous = current;
    current = first;
    if (previous.id === VALLEY.id) previous.valley.data.surface?.disposeTerrain();
  }
  const id = (): AreaId => current.id;
  const dungeon = () => current.id === 'dungeon' ? current.dungeon : null;
  const valley = () => current.id === VALLEY.id ? current.valley : null;
  function bounds() {
    const dims = 'inn' in current ? current.inn.data : current.id === 'dungeon' ? current.dungeon.data
      : current.id === VALLEY.id ? current.valley.data.query : null;
    return Object.freeze({ width: dims?.width ?? WORLD, height: dims?.height ?? WORLD });
  }
  return Object.freeze({ id, inn, enterInn, dungeon, valley, bounds, enterDungeon, enterValley, enrollValleyMonster, canRestoreValleyBridge, restoreValleyBridge, leave, reset });
}
