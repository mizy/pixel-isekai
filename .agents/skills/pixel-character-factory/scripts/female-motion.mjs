import {femaleRun,frontRun} from './female-run.mjs';

import {gesture,hold,ease} from './female-gestures.mjs';
const {sin,cos,PI}=Math;

// Keep the original contacts and timings. Each gesture has an independent
// leading hand, supporting arm and follow-through in the free joints.
export function femaleMotion(dir,id,out,wave,headLift){
  const side=['right','se','ne'].includes(dir),back=dir==='up';
  const facing=back?-1:1;
  const projection=side?(dir==='right'?1:.77):0;
  const set=(key,fn)=>{out[key]=wave(fn)};
  const add=(key,fn)=>{
    const base=out[key];
    set(key,(t,p,i)=>(base?.[i]?.[1]??0)+fn(t,p,i));
  };
  const arms=[['near',1],['far',-1]];
  if(id==='run')return side?femaleRun(dir,out,wave,headLift):frontRun(out,wave,facing);
  if(side)add('head.y',()=>-headLift*.59);
  if(['idle','bow','greet','cheer'].includes(id))return gesture(dir,id,out,set,add);
  if(id==='walk'){
    set('chest.r',(t,p)=>projection*2.6+(side ? .8 : 2.1)*sin(p-.25)*facing);
    set('head.r',(t,p)=>-projection*3.15-facing*1.35*sin(p-.43));
    set('skirt.ffd',(t,p)=>-.16*projection+facing*.48*sin(p-.81));
    set('chest.x',(t,p)=>side?2*sin(p):facing*8*sin(p-.25));
    for(const [name,s] of arms){
      if(side){
        set(name+'Arm.r',(t,p)=>7+projection*s*19*cos(p-.13));
        set(name+'Hand.r',(t,p)=>-24+12*projection*s*cos(p-.52));
      }else{
        delete out[name+'Arm.y'];
        const reach=p=>(1-s*cos(p))/2;
        set(name+'Arm.r',(t,p)=>s*(-5+8*reach(p)));
        set(name+'Hand.y',(t,p)=>-10*reach(p-.16));
        set(name+'Hand.r',(t,p)=>s*(10+17*reach(p-.27)));
      }
    }
    return;
  }

  const pulse=t=>sin(PI*t)**2;
  const tilt=(angle,fn=pulse)=>add('head.r',t=>angle*fn(t));
  const fold=(hand,angle,fn=pulse)=>add(hand+'Hand.r',t=>(side?-1:hand==='near'?1:-1)*angle*fn(t));
  const drift=(amount,lag=.1)=>add('skirt.ffd',(t,p)=>amount*pulse(t)*sin(p-lag*2*PI));
  // Give the shoulder and forearm separate attack and release times.
  const beat=(start,peak,end)=>t=>ease((t-start)/(peak-start))*ease((end-t)/(end-peak));
  const tuck=(hand,angle,fn)=>add(hand+'Arm.r',t=>(side?-1:hand==='near'?1:-1)*angle*fn(t));
  switch(id){
    case 'jump': {
      const rise=beat(.08,.34,.76),land=beat(.67,.81,1);
      tuck('near',-9,rise);fold('near',28,beat(.14,.42,.81));
      tuck('far',-12,land);fold('far',21,beat(.18,.5,.86));
      tilt(-5,rise);tilt(4,land);
      add('skirt.ffd',t=>-.67*rise(t)+.78*land(t));break;
    }
    case 'dash':
      tuck('far',side?61:29,t=>hold(t,.22,.56));
      fold('far',43,t=>hold(t,.27,.61));fold('near',18,beat(.12,.53,.92));
      tilt(-6,t=>hold(t,.22,.59));
      add('skirt.ffd',t=>-.84*hold(t,.31,.62)+.22*beat(.7,.86,1)(t));break;
    case 'guard': {
      const brace=t=>hold(t,.22,.78);
      if(!side)for(const [name] of arms)delete out[name+'Arm.y'];
      tuck('far',side?-15:9,brace);
      fold('far',side?22:-18,brace);fold('near',-9,brace);
      tilt(-3,brace);drift(.14);break;
    }
    case 'attack':
      tuck('far',15,beat(0,.26,.64));fold('far',32,beat(.04,.33,.82));
      tilt(-4,beat(0,.29,.62));tilt(2,beat(.43,.66,1));drift(.72);break;
    case 'kick':
      tuck('far',14,beat(.06,.37,.73));fold('far',34,beat(.12,.44,.82));
      fold('near',21,beat(.24,.57,.92));tilt(-3);drift(.72,.19);break;
    case 'cast': {
      // Draw the support hand to the sternum while the leading arm opens.
      const gather=beat(.02,.33,.68),release=beat(.31,.63,.95);
      tuck('near',side?6:22,gather);fold('near',23,gather);
      tuck('far',side?-32:38,release);fold('far',side?31:25,release);
      tilt(4,gather);tilt(-6,release);drift(.55,.2);break;
    }
    case 'hurt': {
      const hit=beat(0,.16,.58);
      tuck('near',29,hit);fold('near',58,beat(.03,.24,.72));
      fold('far',23,beat(.1,.33,.84));tilt(6,hit);tilt(-2,beat(.35,.58,.95));
      drift(-.63);break;
    }
    case 'recover':
      tuck('near',13,beat(.15,.54,.87));fold('near',35,beat(.22,.56,.92));
      fold('far',14,beat(.14,.39,.78));tilt(5,beat(.08,.4,.78));tilt(-3,beat(.6,.8,1));drift(.35);break;
    case 'cut0':case 'cut1':case 'cut2': {
      // Keep the weapon arm and all stance tracks intact. The eye line
      // anticipates the swing; the off hand follows, then the hem settles.
      const [wind,hit,elbow,look,hem]=[
        [.18,.42,31,-4,.76],[.26,.55,22,4,-.74],[.32,.64,38,-6,.9]
      ][Number(id.at(-1))];
      fold('far',elbow,beat(.04,wind+.09,hit+.22));
      fold('far',-9,beat(hit,hit+.19,1));
      tilt(look,beat(0,wind,hit+.08));tilt(-look*.6,beat(wind,hit+.07,1));
      add('skirt.ffd',t=>hem*(beat(wind,hit+.1,1)(t)-.52*beat(0,wind+.08,hit)(t)));
      break;
    }
    default: throw Error('未配置女性动作 '+id);
  }
}
