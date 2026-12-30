import type { Monster } from '../../data';
const names = Object.freeze({blade:'残墨之刃 · 延迟斩',cloak:'萤火斗篷 · 夜光',brush:'临摹残页 · 临摹反击',
  ring:'回忆指环 · 濒死回溯',staff:'星辉法杖 · 火球三分'});
type Relic = keyof typeof names;

export function createRelics(has:(id:string)=>boolean,record:(id:string)=>void){
  let pending:{target:Readonly<Monster>;damage:number;left:number;name:string;stun:number;kb:number}|undefined;
  let blade=0,brush=0,staff=0,ring=0;
  // Each swing, including every arrow it creates, sees the same set.
  function equipped(){
    const blade=has('blade'),brush=has('brush');
    return Object.freeze({blade,brush,bonus:blade&&brush?2:0});
  }
  let attacks=new WeakMap<object,ReturnType<typeof equipped>>();
  function capture(action:object){
    if(!attacks.has(action)) attacks.set(action,equipped());
  }
  const atRelease=(action?:object)=>(action && attacks.get(action)) ?? equipped();
  function clear(){pending=undefined;attacks=new WeakMap();}
  function reset(seconds=0){clear();blade=brush=staff=0;ring=seconds;}
  function award(id:Relic){
    if(has(id))return;
    record(id);
    return names[id];
  }
  function drop(elite:boolean,roll:()=>number){
    if(elite&&!has('ring'))return award('ring');
    const next=(['blade','cloak','brush','staff'] as const).find(id=>!has(id));
    if(!next)return;
    if(!elite&&roll()>0.14)return;
    return award(next);
  }
  function tick(dt:number){
    blade-=dt;brush-=dt;staff-=dt;ring-=dt;
    if(pending && (pending.left-=dt)<=0){
      const hit=pending;
      pending=undefined;
      if(!hit.target.dead)return hit;
    }
  }
  function queue(target:Readonly<Monster>,damage:number,copy=false,action?:object){
    if(pending||target.dead||!Number.isFinite(damage)||damage<=0)return;
    if(copy){
      if(!has('brush')||brush>0)return;
      brush=8;
    }else{
      if(!atRelease(action).blade||blade>0)return;
      blade=1.6;
    }
    const bounce=copy&&target.kind==='slime';
    pending={target,stun:copy&&!bounce?0.45:0,kb:bounce?20:4,damage:Math.max(1,Math.round(damage*(copy?0.75:0.36))),
      left:0.38,name:copy?(bounce?'临摹 · 弹跳击退':'临摹 · 震击眩晕'):'残墨斩'};
  }
  function rescue(){
    if(!has('ring')||ring>0)return false;
    ring=90;
    return true;
  }
  const canSplit=()=>has('staff')&&staff<=0;
  function split(){
    if(!canSplit())return false;
    staff=5;
    return true;
  }
  const setBonus=(action?:object)=>atRelease(action).bonus;
  return Object.freeze({ringTime:()=>Math.max(0,ring),award,drop,tick,clear,reset,queue,rescue,split,
    canSplit,capture,setBonus,setProgress:equipped,
    list:()=>Object.entries(names).filter(([id])=>has(id)).map(([,name])=>name)});
}
