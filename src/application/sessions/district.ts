import {residentVisible,onDuty} from '../../characters';
import type {StreetSave,StreetFact} from '../../saves';
import {createEntitySimulation,districtRoom,type EntityChange,type WorldEntity} from '../../world';
import {createResidentSystem} from '../simulation-steps/residents';
import {planCompanionGift} from '../simulation-steps/companions';
import {weaponStage,WEAPON_BY_ID} from '../../data';
import {swingImpact} from '../../combat';

type Point=Readonly<{x:number;y:number}>;
export const passage=Object.freeze({x:230,y:214});
export function atPassage(p:Point){return Math.hypot(p.x-passage.x,p.y-passage.y)<14;}

export function createDistrict(hour:number, saved?:StreetSave['visit']){
  const street=districtRoom('street')!;
  let disposed=false;
  let room=street,elapsed=0,clock=hour,delay=0,spent=false;
  const unit=(id:string,x:number,y:number,traits:WorldEntity['traits']):WorldEntity=>({id,x,y,space:'street',traits});
  const guard=unit('watch',111,394,{resident:true,mobile:true,vigilant:true,identity:'bain',companion:true,faceX:-1,faceY:0,sight:94,caution:0.1});
  const stock={...unit('pike',8,408,{weapon:'traveler_spear'}),links:{owner:'hall'}};
  const bow={...unit('bow',guard.x,guard.y,{weapon:'hunting_bow'}),links:{owner:'watch'}};
  const clerk='street/resident/clerk';
  const commuters=street.frame.rows.map(n=>n.id===clerk?{...n,traits:{...n.traits,sight:96,returnAt:22}}:n);
  const rows=[...commuters,guard,stock,bow,unit('hall',8,408,{}),unit('visitor',8,408,{player:true})];
  const decide=createResidentSystem(street,()=>clock,.1);
  let sim=createEntitySimulation({tick:0,rows});
  const loan=planCompanionGift(sim.read(),'hall','watch','pike',{
    families:['spear','bow'],preferred:'spear',level:5,mana:20,learned:['crescent','parry','dodge'],
  });
  if(loan)sim.step(sim.read(),loan.edits);
  const initial=sim.snapshot();
  const listeners=new Set<(fact:StreetFact)=>void>();
  function on(fn:(fact:StreetFact)=>void){
    if(disposed)throw Error('Disposed district');
    listeners.add(fn);return ()=>listeners.delete(fn);}
  function fire(kind:StreetFact){for(const fn of listeners)fn(kind);}
  function replace(tick:number,rows:readonly WorldEntity[]){
    if(disposed)throw Error("Disposed district");
    const next=createEntitySimulation({tick,rows});
    sim.dispose();sim=next;
  }
  if(saved&&saved.actors.every(a=>!street.circleBlocked(a.x,a.y,4))){
    const restored=initial.rows.map(n=>{
      if(n.id==='visitor'&&saved.visitor)return {...n,...saved.visitor};
      const a=saved.actors.find(a=>a.id===n.id);
      return a?{...n,x:a.x,y:a.y,traits:{...n.traits,...a.traits}}:n;
    });
    const slime=saved.actors.find(a=>a.id==='slime');
    if(slime)restored.push(unit('slime',slime.x,slime.y,{...slime.traits,threat:true}));
    replace(saved.tick,restored);
    ({delay,elapsed,spent}=saved);
  }
  function snapshot(){
    const f=sim.read();
    const actors=f.rows.filter(n=>n.traits.resident||n.traits.threat).map(({id,x,y,traits})=>({id,x,y,traits}));
    const {space,x,y}=f.get('visitor')!;
    return Object.freeze({tick:f.tick,actors:Object.freeze(actors.map(a=>Object.freeze(a))),
      visitor:Object.freeze({space,x,y}),delay,elapsed,spent});
  }
  function reset(){
    replace(initial.tick,initial.rows);
    elapsed=delay=0;spent=false;
  }
  function canAid(p:Point){
    const enemy=sim.read().get('slime');
    return room===street&&!!enemy&&residentVisible(p,enemy,street.circleBlocked,80);
  }
  function aid(p:Point){
    if(!canAid(p))return false;
    sim.step(sim.read(),[{remove:'slime'}]);
    delay=0;fire('aid');return true;
  }
  function advance(dt:number,p:Point,hour:number){
    if(![dt,p.x,p.y,hour].every(Number.isFinite)||dt<0||hour<0||hour>=24)throw RangeError('Invalid district step');
    clock=hour;
    let remaining=elapsed+dt;
    while(remaining>=.1){
      const frame=sim.read();
      const edits:EntityChange[]=[{id:'visitor',position:{space:room.id,x:p.x,y:p.y}}];
      const worker=frame.get(clerk)!;
      const spawn=!spent&&onDuty(hour,8,22)&&worker.x<130;
      if(spawn)edits.push({spawn:unit('slime',166,394,{threat:true,hp:30,age:0})});
      const target=frame.get('slime'),npc=frame.get('watch')!;
      let cooldown=Math.max(0,delay-.1);
      let result:StreetFact|undefined;
      if(target){
        const dx=npc.x-target.x,dy=npc.y-target.y,d=Math.hypot(dx,dy);
        const item=frame.get(npc.links?.equipped??'');
        const w=WEAPON_BY_ID.traveler_spear,stage=weaponStage(w,0);
        const hit=swingImpact(0,stage,w,9,1);
        const age=Number(target.traits.age??0)+1;
        const sees=npc.traits.witnessed&&npc.traits.alarmId===target.id&&npc.traits.activity!=='evade'
          &&residentVisible(npc,target,street.circleBlocked,hit.range);
        if(!cooldown&&sees&&item?.traits.weapon===w.id&&age>=24){
          const hp=Number(target.traits.hp)-hit.damage;
          edits.push(hp<=0?{remove:target.id}:{id:target.id,traits:{hp,age}});
          result=hp<=0?'clear':'strike';
          cooldown=stage.dur+.38;
        }else{
          const point=d>34&&residentVisible(target,npc,street.circleBlocked,96)?street.move(target,dx/d,dy/d,4):target;
          edits.push({id:target.id,position:{x:point.x,y:point.y,space:'street'},traits:{age}});
          if(age===60&&npc.traits.alarmId===target.id)result='help';
        }
      }
      const next=sim.step(frame,[...edits,...decide(frame)]);
      remaining-=.1;delay=cooldown;spent ||= spawn;
      const t=next.get(clerk)!.traits;
      const watch=next.get('watch')!.traits;
      if(watch.warnedBy===clerk&&!npc.traits.warnedBy){fire('alarm');fire('respond');}
      if(t.activity==='evade'&&worker.traits.activity!=='evade')fire('evade');
      if(result)fire(result);
      if(spent&&!target&&!spawn&&['commute','return'].includes(String(t.activity))&&
        worker.traits.activity!==t.activity)fire('resume');
    }
    elapsed=remaining;
  }
  function set(id:string){
    const next=id==='street'?street:districtRoom(id);
    if(!next)return false;
    room=next;
    return true;
  }
  function door(p:Point){
    if(room===street&&p.x<27&&Math.abs(p.y-408)<23)return {space:'hall',...passage,name:'返回公会'};
    const gate=room.destination(p);
    if(gate)return {...gate,name:gate.space==='street'?'返回山麓街':street.doors.find(d=>Math.hypot(d.x-p.x,d.y-p.y)<13)?.name??'进门'};
  }
  function view(){
    const frame=sim.read();
    return Object.freeze({id:room.id,doors:room.doors,label:room.label,attack:delay>.52,
      people:room===street?frame.select({resident:true}):Object.freeze([]),
      enemy:room===street?frame.get('slime'):undefined});
  }
  const data=Object.freeze({
    get width(){return room.width;},get height(){return room.height;},get entry(){return room.entry;},
    target:()=>null,isSolidAt:(x:number,y:number)=>room.circleBlocked(x,y,0),
    circleBlocked:(x:number,y:number,r:number)=>room.circleBlocked(x,y,r),
    moveWithCollision(p:{x:number;y:number},dx:number,dy:number,r:number){
      const point=room.move(p,dx,dy,r);
      p.x=point.x;p.y=point.y;
    },
  });
  return Object.freeze({advance,view,door,set,data,on,off:(fn:(fact:StreetFact)=>void)=>listeners.delete(fn),snapshot,reset,canAid,aid,dispose(){disposed=true;listeners.clear();sim.dispose();}});
}
