import {createEntitySimulation,districtRoom,type EntityChange,type WorldEntity} from '../../world';
import {createResidentSystem} from '../simulation-steps/residents';
import {planCompanionGift} from '../simulation-steps/companions';
import {weaponStage,WEAPON_BY_ID} from '../../data';
import {swingImpact} from '../../combat';

type Point=Readonly<{x:number;y:number}>;
export const passage=Object.freeze({x:230,y:214});
export function atPassage(p:Point){return Math.hypot(p.x-passage.x,p.y-passage.y)<14;}

export function createDistrict(hour:number){
  const street=districtRoom('street')!;
  let room=street,elapsed=0,clock=hour,delay=0,spent=false;
  const unit=(id:string,x:number,y:number,traits:WorldEntity['traits']):WorldEntity=>({id,x,y,space:'street',traits});
  const guard=unit('watch',117,402,{resident:true,mobile:true,vigilant:true,identity:'bain',companion:true,sight:94,caution:0.1});
  const stock={...unit('pike',8,408,{weapon:'traveler_spear'}),links:{owner:'hall'}};
  const bow={...unit('bow',guard.x,guard.y,{weapon:'hunting_bow'}),links:{owner:'watch'}};
  const rows=[...street.frame.rows,guard,stock,bow,unit('hall',8,408,{}),unit('visitor',8,408,{player:true})];
  const sim=createEntitySimulation({tick:0,rows},[createResidentSystem(street,()=>clock,.1)]);
  const loan=planCompanionGift(sim.read(),'hall','watch','pike',{
    families:['spear','bow'],preferred:'spear',level:5,mana:20,learned:['crescent','parry','dodge'],
  });
  if(loan)sim.step(sim.read(),loan.edits);
  function advance(dt:number,p:Point,hour:number){
    clock=hour;
    elapsed+=dt;
    while(elapsed>=.1){
      elapsed-=.1;
      delay=Math.max(0,delay-.1);
      const frame=sim.read();
      const edits:EntityChange[]=[{id:'visitor',position:{space:room.id,x:p.x,y:p.y}}];
      if(!spent&&room===street&&p.x>42){
        spent=true;
        edits.push({spawn:unit('slime',170,402,{threat:true,hp:30})});
      }
      const target=frame.get('slime'),npc=frame.get('watch')!;
      if(target){
        const dx=npc.x-target.x,dy=npc.y-target.y,d=Math.hypot(dx,dy);
        const item=frame.get(npc.links?.equipped??'');
        const w=WEAPON_BY_ID.traveler_spear,stage=weaponStage(w,0);
        const hit=swingImpact(0,stage,w,9,1);
        const sees=npc.traits.alarmId===target.id&&npc.traits.activity!=='evade';
        if(!delay&&sees&&item?.traits.weapon===w.id&&d<=hit.range){
          const hp=Number(target.traits.hp)-hit.damage;
          edits.push(hp<=0?{remove:target.id}:{id:target.id,traits:{hp}});
          delay=stage.dur+.38;
        }else if(d>34){
          const point=street.move(target,dx/d,dy/d,4);
          edits.push({id:target.id,position:{...point,space:'street'}});
        }
      }
      sim.step(frame,edits);
    }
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
  return Object.freeze({advance,view,door,set,data,dispose:sim.dispose});
}
