import { airborneHeight, LAUNCH_TIME } from '../../../src/data/index.ts';
import { JUMP_SECONDS, JUMP_RECOVERY, planJumpSlash } from '../../../src/combat/index.ts';
import { paintCreature } from '../../../src/animation/index.ts';
import { contactFx } from '../../art/one-hand/feedback.js';

// Local to the practice mount. No save, combat events or game damage.
export const practiceUnit=1.27*2.35/2.6;
const angle=dir=>['right','se','down','sw','left','nw','up','ne'].indexOf(dir)*Math.PI/4;
const bound=(value,low,high)=>Math.max(low,Math.min(high,value));
export function aligned(x,y,heading,clip){
  if(clip.spell==='ice')return Math.hypot(x,y)<clip.radius*practiceUnit;
  const along=(x*Math.cos(heading)+y*Math.sin(heading))/practiceUnit;
  const lateral=Math.abs(y*Math.cos(heading)-x*Math.sin(heading))/practiceUnit;
  return lateral<(clip.effect==='thrust'||clip.flight?14:23)&&
    along>clip.distance+10&&along<=clip.distance+clip.reach+9;
}
export function sparring(skin,full,miss,camera,effects){
  let x,y,reaction;
  function reset(px,py,dir){
    const distance=(full[0].reach+full[0].distance)*practiceUnit;
    x=px+Math.cos(angle(dir))*distance;
    y=py+Math.sin(angle(dir))*distance;
    reaction=null;
  }
  function begin(clip,px,py,dir){
    if(!clip.motion&&!clip.spell)return clip;
    const heading=angle(dir);
    const hit=aligned(x-px,y-py,heading,clip);
    const chosen=clip.heavy?clip:hit?full[clip.stage]:miss[clip.stage];
    const range=((x-px)*Math.cos(heading)+(y-py)*Math.sin(heading))/practiceUnit;
    const flight=chosen.flight&&hit?chosen.flight*bound((range-26)/112,.12,1):chosen.flight;
    return {...chosen,flight,range,hit,heading};
  }
  function jumpAttack(px,py,dir,age){
    const heading=angle(dir),dx=Math.cos(heading),dy=Math.sin(heading);
    const rx=(x-px)/practiceUnit,ry=(y-py)/practiceUnit;
    const target=rx*dx+ry*dy>0?{x:rx,centerY:ry-10,dead:false}:null;
    const plan=planJumpSlash({x:0,y:0},{x:dx,y:dy},target,{rank:0,level:1,atkBonus:0});
    const left=JUMP_SECONDS-age;
    const travel=Math.hypot(plan.tx,plan.ty)*Math.min(1,left/plan.total);
    const duration=JUMP_SECONDS+JUMP_RECOVERY;
    return {id:'jump',armed:true,name:'腾空下砸',heading,hitAt:JUMP_SECONDS,dur:duration,duration,
      radius:plan.radius,phase:t=>bound((t*duration-age)/left,0,1),offset:u=>({x:travel*u,y:0}),
      kind:'fist',reaction:3,last:true,tier:full[0].tier,color:full[0].color,recoil:9,trait:{hold:0}};
  }
  function draw(c,clip,t,now,px,py){
    const elapsed=clip?.motion||clip?.spell||clip?.armed?t*(clip.dur+clip.trait.hold)-clip.hitAt-(clip.flight??0):-1;
    if(clip?.armed&&elapsed>=0&&clip.hit===undefined)
      clip.hit=Math.hypot(x-px,y-py)<=clip.radius*practiceUnit;
    if(clip?.hit&&elapsed>=0&&reaction?.clip!==clip){
      reaction={clip,start:now,x,y};
    }
    const age=reaction?now-reaction.start:Infinity;
    if(reaction){
      const {clip:move, start}=reaction;
      const u=bound((now-start-move.trait.hold*.55)/.19,0,1);
      const push=move.recoil*practiceUnit*(1-(1-u)**3);
      x=bound(reaction.x+Math.cos(move.heading)*push,45,593);
      y=bound(reaction.y+Math.sin(move.heading)*push,100,337);
    }
    const move=reaction?.clip;
    const launch=move?.kind==='fist'&&move.last&&move.reaction===1;
    const hurt=age<(launch?LAUNCH_TIME:.24);
    const force=age<.24?Math.sin(Math.PI*Math.sqrt(age/.24))**2:0;
    if(camera()&&age<.1){
      const kick=(move.last?4:1.6)*Math.cos(age*130)*(1-age*10)**2;
      c.translate(-Math.cos(move.heading)*kick,-Math.sin(move.heading)*kick);
    }
    const dir=Math.abs(px-x)>Math.abs(py-y)?(px<x?'left':'right'):(py<y?'up':'down');
    c.save();c.translate(x,y);
    c.fillStyle='#060d1f70';c.beginPath();c.ellipse(0,1,24,5,0,0,2*Math.PI);c.fill();
    if(launch)c.translate(0,-practiceUnit*airborneHeight({kind:skin.kind,launchT:LAUNCH_TIME-age}));
    else if(move?.reaction===1)c.translate(0,-18*force);
    if(move?.reaction===3)c.scale(1,1-.23*force);
    if(move)c.rotate(Math.cos(move.heading)*.18*force);
    paintCreature(c,skin,{clip:hurt?'hurt':'idle',frame:hurt?age/(launch?LAUNCH_TIME:.24)*16:now*20%16,dir},
      0,0,2.65*practiceUnit,false,age<.043);
    c.restore();
    if(age<.19&&effects()){
      c.save();c.translate(reaction.x-8*Math.cos(move.heading),reaction.y-45);
      c.rotate(move.heading);contactFx(c,move,{x:0,y:0},age*1000);c.restore();
    }
  }
  return {reset,begin,draw,jumpAttack:full[0].kind==='fist'?jumpAttack:undefined};
}
