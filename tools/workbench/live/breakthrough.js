import { paintCreature } from '../../../src/animation/index.ts';
import { contactFx } from '../../art/one-hand/feedback.js';

const clamp=t=>Math.min(1,Math.max(0,t));
const out=t=>1-(1-clamp(t))**3;
export const lanes=[-1,0,1];
export function formation(lane){
  return {forward:lane?43+lane*6:61,side:lane*36};
}
export function inSweep(clip,along,lateral){
  const x=along-clip.distance,d=Math.hypot(x,lateral);
  if(clip.stage===1)return d<=87;
  if(clip.last)return Math.hypot(x-30,lateral)<=78;
  return x>0&&x<=clip.reach+8&&lateral<=(clip.stage===0?42:50);
}
export function shove(clip,age,lane){
  const push=out((age-.012)/(clip.last?.31+.045*lane:.18));
  return {forward:(clip.recoil+(clip.last?lane*13:0))*push,side:clip.last?lane*38*push:0};
}

// The knock-up lasts until the descending cut, including its hit pause.
export function victim(c,skin,clip,age,lane,time,dir,fx){
  const launch=clip?.stage===2;
  const last=clip?.last;
  const duration=launch?clip.airTime:last?.46+.042*lane:.24+.02*lane;
  const u=clamp(age/duration),hurt=u<1;
  const force=Math.sin(Math.PI*Math.sqrt(u))**2;
  const arc=4*u*(1-u);
  const lift=launch?(54+lane*10)*arc:last?(23+lane*7)*arc:(7+lane*2)*force;
  c.fillStyle='#07122888';c.beginPath();c.ellipse(0,0,20-lift*.13,4,0,0,Math.PI*2);c.fill();
  c.save();c.translate(0,-lift);
  const roll=launch?(.85+lane*.27)*arc:last?(1.3-lane*.26)*arc:(.29+lane*.09)*force;
  c.rotate((dir==='left'?1:-1)*roll);
  if(last)c.scale(1+.12*force,1-.34*force);
  paintCreature(c,skin,{clip:hurt?'hurt':'idle',frame:hurt?u*16:(time*20+lane*4+16)%16,dir},0,0,2.65,false,age<.052);
  c.restore();
  if(fx&&age<.19)contactFx(c,clip,{x:0,y:-35-lift},age*1000);
}

export function previewGroup(ctx,skin,part,elapsed,time,hit,fx){
  const {clip,distance}=part;
  for(const lane of lanes){
    const at=formation(lane);
    const move=shove(clip,elapsed/1000,lane);
    ctx.save();
    ctx.translate(hit?distance+clip.distance+at.forward+move.forward:227+at.forward,at.side+move.side);
    victim(ctx,skin,hit&&elapsed>=0?clip:null,hit&&elapsed>=0?elapsed/1000:Infinity,lane,time/1000,'left',fx);
    ctx.restore();
  }
}

function stroke(c,points,width,color,alpha){
  c.globalAlpha=alpha;c.strokeStyle=color;c.lineWidth=width;c.beginPath();
  for(const p of points)c.lineTo(...p);
  c.stroke();
}

// Draw on the ground plane in the attack direction, independent of the
// torso heading. Sweep the rear half behind the actor and the near half over it.
export function breakLight(c,clip,p,root,angle,size,front,hit){
  const s=clip.stage,color=clip.color;
  const u=clamp((p+.48)/.98),f=clamp((p+.09)/.98);
  const power=Math.sin(Math.PI*u),fade=(1-f)**2;
  c.save();c.translate(root.x,root.y);c.scale(size*2.35/2.6,size*2.35/2.6);
  c.globalCompositeOperation='lighter';c.lineCap='round';
  const dx=Math.cos(angle),dy=Math.sin(angle);
  if(s===1&&p>-.95&&p<.65){
    const progress=clamp((p+.95)/1.6);
    const a=angle+(p<0?Math.PI*2*(1+p):p*2.1);
    const glow=Math.sin(Math.PI*progress)**.65;
    for(let i=0;i<46;i++){
      const t=i/46,b=a-t*4.86;
      if((Math.sin(b)>0)!==front)continue;
      const at=(r,k)=>[Math.cos(k)*r,-35+Math.sin(k)*r*.39+6*t];
      const section=(r)=>[at(r,b),at(r,b-.118)];
      stroke(c,section(76),16*(1-t)+1,color,.27*glow*(1-t));
      stroke(c,section(84),4*(1-t)+.3,color,.93*glow*(1-t));
      stroke(c,section(83),1.6,'#f6fffd',glow*(1-t));
      stroke(c,section(92),.95,'#9efaff',glow*.56*(1-t));
    }
  }
  if(s===0&&!front&&power>0){
    for(let i=0;i<9;i++){
      const y=-12-i*6,d=38+42*((i*7)%9)/9;
      stroke(c,[[-dx*(d+30*u),y-dy*d],[-dx*6,y-dy*6]],i%3?1.2:3,color,power*(i%3?.45:.2));
    }
  }
  if(s===2&&front&&p>-.22&&p<.85){
    const v=clamp((p+.22)/1.07);
    const slash=Array.from({length:23},(_,i)=>{
      const a=(i/22-.46)*2.62;
      return [dx*(14+65*Math.cos(a)),dy*48-52-58*Math.sin(a)];
    }).slice(0,Math.max(2,Math.ceil(23*clamp(v*2.4))));
    stroke(c,slash,9,color,.23*Math.sin(Math.PI*v));
    stroke(c,slash,2,'#ecfcff',.87*Math.sin(Math.PI*v));
    for(let i=0;i<8;i++){
      const x=dx*(28+6*i),y=dy*48-10-76*v;
      stroke(c,[[x,y+14],[x+dx*5,y-12-i%3*7]],i%3?1:2.4,color,Math.sin(Math.PI*v)*.7);
    }
  }
  if(s===3&&p>=0&&hit){
    c.translate(dx*36,dy*36);
    const radius=14+86*out(f);
    if(!front){
      c.globalAlpha=fade*.55;c.fillStyle='#ffc46a';c.beginPath();c.ellipse(0,0,radius*.78,radius*.32,0,0,2*Math.PI);c.fill();
      for(let j=0;j<2;j++){
        c.strokeStyle=j?'#fff4d4':color;c.lineWidth=j?1.6:6;c.globalAlpha=fade;
        c.beginPath();c.ellipse(0,0,radius+j*5,radius*.41+j*2,0,0,Math.PI*2);c.stroke();
      }
    }
    for(let i=0;i<29;i++){
      const a=i*2.4;
      if((Math.sin(a)>0)!==front)continue;
      const r=radius*(.35+i%7*.12),x=r*Math.cos(a),y=r*.4*Math.sin(a)-Math.sin(Math.PI*f)*(12+i%5*12);
      stroke(c,[[x*.7,y*.68],[x,y]],i%3?1.5:3.4,i%2?color:'#fff6e1',fade);
    }
  }
  c.restore();
}
