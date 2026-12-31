import { guildScene } from './guild';
import { stageArrival } from './arrivalStage';
import type { Input } from '../../input';
import type { World } from '../../world';
import type { Dir } from '../../data';
import { ACTION_SAMPLING, H } from '../../data';
import { arrivalLine, paintArrival } from './arrivalPainting';

import type { ArrivalState, ArrivalCheckpoint } from './arrivalState';
const start = Object.freeze({fall:0,bridge:36,after:36,escort:57,guild:guildScene.start});
const route = Object.freeze([[2568,2544],[2530,2504],[2472,2491.2]]);
const facing = (x:number,y:number):Dir => Math.abs(x)>Math.abs(y)?x<0?'left':'right':y<0?'up':'down';

export function createArrival(world: World, checkpoint:ArrivalCheckpoint='fall'){
  const s:ArrivalState={
    checkpoint,t:start[checkpoint],hold:0,confirm:0,
    hero:{sprint:false,stride:0,x:2568,y:2595,dir:'up',moving:false},
    mira:{x:2568,y:2576,dir:'up',moving:false},
  };
  let step=0, follow=false;
  function move(dt:number,input:Input,tap:boolean){
    const {hero:h,mira:m}=s;
    const axis={...input.axis()};
    const key=(a:string,b:string)=>Number(input.isDown(a)||input.isDown(b));
    axis.x+=key('d','arrowright')-key('a','arrowleft');
    axis.y+=key('s','arrowdown')-key('w','arrowup');
    axis.mag=Math.hypot(axis.x,axis.y);
    axis.x/=Math.max(1,axis.mag);axis.y/=Math.max(1,axis.mag);
    if(tap)follow=true;
    if(axis.mag)follow=false;
    const gap=Math.hypot(m.x-h.x,m.y-h.y);
    const dx=follow?(m.x-h.x)/Math.max(1,gap):axis.x;
    const dy=follow?(m.y-h.y)/Math.max(1,gap):axis.y;
    h.moving=follow?gap>17:axis.mag>0;
    h.sprint=h.moving&&(follow||!input.isDown('shift'));
    if(h.moving){
      h.dir=facing(dx,dy);
      const ox=h.x,oy=h.y,speed=h.sprint?55:24;
      const x=h.x+dx*dt*speed,y=h.y+dy*dt*speed;
      if(x>=2440&&x<=2610&&!world.circleBlocked(x,h.y,5))h.x=x;
      if(y>=2470&&y<=2620&&!world.circleBlocked(h.x,y,5))h.y=y;
      const distance=Math.hypot(h.x-ox,h.y-oy);
      h.moving=distance>0;
      h.stride+=distance/(h.sprint?ACTION_SAMPLING.runCycle:ACTION_SAMPLING.walkCycle);
    }
    m.moving=gap<52&&step<route.length;
    if(m.moving){
      const [x,y]=route[step],d=Math.hypot(x-m.x,y-m.y);
      m.dir=facing(x-m.x,y-m.y);
      const k=Math.min(1,39*dt/Math.max(.001,d));
      m.x+=(x-m.x)*k;m.y+=(y-m.y)*k;
      if(k===1)step++;
    }else m.dir=facing(h.x-m.x,h.y-m.y);
    return step===route.length&&gap<24;
  }
  function update(dt:number,input:Input,height:number){
    const tap=input.takeClick();
    const y=tap?tap.y+(height-H)/2:0;
    const skipTap=tap&&tap.x>=376&&y>=0&&y<=36;
    const accept=input.wasPressed('e')||input.wasPressed('enter')||input.wasPressed('space');
    s.hold=input.isDown('escape')?s.hold+dt:0;
    s.confirm=Math.max(0,s.confirm-dt);
    const skip=s.hold>=1||(skipTap&&s.confirm>0);
    if(skipTap)s.confirm=2;
    if(skip){s.hold=0;s.confirm=0}
    const prev=s.t;
    switch(s.checkpoint){
      case 'fall':
        s.t=skip?36:Math.min(36,s.t+dt);
        if(s.t===36){s.checkpoint='bridge';return 'save'}
        if(prev<.7&&s.t>=.7)return 'arrival';
        if(prev<2.9&&s.t>=2.9)return 'land';
        if(prev<26&&s.t>=26)return 'scroll';
        if(prev<32&&s.t>=32)return 'pickup';
        break;
      case 'bridge':
        if(accept||(tap&&tap.x>=112&&tap.x<=368&&y>=height-65&&y<=height-10))return 'paint';
        break;
      case 'after':
        s.t=skip?57:Math.min(57,s.t+dt);
        if(s.t===57){s.checkpoint='escort';return 'save'}
        if(prev<38&&s.t>=38)return 'quest';
        break;
      case 'escort':
        s.t+=dt;
        if(move(dt,input,!!tap||accept)){s.checkpoint='guild';s.t=guildScene.start;return 'save'}
        break;
      case 'guild':
        s.t+=dt;
        if(s.t>=guildScene.end||skip)return 'finish';
        if(prev<79.3&&s.t>=79.3)return 'stomach';
    }
  }
  return {state:s,update,stage:()=>stageArrival(s),...paintArrival(s),
    caption:()=>arrivalLine(s.checkpoint==='escort'?57:s.t)};
}
