import {sideRoute,type SideRoute} from './steps';
import routes from './chapter-one.json';

export function errandSource(id:string) {
  return Object.hasOwn(routes,id) ? structuredClone(routes[id as keyof typeof routes]) : undefined;
}
const chains=Object.entries(routes).map(([id,route])=>({id,owner:route.steps[0].actor,route:sideRoute(route as unknown as SideRoute)}));
export type Errands=Readonly<Record<string,string>>;
type Progress={stage:number;errands?:Errands};
export function readErrands(raw:unknown,stage:number){
  const values:Record<string,string>={};
  if(raw&&typeof raw==='object')for(const {route,id} of chains){
    const value=(raw as Errands)[id];
    if(stage>=route.minStage&&typeof value==='string'&&value!==route.start){
      try{values[id]=route.step(value).id}catch{continue}
    }
  }
  return Object.keys(values).length?{errands:Object.freeze(values)}:{};
}
export function chapterTasks(state:Progress){
  function prepare(id:string,event:string){
    const route=chains.find(c=>c.id===id)?.route;
    if(!route)return;
    const before=state.errands;
    const move=route.advance(before?.[id]??route.start,event,state.stage);
    if(!move.accepted)return;
    const next=Object.freeze({...before,[id]:move.id});
    const valid=()=>state.errands===before&&state.stage>=route.minStage;
    return {text:route.step(move.id).text,valid,apply(){
      if(!valid())throw Error('委托已更新');
      state.errands=next;
    },rollback(){
      if(state.errands===next){if(before)state.errands=before;else delete state.errands}
    }};
  }
  function event(id:string,key:string){
    const change=prepare(id,key);
    change?.apply();
    return change?.text;
  }
  function talk(actor:string){
    for(const {id,route,owner} of chains){
      if(state.stage<route.minStage)continue;
      const step=route.step(state.errands?.[id]??route.start);
      if(step.complete)continue;
      const key=actor===owner?['accept','handover_3','return_clasp','report','revisit'].find(k=>step.next[k]):
        id==='tavern_lost_item'&&step.next['ask_'+actor]?'ask_'+actor:undefined;
      if(key)return {id,key,text:step.text,change:prepare(id,key)!};
    }
  }
  return Object.freeze({event,talk});
}
