import { ACTION_SAMPLING } from '../../data';
import type { FramePose } from '../transitions/action';
import type { articulateHumanoid } from './humanoid';
import type { Point } from './pose';
import { chain } from './arm-chain';

const ease=(v:number)=>{const t=Math.min(1,Math.max(0,v));return t*t*(3-2*t)};
export function channelStaff(rig:ReturnType<typeof articulateHumanoid>,p:FramePose,feet:Point){
  const layers=rig.layers.slice();
  const index=layers.findIndex(l=>l.name==='near-blade');
  if(index<0||p.customClip)return rig;
  const staff=layers[index],unit=Math.abs(staff.scaleX);
  const side=p.dir==='left'?-1:1;
  const angle=p.aimAngle??(p.dir==='up'?-Math.PI/2:p.dir==='down'?Math.PI/2:side===1?0:Math.PI);
  const dy=Math.sin(angle),dx=Math.cos(angle);
  const ice=p.starStaff==='ice',t=p.cast??0;
  const release=ACTION_SAMPLING.castWindup;
  const wind=ease(t/(release*.56));
  const swing=ease((t-release*.56)/(release*.44));
  const recovery=ease((t-release-.045)/(1-release-.045));
  const lift=wind*(1-swing),drive=swing*(1-recovery);
  // The HD spell clip keeps both feet together. Open the leading leg while
  // the rear boot holds its ground, then rotate the trunk around the hips.
  const hd=layers.some(l=>l.name==='body');
  const transfer=hd?drive:0;
  const lean=dx*(transfer*(ice?.22:.17)-(hd?lift*.1:0));
  const drop=unit*(transfer*(ice?5:3)+lift*1.6);
  const pivot=feet.y-28*unit;
  const move=(point:Point)=>({
    x:feet.x+(point.x-feet.x)*Math.cos(lean)-(point.y-pivot)*Math.sin(lean),
    y:pivot+drop+(point.x-feet.x)*Math.sin(lean)+(point.y-pivot)*Math.cos(lean),
  });
  const step=(Math.abs(dx)>.1?dx:side*.65)*unit*(transfer*(ice?9:11)+lift*4);
  if(hd&&t>0){
    for(const key of ['near','far']){
      const thigh=layers.findIndex(l=>l.name===key),boot=layers.findIndex(l=>l.name===key+'Boot');
      if(thigh<0||boot<0)continue;
      const hip=layers[thigh],shin=layers[boot];
      const kneeX=shin.x+(key==='near'?step:0);
      const kneeY=shin.y+drop*.45;
      const bend=Math.atan2(hip.x-kneeX,kneeY-hip.y-drop);
      layers[thigh]={...hip,y:hip.y+drop,rotation:bend};
      layers[boot]={...shin,x:kneeX,y:kneeY,scaleY:shin.scaleY*(feet.y-kneeY)/(feet.y-shin.y)};
    }
    for(const [i,l] of layers.entries()){
      if(['far','farBoot','near','nearBoot','near-blade'].includes(l.name))continue;
      layers[i]={...l,...move(l),rotation:l.rotation+lean*(l.name==='head'?.56:l.name==='scarf'?-1:1)};
    }
  }
  const arm=chain(layers,'near',move(rig.nearHand),side*unit*(dy>.4&&Math.abs(dx)>.4?10:2));
  if(!arm)return rig;
  const s=arm.shoulder,r=arm.length;
  const hand=arm.reachable({
    x:s.x+side*r*(.8+.07*lift+(ice?-.15:Math.abs(dx)*.25-.1)*drive),
    y:s.y+r*(.46-1.04*lift+(ice?.29:dy*.52-.66)*drive),
  });
  const nearElbow=arm.solve(hand,side);
  // Keep the shaft outside the head during windup. Ice plants the crown at
  // ground level, fire extends it along the projected direction of the shot.
  const rotation=side*(.28-.08*lift+drive*(ice?2.78:1.15+dy*.84));
  const height=staff.part.tipLength??staff.part.pivotY;
  const scaleY=Math.min(unit,(feet.y-hand.y)/Math.max(.01,-height*Math.cos(rotation)));
  const tip={x:hand.x+Math.sin(rotation)*scaleY*height,y:hand.y-Math.cos(rotation)*scaleY*height};
  layers[index]={...staff,...hand,rotation,scaleY};
  const farHand=move(rig.farHand),nearFoot={...rig.nearFoot,x:rig.nearFoot.x+step};
  return {...rig,layers,nearHand:hand,farHand,nearFoot,tip,cast:tip,
    joints:{...rig.joints,nearHand:hand,farHand,nearFoot,nearElbow,nearShoulder:{x:s.x,y:s.y},tip}};
}
