import type { articulateHumanoid } from './humanoid';
import type { FramePose } from '../transitions/action';
import { canEquipShield } from '../../data';
import { bendArm } from './arm';

// Keep authored grip constraints on rigid weapons. The uppercut loads below
// the waist and drives upward; the other glove stays at the chin.
export function accentHeavy(rig:ReturnType<typeof articulateHumanoid>,pose:FramePose){
  const layers=rig.layers.slice(),phase=pose.strike??-1;
  const power=pose.heavyPower??0;
  let nearHand=rig.nearHand,nearElbow=rig.joints.nearElbow,tip=rig.tip;
  const sword=canEquipShield(pose.weapon)&&phase<0&&(pose.dir==='left'||pose.dir==='right');
  if(sword||pose.weapon==='boxing_gloves'){
    const a=layers.findIndex(l=>l.name==='nearArm'||l.name==='near-sleeve');
    const b=layers.findIndex(l=>['nearHand','fist','near-glove'].includes(l.name));
    const g=layers.findIndex(l=>l.name==='near-blade');
    if(a>=0&&b>=0&&g>=0){
      const side=pose.dir==='left'?-1:1;
      const u=Math.min(1,Math.max(0,(phase+.39)/.65));
      const blend=Math.min(1,(1+phase)*2.5,sword?-phase*5:(1-phase)*1.8);
      const turn=(index:number,angle:number)=>layers[index].rotation*(1-blend)+side*angle*blend;
      const arm=bendArm(layers,a,b,turn(a,sword?-1.94:.66-2.65*u),turn(b,sword?-2.19:-.35-2.58*u));
      nearHand=arm.grip;nearElbow=arm.elbow;
      const rotation=sword?turn(g,.13):layers[b].rotation+Math.PI;
      layers[g]={...layers[g],...nearHand,rotation};
      const length=sword?(layers[g].part.tipLength??layers[g].part.pivotY)*layers[g].scaleY:0;
      tip={x:nearHand.x+length*Math.sin(rotation),y:nearHand.y-length*Math.cos(rotation)};
    }
  }
  const echoes=rig.echoes.slice();
  if(phase<.22&&power>.1)for(const l of layers){
    if(l.name==='near-blade'||l.name==='far-blade'||l.name==='shaft')
      echoes.push({...l,alpha:power*(power>=1?.8:.42),scaleX:l.scaleX*1.14,scaleY:l.scaleY*1.04});
  }
  return {...rig,layers,nearHand,tip,echoes,joints:{...rig.joints,nearHand,nearElbow,tip}};
}
