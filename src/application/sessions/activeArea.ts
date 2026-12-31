import { VALLEY, WORLD, type Monster, type InteriorId } from '../../data';
import type { AtelierRoom, AtelierPreparedArt, createInteriorRoom, ValleyWorld } from '../../world';
import type { DungeonState } from './rules';

type InnVisit=Readonly<{district?:ReturnType<typeof import('./district').createDistrict>;id:InteriorId;data:ReturnType<typeof createInteriorRoom>;returnPos:Readonly<{x:number;y:number}>}>;
export type AreaId = InteriorId | 'world' | 'dungeon' | typeof VALLEY.id;
export type ValleyVisit = {
  readonly data: ValleyWorld;
  readonly studio?:Readonly<{room:AtelierRoom;art:AtelierPreparedArt;paper?:ReturnType<typeof import('./paperExit').createPaperExit>;dispose:()=>void}>;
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
  function changeRoom(data:InnVisit['data'], district?:InnVisit['district']){
    if(!('inn' in current))return;
    const {id,inn}=current;
    if(inn.district!==district)inn.district?.dispose();
    current=Object.freeze({id,inn:Object.freeze({...inn,data,district})});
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
  function changeStudio(visit:ValleyVisit,studio:ValleyVisit['studio']){
    if(valley()!==visit)return false;
    current=Object.freeze({id:VALLEY.id,valley:Object.freeze({...visit,studio,monsters:Object.freeze([])})});
    visit.studio?.dispose();
    return true;
  }
  function enrollValleyMonster(visit:ValleyVisit,monster:Monster):boolean{
    if(current.id!==VALLEY.id||current.valley!==visit||visit.monsters.some(m=>m.kind===monster.kind && m.fieldBoss===monster.fieldBoss))return false;
    current=Object.freeze({id:VALLEY.id,valley:Object.freeze({...visit,monsters:Object.freeze([...visit.monsters,monster])})});
    return true;
  }
  function leaveKnight(visit:ValleyVisit, knight:Monster):boolean {
    if(current.id!==VALLEY.id||current.valley!==visit||knight.fieldBoss!=='broken_thread_knight'||
      !visit.monsters.includes(knight))return false;
    const monsters=Object.freeze(visit.monsters.filter(m=>m!==knight));
    current=Object.freeze({id:VALLEY.id,valley:Object.freeze({...visit,monsters})});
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
    if('inn' in previous)previous.inn.district?.dispose();
    current = first;
    if (previous.id === VALLEY.id) previous.valley.studio?.dispose();
    if (previous.id === VALLEY.id) previous.valley.data.surface?.disposeTerrain();
  }
  const id = (): AreaId => current.id;
  const dungeon = () => current.id === 'dungeon' ? current.dungeon : null;
  const valley = () => current.id === VALLEY.id ? current.valley : null;
  function bounds() {
    const dims = 'inn' in current ? current.inn.data : current.id === 'dungeon' ? current.dungeon.data
      : current.id === VALLEY.id ? current.valley.studio?.room ?? current.valley.data.query : null;
    return Object.freeze({ width: dims?.width ?? WORLD, height: dims?.height ?? WORLD });
  }
  return Object.freeze({ id, inn, changeRoom, enterInn, dungeon, valley, bounds, changeStudio, enterDungeon, enterValley, leaveKnight, enrollValleyMonster, canRestoreValleyBridge, restoreValleyBridge, leave, reset });
}
