import type { articulateHumanoid } from './humanoid';
import type { FramePose } from '../transitions/action';
import { bendArm } from './arm';

// Keep the jump's feet and scarf. Cock one fist above the shoulder, then drive
// the elbow through the descent while the other glove guards the face.
export function divingPunch(rig:ReturnType<typeof articulateHumanoid>,pose:FramePose,t:number){
  const layers=rig.layers.slice();
  const x=Math.cos(pose.aimAngle??(pose.dir==='left'?Math.PI:pose.dir==='right'?0:Math.PI/2));
  const side=x<-.01?-1:1;
  const u=Math.max(0,Math.min(1,(t-.42)/.46));
  const drive=u*u*(3-2*u);
  function arm(key:'near'|'far'){
    const near=key==='near';
    const a=layers.findIndex(l=>l.name===key+'Arm'||l.name===key+'-sleeve');
    const b=layers.findIndex(l=>l.name===key+'Hand'||l.name===key+'-glove'||(near&&l.name==='fist'));
    if(a<0||b<0)return rig[near?'nearHand':'farHand'];
    const upper=near ? -side*2.52*(1-drive)-x*.88*drive : -side*.41;
    const lower=near ? -side*3.35*(1-drive)-x*.55*drive : -side*2.39;
    const {grip}=bendArm(layers,a,b,upper,lower);
    const glove=layers.findIndex(l=>l.name===key+'-blade');
    if(glove>=0)layers[glove]={...layers[glove],...grip,rotation:lower+Math.PI};
    return grip;
  }
  const nearHand=arm('near'),farHand=arm('far');
  return {...rig,layers,nearHand,farHand,tip:nearHand};
}
