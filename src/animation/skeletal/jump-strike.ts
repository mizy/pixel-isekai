import { ACTION_SAMPLING, weaponFamily } from '../../data';
import type { FramePose } from '../transitions/action';
import type { articulateHumanoid } from './humanoid';
import type { Point } from './pose';
import { bendArm } from './arm';
import { groundAngle } from './one-hand';

const ease=(v:number)=>{const u=Math.max(0,Math.min(1,v));return u*u*(3-2*u)};

// The legs stay on the jump track. Only the weapon constraints sample the
// finishing stroke, from windup through contact, without a second root motion.
export function airborneGrip(p:FramePose):FramePose {
  if(!p.jumpAttack||p.jump===undefined)return p;
  const t=p.jump;
  if(weaponFamily(p.weapon)==='bow'){
    const start=p.airStart??0,u=(t-start)/Math.max(.001,1-start);
    const strike=u<.48?-1+ease(u/.48):ease((u-.48)/.52);
    return {...p,jump:undefined,stage:2,strike};
  }
  const strike=-1+.54*ease(t/.46)+.64*ease((t-.54)/.44);
  return {...p,jump:undefined,stage:2,strike,cast:p.starStaff?ACTION_SAMPLING.castWindup*ease(t/.93):0};
}

export function jumpingSword(rig:ReturnType<typeof articulateHumanoid>,p:FramePose,feet:Point){
  const t=p.jump!;
  const layers=rig.layers.slice();
  const arm=layers.findIndex(l=>l.name==='nearArm'||l.name==='near-sleeve');
  const hand=layers.findIndex(l=>l.name==='nearHand'||l.name==='near-glove');
  const index=layers.findIndex(l=>l.name==='near-blade');
  if(arm<0||hand<0||index<0)return rig;
  const blade=layers[index],sign=p.dir==='left'?-1:1;
  const side=p.dir==='right'||p.dir==='left';
  const lift=ease(t/.42),drive=ease((t-.54)/.41);
  const upper=sign*(-.25-1.49*lift+.89*drive);
  const lower=sign*(-.74-1.52*lift+1.39*drive);
  const {elbow,grip}=bendArm(layers,arm,hand,upper,lower);
  const length=Math.abs(blade.scaleY)*(blade.part.tipLength??blade.part.pivotY);
  const angle=(u:number)=>groundAngle(sign*(2.1-1.9*lift+(side?2.28:1.91)*ease((u-.6)/.38)),
    feet.y-grip.y-Math.abs(blade.scaleX),length);
  const rotation=angle(t);
  layers[index]={...blade,...grip,rotation};
  const tip={x:grip.x+length*Math.sin(rotation),y:grip.y-length*Math.cos(rotation)};
  const echoes=t>.62&&t<.99?[3,2,1].map(i=>({...layers[index],rotation:angle(t-i*.045),alpha:(4-i)*.09})):[];
  return {...rig,layers,nearHand:grip,tip,cast:tip,echoes,joints:{...rig.joints,nearHand:grip,nearElbow:elbow,tip}};
}
