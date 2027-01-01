import type {Dir} from '../../data';
import type {SceneActorSnapshot,SceneSnapshot} from '../overworld/snapshot';
import type {creditAt} from './creditStory';
import type {FramePose} from '../../animation';
type Frame=ReturnType<typeof creditAt>;
// Only the presentation snapshot changes. No NPC schedule or collision data is written.
const ease=(x:number)=>{const v=Math.min(1,Math.max(0,x));return v*v*(3-2*v)};
export function daylight({shot,elapsed}:Frame){
  if(shot==='wait')return 14+6*ease((elapsed-10)/4.6);
  if(shot==='lamps')return 20;
  return 12.5;
}
export function streetStage({shot,elapsed:e,t}:Frame){
  const fall=Math.min(1,Math.max(0,(t-1.84)/1.04));
  const pose:{-readonly [K in keyof FramePose]:FramePose[K]}={dir:t<8.65?'right':'left',time:t,phase:0,stride:0,moving:false,
    customClip:t<8.65?{id:'arrival',seconds:Math.max(0,t-1.84)}:undefined};
  const crossing=shot==='recognize',near=shot==='fountain';
  const walk=near?1:crossing?ease((e-4.4)/7):0;
  const x=2565-75*walk,y=2616-12*walk-110*(1-fall**2);
  const shake=t<2.9?0:Math.max(0,1-(t-2.9)*2);
  const camera={x:x-240+18*walk+shake*3*Math.sin(t*68),
    y:2560+60*ease(t/3)-135-12*walk+shake*3*Math.cos(t*71)};
  if(shot==='pockets'&&e<2.72)pose.customClip={id:'pockets',seconds:e};
  if(shot==='seam'){
    pose.dir=e<4?'up':e<8?'right':'left';
    if(e<1.8)pose.customClip={id:'recoil',seconds:e};
    if(e>=4&&e<6.4)pose.customClip={id:'lower',seconds:e-4};
  }
  if(crossing){
    pose.dir='left';pose.moving=walk>0&&walk<1;pose.stride=walk*32;
  }
  if(near){
    pose.dir=e<4.4?'down':'right';
    if(e<2.4)pose.customClip={id:'lower',seconds:e};
    if(e>=11.6&&e<13.6)pose.customClip={id:'recoil',seconds:e-11.6};
  }
  if(['meet','wait','lamps'].includes(shot))pose.dir=shot==='wait'&&e>9?'up':'right';
  if(shot==='witness'||shot==='register')pose.dir='down';
  function project(base:SceneSnapshot){
    const visitors=['meet','recognize','fountain','witness','register','wait','lamps'];
    const actors=base.actors.filter(a=>{
      if(a.kind==='player')return t>=1.84;
      if(a.kind!=='npc')return true;
      if(a.id==='npc:mira')return visitors.includes(shot);
      if(a.id==='npc:roland')return shot==='witness'||shot==='register';
      if(a.id==='npc:bain')return shot!=='drawing';
      return Math.hypot(a.x-x,a.y-y)>135;
    }).map((a):SceneActorSnapshot=>{
      if(a.kind==='player')return {...a,x,y,facing:pose.dir};
      const move=(x:number,y:number,facing:Dir,moving=false)=>({...a,x,y,facing,animation:{...a.animation,
        moving,animT:t*10,customClip:moving?undefined:{id:'nod',seconds:Math.min(1,e)}}});
      if(a.id==='npc:roland'&&['witness','register'].includes(shot))return move(2564,2633,'up');
      if(a.id==='npc:bain'){
        const approach=ease((t-2.9)/2.6);
        if(crossing||near||shot==='wait'||shot==='lamps')return move(2540,2576,'up');
        return move(2521+18*approach,2548+63*approach,approach===1?'right':'down',approach>0&&approach<1);
      }
      if(a.id==='npc:mira'){
        if(shot==='meet'||shot==='lamps'){
          const f=ease(e/2.4);
          return move(2590,2584+32*f,f<1?'down':'left',f<1);
        }
        if(crossing||near)return move(x+24,y+2,'left',pose.moving);
        if(shot==='witness'||shot==='register')return move(2590,2616,'left');
        if(shot==='wait'){
          const f=ease((e-10.24)/4.4);
          return move(2590-95*f,2616-32*f,f?'up':'left',f>0&&f<1);
        }
      }
      return a;
    });
    return {...base,actors,time:t,motionTime:t};
  }
  return {pose,hx:x,hy:y,camera,project};
}
