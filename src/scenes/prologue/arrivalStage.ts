import { guildGesture } from './guild';
import type { Dir } from '../../data';
import type { FramePose } from '../../animation';
import type { SceneSnapshot } from '../overworld/snapshot';
import type { ArrivalState } from './arrivalState';

export const unit=(v:number)=>Math.max(0,Math.min(1,v));
export const ease=(v:number)=>unit(v)**2*(3-2*unit(v));
const pan=Object.freeze([
  [0,2568,2560],[3,2568,2602],[20,2568,2602],[21.8,2488,2620],
  [23,2418,2585],[25,2432,2400],[26,2432,2400],[27,2568,2568],
  [31,2568,2568],[34,2568,2579],[57,2568,2577],
]);
function focus(t:number){
  const i=pan.findIndex(k=>k[0]>t);
  if(i<1)return pan[pan.length-1];
  const a=pan[i-1],b=pan[i];
  return a.map((v,j)=>v+(b[j]-v)*ease((t-a[0])/(b[0]-a[0])));
}

export function stageArrival(s:ArrivalState){
  const escort=s.checkpoint==='escort',guild=s.checkpoint==='guild';
  const t=escort?57:s.t,clock=s.t;
  const walk=ease((t-32)/2),back=ease((t-38)/.6);
  const fall=unit((t-1.84)/1.04);
  const hx=guild?2489:escort?s.hero.x:2568-3*(1-walk);
  const hy=guild?2502:escort?s.hero.y:2616-27*walk+6*back-110*(1-fall**2);
  const [,cx,cy]=guild?[0,hx,hy]:escort?[0,hx,hy-18]:focus(t);
  const shake=unit(1-(t-2.9)*2)*Number(t>=2.9);
  const camera={x:cx-240+shake*3*Math.sin(t*68),y:cy-135+shake*3*Math.cos(t*71)};
  const pose:FramePose={
    dir:guild?(t>=115.6&&t<119.7?'right':t>=125.8?'down':'left'):escort?s.hero.dir:t>31?'up':t>12?'left':t<8.65?'right':'down',
    moving:escort?s.hero.moving:walk>0&&walk<1||back>0&&back<1,
    time:clock,phase:0,stride:escort?s.hero.stride:clock*10,sprint:escort&&s.hero.sprint,
    customClip:guild?guildGesture(t):t<8.65?{id:'arrival',seconds:Math.max(0,t-1.84)}:undefined,
    cast:t>=8.8&&t<11.6?.45:t>=35&&t<38.4?.35+.6*ease((t-36)/2):undefined,
  };
  function project(base:SceneSnapshot):SceneSnapshot {
    const run=ease((t-3)/2.8),near=ease((t-32)/2),away=ease((t-54)/4);
    const actors=base.actors.flatMap(actor=>{
      if(actor.kind==='player')return t<1.84?[]:[Object.freeze({...actor,x:hx,y:hy,facing:pose.dir})];
      if(actor.kind!=='npc')return [actor];
      if(guild)return actor.id==='npc:mira'&&t<125.8?[Object.freeze({...actor,facing:'right' as const})]:[actor];
      function move(x:number,y:number,facing:Dir,moving:boolean,returning=0){
        const animation=Object.freeze({...actor.animation,moving,animT:clock*10});
        return [Object.freeze({...actor,x:x+(actor.x-x)*returning,y:y+(actor.y-y)*returning,facing,animation})];
      }
      switch(actor.id){
        case 'npc:mira':{
          if(escort)return move(s.mira.x,s.mira.y,s.mira.dir,s.mira.moving);
          const arrive=ease((t-43)/5),leave=ease(t-56);
          return move(2472+96*arrive,2491+88*arrive-3*leave,leave?'up':'down',arrive>0&&arrive<1||leave>0);
        }
        case 'npc:bain':return move(2568-25*run,2512+100*run-22*near,away?'up':run===1?'right':'down',
          run>0&&run<1||near>0&&near<1||away>0,escort?ease((clock-54)/4):away);
        case 'npc:lily':return move(2600+9*ease((t-2.9)/.55),2610-13*near,away?'right':'left',
          away>0||t>2.9&&t<3.45,escort?ease((clock-54)/4):away);
        case 'npc:balo':return move(2610,2548+19*ease((t-4)/3),'down',t>4&&t<7||away>0,escort?ease((clock-54)/4):away);
        default:return [actor];
      }
    });
    return Object.freeze({...base,time:clock,motionTime:clock,actors:Object.freeze(actors)});
  }
  return {camera,pose,project,hx,hy,t,clock,escort,stroke:Math.round(ease((t-36.55)/1.65)*32)/32};
}
