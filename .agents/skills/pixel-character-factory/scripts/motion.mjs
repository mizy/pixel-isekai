import {femaleMotion} from "./female-motion.mjs";
import {retargetMotion} from 'mz-animate';
import {actions,clip} from '../../../../tools/art/hero-four/motion.mjs';
import {swordClip} from '../../../../tools/art/hero-four/sword.mjs';

const tau=2*Math.PI;
export function motions(dir,source,rig,body,headLift=10){
  const motions={},bones=rig.bones;
  const side=['right','se','ne'].includes(dir);
  for(const id of [...Object.keys(actions),'greet','cut0','cut1','cut2']){
    const raw=id.startsWith('cut')?swordClip(dir,Number(id.at(-1))):clip(id==='greet'?'idle':id,dir);
    const tracks=Object.fromEntries(Object.entries(raw.tracks).filter(([channel])=>{
      const [bone,field]=channel.split('.');
      return bones[bone]&&field!=='visible';
    }));
    const motion=retargetMotion(source,bones,{duration:raw.duration,tracks});
    const out=motion.tracks;
    const wave=(fn)=>Array.from({length:raw.duration/40+1},(_,i)=>{
      const t=i*40/raw.duration;
      return [i*40,+fn(t,tau*t,i).toFixed(4)];
    });
    const run=id==='run',move=run||id==='walk';
    out['skirt.ffd']=wave((t,p,i)=>move?
      Math.sin(p-.65)*(run?1:.62):Math.sin(p)*.15+(out['chest.r']?.[i]?.[1]??0)*.012);
    if(id==='greet'){
      const lift=t=>Math.min(1,t*4,(1-t)*4);
      const hand=dir==='up'?'far':'near';
      out[hand+'Arm.r']=wave((t,p)=>-(dir==='up'?-1:1)*lift(t)*67);
      out[hand+'Hand.r']=wave((t,p)=>-(dir==='up'?-1:1)*lift(t)*(67+16*Math.sin(3*p)));
      if(side)out[hand+'Arm.x']=wave(t=>lift(t)*(dir==='ne'?12:dir==='se'?63:45));
      out['head.r']=wave((t,p)=>4*Math.sin(p));
    }
    if(dir==='down'&&move){
      // The chest already carries the shoulder sockets. At near heel strike
      // the far arm leads. The elbow follows the shoulder, the glove trails.
      out['chest.y']=wave((t,p)=>-(run?4:2)*(1-Math.cos(2*p)));
      for(const [s,l] of [[1,'near'],[-1,'far']]){
        const forward=(p,lag=0)=>(1-s*Math.cos(p-lag))/2;
        const length=bones[l+'Hand'][2]-bones[l+'Arm'][2];
        delete out[l+'Arm.y'];
        if(body==='sturdy'){
          // Leave room for the apron. Pull the elbow back as the glove passes the hip.
          out[l+'Arm.r']=wave((t,p)=>s*(-9+(run?11:8)*forward(p)));
          out[l+'Hand.r']=wave((t,p)=>s*(7+(run?22:8)*forward(p,.28)));
          out[l+'Hand.y']=wave((t,p)=>-length*(run?.24:.12)*forward(p,.16));
          continue;
        }
        out[l+'Arm.r']=wave((t,p)=>s*(-5+(run?12:9)*forward(p)));
        out[l+'Hand.y']=wave((t,p)=>-length*(run?.29:.18)*forward(p,.14));
        out[l+'Hand.r']=wave((t,p)=>s*((run?9:2)+(run?27:11)*forward(p,.26)));
      }
    }else if(!side&&move){
      for(const [s,l] of [[1,'near'],[-1,'far']]){
        const sign=dir==='up'?-s:s;
        out[l+'Hand.y']=wave((t,p)=>-(run?31:18)*sign*Math.cos(p)-(run?24:12));
        out[l+'Arm.r']=wave((t,p)=>-s*(4+3*Math.sin(p)));
        out[l+'Hand.r']=wave((t,p)=>s*((run?25:5)+(run?17:7)*sign*Math.cos(p)));
      }
    }
    if(body==='sturdy'&&id==='idle'){
      for(const [s,l] of [[1,'near'],[-1,'far']]){
        out[l+'Arm.r']=wave(()=>side?5:-s*15);
        out[l+'Hand.r']=wave(()=>side?-16:s*20);
      }
    }
    if(body==="female")femaleMotion(dir,id,out,wave,headLift);
    motions[id]=motion;
  }
  return motions;
}
