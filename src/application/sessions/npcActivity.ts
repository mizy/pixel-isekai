import {advanceLife,ambientLine} from './residentLife';
import { createResidentSense } from './residentSense';
import { sessionPort } from './ports';
import { createActivitySchedule, isGardener } from '../../characters';
import { ST, townWeather, townRoutes, type Interactable } from '../../data';
import type { PlayState } from './state';
import { protectsStarterBridge } from './pages';

export const npcActivityPort = sessionPort(
  ['entities','monsters','simTick','input','areas','mode','interact','sceneGeneration','life','speech','garden', 'addToast', 'day','pages','capturedStrongholds','hours','quest','flags', 'world', 'player', 'npcs', 'residents', 'rng', 'interactables'],
  [],
);

export function createNpcActivity(
  session: ReturnType<typeof npcActivityPort>,
) {
  type Offer=Readonly<Interactable>;
  type Choice={target:Interactable;scene:number;epoch:number};
  let offers=new WeakMap<Offer,Choice>();
  const epoch=()=>session.input.cancelEpoch?.('e')??0;
  function candidates(visit:(it:Interactable,distance:number)=>void) {
    const p=session.player;
    for(const it of session.interactables){
      if(it.kind==='herb'&&!it.herbActive)continue;
      const d=Math.hypot(it.x-p.x,it.y-p.y);
      if(d<=it.r+4)visit(it,d);
    }
    const page=session.pages.nearest(p,session.capturedStrongholds().length,session.day,session.hours,
      protectsStarterBridge(session.quest.stage,session.flags.firstKill));
    if(page?.id==='page_bridge'&&session.quest.stage<ST.DUNGEON_DOOR&&!session.pages.has('learn_bridge'))return;
    if(page)visit(page,Math.hypot(page.x-p.x,page.y-p.y));
  }
  function nearbyInteractions():readonly Offer[]{
    offers=new WeakMap();
    const options:{offer:Offer;distance:number}[]=[];
    if(session.mode==='play'&&session.areas.id()==='world')candidates((target,distance)=>{
      const offer=Object.freeze({...target});
      offers.set(offer,{target,scene:session.sceneGeneration(),epoch:epoch()});
      options.push({offer,distance});
    });
    return Object.freeze(options.sort((a,b)=>a.distance-b.distance).map(o=>o.offer));
  }
  function selectInteraction(offer:Offer):boolean{
    const entry=offers.get(offer);
    if(!entry)return false;
    offers=new WeakMap();
    if(entry.epoch!==epoch()||entry.scene!==session.sceneGeneration()||session.mode!=='play'||session.areas.id()!=='world')return false;
    let valid=false;
    candidates(it=>{
      if((it===entry.target||it.id.startsWith('page_'))&&it.id===offer.id&&it.label===offer.label)valid=true;
    });
    if(!valid)return false;
    session.interact(entry.target);
    return true;
  }
  function findInteractable():Interactable|null{
    let best:Interactable|null=null;
    let distance=Infinity;
    candidates((target,d)=>{if(d<distance){distance=d;best=target}});
    return best;
  }

  const navigation = {
    routes: townRoutes,
    sample: () => session.rng.behavior(),
    blocked: (fromX: number, fromY: number, x: number, y: number, radius: number) =>
      session.world.circleBlocked(x, y, radius) || !session.world.navigation.reachable(fromX, fromY, x, y),
    move: (point: { x: number; y: number }, dx: number, dy: number, radius: number) =>
      session.world.moveWithCollision(point, dx, dy, radius),
  };

  const sense=createResidentSense(session);
  const schedule = createActivitySchedule();
  let objects: readonly Interactable[] | undefined;
  let plants: Interactable[]=[];
  let nextChat=0;
  function updateNpcs(elapsed: number): void {
    if (!Number.isFinite(elapsed) || elapsed < 0) return;
    const { rain } = townWeather(session.hours);
    if(objects!==session.interactables) {
      objects=session.interactables;
      plants=objects.filter(it=>it.kind==='herb');
      nextChat=0;
    }
    nextChat-=elapsed;
    sense.observe(elapsed);
    advanceLife(session,sense,elapsed);
    for (const n of session.npcs) {
      const intent=sense.read(n)?.chosen;
      const emergency=intent && intent.action!=='routine' && intent.action!=='attend';
      const activity=session.life?.action(n.id);
      if(!emergency&&(activity==='rest'||activity==='eat'||activity==='chat')&&!n.customClip){
        session.residents.advance(n,session.player,elapsed,session.hours,navigation,
          {action:'wait',score:0,reason:'',target:session.life.partner(n.id)});
        continue;
      }
      if(!emergency&&session.speech&&!n.customClip){
        const distance=Math.hypot(n.x-session.player.x,n.y-session.player.y);
        if(distance>38&&distance<260)ambientLine(session,n.id);
      }
      if(isGardener(n.id) && plants.length && !emergency) {
        session.garden.step(n.id,n,session.player,session.hours,plants,session.world.circleBlocked,elapsed,
          target=>session.residents.gardenWalk(n,target,elapsed,navigation.move));
        if(nextChat<=0) {
          const other=session.npcs.find(o=>o.id!==n.id && isGardener(o.id));
          let message:string|undefined;
          const line=other && session.garden.exchange(n,other,session.world.circleBlocked,()=>{
            message=session.speech?.pick(n.id,'witness',session.life?.profile(n.id))?.text;
            return message;
          });
          if(message)session.speech?.say(n.id,message);
          if(line && Math.hypot(n.x-session.player.x,n.y-session.player.y)<150) session.addToast(line);
        }
        continue;
      }
      // A walker can choose a new destination and consume behavior RNG this tick.
      const dt = schedule(n, session.player, elapsed, !!(emergency || n.wander || n.customClip || n.animT || n.hurtT || n.flashT));
      if (dt === null) continue;
      session.residents.advance(n, session.player, dt, rain ? (n.id === "pip" ? 20 : 10) : session.hours, navigation, intent);
    }
    if(nextChat<=0) nextChat=1;
  }

  function pickNpcTarget(n: PlayState['npcs'][number]): void {
    session.residents.pick(n, session.hours, navigation);
  }
  return {
    nearbyInteractions,selectInteraction,findInteractable,
    updateNpcs,
    pickNpcTarget,
  };
}
