import { rangeTrial } from './range-trial.js';
import { VOLLEY_TAIL,ARROW_RANGE,FIREBALL_RANGE } from '../../../src/data/index.ts';
import { flank } from './finishers.js';
import { formation,inSweep,lanes,shove,victim } from './breakthrough.js';
import { hitClock } from './pursuit.js';
import { airborneHeight, LAUNCH_TIME } from '../../../src/data/index.ts';
import { inSwordArc,JUMP_SECONDS, JUMP_RECOVERY, airVolley, planJumpSlash } from '../../../src/combat/index.ts';
import { arrowRain,paintCreature } from '../../../src/animation/index.ts';
import { contactFx } from '../../art/one-hand/feedback.js';

// Local to the practice mount. No save, combat events or game damage.
export const practiceUnit=1.27*2.35/2.6;
const angle=dir=>['right','se','down','sw','left','nw','up','ne'].indexOf(dir)*Math.PI/4;
const bound=(value,low,high)=>Math.max(low,Math.min(high,value));
export function aligned(x,y,heading,clip){
  if(clip.spell==='ice')return Math.hypot(x,y)<clip.radius*practiceUnit;
  const along=(x*Math.cos(heading)+y*Math.sin(heading))/practiceUnit;
  const lateral=Math.abs(y*Math.cos(heading)-x*Math.sin(heading))/practiceUnit;
  if(clip.pierce||clip.wave)return inSwordArc({
    x:clip.distance,y:10,aimX:1,aimY:0,range:clip.reach,dot:clip.dot,
    thrustWidth:clip.pierce?clip.width:undefined,
  },{x:along,centerY:lateral});
  if(clip.radius&&clip.flight)return Math.hypot(along-clip.reach,lateral)<=clip.radius;
  if(clip.breaker)return inSweep(clip,along,lateral);
  return lateral<(clip.effect==='thrust'||clip.flight?14:23)&&
    along>clip.distance+10&&along<=clip.distance+clip.reach+9;
}
export function sparring(skin,full,miss,camera,effects){
  const ranged=full.some(c=>c.flight&&c.radius);
  if(!full[0].breaker&&!ranged)return partner(0);
  const group=lanes.map(partner);
  const trial=ranged?rangeTrial(group,practiceUnit,full[0].kind):null;
  let volley;
  return {
    aim:trial?.aim,jumpName:group[1].jumpName,
    jumpAttack(px,py,dir,age){
      const pick=full[0].kind==='bow'?trial?.aim(px,py,dir,138):null;
      return group[1].jumpAttack(px,py,dir,age,pick);
    },
    reset(...args){volley=undefined;trial?.reset();for(const member of group)member.reset(...args)},
    begin(clip,px,py,dir){
      if(!clip.motion&&!clip.spell)return clip;
      if(trial)return trial.prepare(clip,px,py,dir);
      const members=group.map(member=>member.begin(clip,px,py,dir));
      const targets=members.map(move=>move.hit);

      const hit=targets.some(Boolean);
      const chosen=clip.heavy?clip:(hit?full:miss)[clip.stage];
      return {...chosen,targets,hit,heading:angle(dir)};
    },
    draw(c,clip,t,now,px,py,dir){
      if(clip?.armed&&clip.mark){
        volley={clip,land:now+JUMP_SECONDS-t*clip.duration};
      }
      trial?.marker(c,effects(),px,py,dir??'right',clip);
      for(const member of group)member.draw(c,clip?.shot?null:clip,t,now,px,py);
      trial?.draw(c,clip,t,now,effects());
      if(volley){
        const {clip:shot,land}=volley;
        if(now-land>=VOLLEY_TAIL||now<land&&clip!==shot)volley=undefined;
        else if(effects())arrowRain(c,shot.mark.x,shot.mark.y,shot.radius*practiceUnit,now-land,shot.heading,shot.color);
      }
    },
  };
  function partner(lane){
    let x,y,reaction;
    function reset(px,py,dir){
      const longRange=full[0].kind==='bow'?ARROW_RANGE*.82:FIREBALL_RANGE*.83;
      const range=ranged?(dir==='left'||dir==='right'?longRange:Math.min(137,longRange)):full[0].reach;
      const distance=(range+full[0].distance)*practiceUnit;
      x=px+Math.cos(angle(dir))*distance;
      y=py+Math.sin(angle(dir))*distance;
      if(lane){
        const at=ranged?{...flank(lane),forward:full[0].reach+flank(lane).forward}:formation(lane);
        const shift=(at.forward-full[0].reach)*practiceUnit;
        x+=Math.cos(angle(dir))*shift-Math.sin(angle(dir))*at.side*practiceUnit;
        y+=Math.sin(angle(dir))*shift+Math.cos(angle(dir))*at.side*practiceUnit;
      }
      reaction=null;
    }
    function begin(clip,px,py,dir){
      if(!clip.motion&&!clip.spell)return clip;
      const heading=angle(dir);
      const hit=aligned(x-px,y-py,heading,clip);
      const chosen=clip.heavy?clip:hit?full[clip.stage]:miss[clip.stage];
      const range=((x-px)*Math.cos(heading)+(y-py)*Math.sin(heading))/practiceUnit;
      const flight=chosen.flight&&!chosen.radius&&!chosen.pierce&&hit?chosen.flight*bound((range-26)/112,.12,1):chosen.flight;
      return {...chosen,flight,range:chosen.pierce||chosen.radius||!hit?chosen.reach:range,hit,heading};
    }
    const kind=full[0].kind;
    const jumpName=({fist:'腾空下砸',polearm:'腾空劈击',sword:'双刃跳斩',single:'流星坠斩',bow:'凌空箭雨',wand:'跃起挥杖'})[kind]??'腾空跳斩';
    function jumpAttack(px,py,dir,age,pick){
      const heading=pick?.heading??angle(dir),dx=Math.cos(heading),dy=Math.sin(heading);
      const rx=(x-px)/practiceUnit,ry=(y-py)/practiceUnit;
      const target=rx*dx+ry*dy>0?{x:rx,centerY:ry-10,dead:false}:null;
      const plan=planJumpSlash({x:0,y:0},{x:dx,y:dy},target,{rank:0,level:1,atkBonus:0});
      const left=JUMP_SECONDS-age;
      const shot=kind==='bow'?airVolley({x:0,y:0},{x:dx,y:dy},pick?.range??(target?Math.hypot(rx,ry):undefined),left):null;
      const mark=shot?{x:px+shot.volley.x*practiceUnit,y:py+shot.volley.y*practiceUnit}:undefined;
      const travel=shot?-Math.hypot(shot.tx,shot.ty):Math.hypot(plan.tx,plan.ty)*Math.min(1,left/plan.total);
      const duration=JUMP_SECONDS+JUMP_RECOVERY;
      return {id:'jump',armed:true,name:jumpName,heading,hitAt:JUMP_SECONDS,dur:duration,duration,
        mark,dir:pick?.dir,airStart:age/JUMP_SECONDS,radius:shot?.radius??plan.radius,phase:t=>bound((t*duration-age)/Math.max(.001,left),0,1),
        offset:u=>{const f=kind==='single'?u*u:u;return {x:travel*f*f*(3-2*f),y:0}},
        kind,reaction:3,last:true,tier:full[0].tier,color:full[0].color,recoil:9,trait:{hold:0}};
    }
    function draw(c,clip,t,now,px,py){
      const elapsed=clip?.motion||clip?.spell||clip?.armed?hitClock(clip,t).age/1000:-1;
      let connected=clip?.targets?.[lane+1]??clip?.hit;
      if(clip?.armed&&elapsed>=0){
        connected=Math.hypot(x-(clip.mark?.x??px),y-(clip.mark?.y??py))<=clip.radius*practiceUnit;
        clip.hit=!!clip.hit||connected;
      }
      if(connected&&elapsed>=0&&reaction?.clip!==clip){
        reaction={clip,start:now-elapsed,x,y};
      }
      const age=reaction?now-reaction.start:Infinity;
      if(reaction){
        const {clip:move, start}=reaction;
        const u=bound((now-start-hitClock(move,1).hold*.00055)/.19,0,1);
        const displacement=move.breaker?shove(move,age,lane):{forward:move.recoil*(1-(1-u)**3),side:0};
        const push=displacement.forward*practiceUnit,spread=displacement.side*practiceUnit;
        x=bound(reaction.x+Math.cos(move.heading)*push-Math.sin(move.heading)*spread,45,593);
        y=bound(reaction.y+Math.sin(move.heading)*push+Math.cos(move.heading)*spread,100,337);
      }
      const move=reaction?.clip;
      const launch=move?.kind==='fist'&&move.last&&move.reaction===1;
      const hurt=age<(launch?LAUNCH_TIME:.24);
      const force=age<.24?Math.sin(Math.PI*Math.sqrt(age/.24))**2:0;
      if(!lane&&camera()&&age<.1){
        const kick=(move.last?4:1.6)*Math.cos(age*130)*(1-age*10)**2;
        c.translate(-Math.cos(move.heading)*kick,-Math.sin(move.heading)*kick);
      }
      const dir=Math.abs(px-x)>Math.abs(py-y)?(px<x?'left':'right'):(py<y?'up':'down');
      c.save();c.translate(x,y);
      if(move?.breaker){
        c.scale(practiceUnit,practiceUnit);
        victim(c,skin,move,age,lane,now,dir,effects());
        c.restore();
        return;
      }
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
    return {reset,begin,draw,jumpAttack,jumpName,get x(){return x},get y(){return y},
      receive(clip,start){reaction={clip,start,x,y}}};
  }
}
