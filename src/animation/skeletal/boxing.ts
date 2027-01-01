import { bendArm } from './arm';
import type { articulateHumanoid } from './humanoid';
import type { FramePose } from '../transitions/action';

const ease=(v:number)=>{const t=Math.max(0,Math.min(1,v));return t*t*(3-2*t)};

// Keep the off hand at the cheek. The punching elbow leads the glove on
// the straight, opens on the hook and stays bent through the uppercut.
export function boxingGuard(rig:ReturnType<typeof articulateHumanoid>,p:FramePose){
  if(p.customClip||p.jump!==undefined||p.defense||p.dash||p.kick!==undefined||(p.moving&&p.strike===undefined))return rig;
  const layers=rig.layers.slice();
  const stage=p.stage??0,t=p.strike??-1;
  const side=p.dir==='left'||p.dir==='right',sign=p.dir==='left'?-1:1;
  const load=ease((t+1)/.52)*(1-ease((t+.48)/.44));
  const extension=ease((t+.43)/.48)*(1-ease((t-.09)/.68));
  const lift=stage===2?ease((t+.08)/.36)*(1-ease((t-.31)/.56)):0;
  function solve(near:boolean){
    const key=near?'near':'far';
    const arm=layers.findIndex(l=>l.name===key+'Arm'||l.name===key+'-sleeve');
    const hand=layers.findIndex(l=>l.name===key+'Hand'||l.name===key+'-glove'||(near&&l.name==='fist'));
    const blade=layers.findIndex(l=>l.name===key+'-blade');
    if(arm<0||hand<0||blade<0)return;
    const turn=side?sign:near?1:-1;
    const upper=near?-.48+load*.75-extension*(stage===2?.42:1.03)-lift*.74:-.23-.28*load;
    const lower=near?-1.98+load*(stage===2?1.3:.36)+extension*(stage===1?.06:.43)-lift*1.15:-2.57+.13*extension;
    const a=turn*(side?upper:upper*.45),b=turn*(side?lower:lower-.48);
    const {grip,elbow}=bendArm(layers,arm,hand,a,b);
    layers[blade]={...layers[blade],...grip,rotation:b+Math.PI};
    return {grip,elbow};
  }
  const near=solve(true),far=solve(false);
  if(!near||!far)return rig;
  const nearHand=near.grip,farHand=far.grip;
  return {...rig,layers,nearHand,farHand,tip:nearHand,cast:nearHand,
    joints:{...rig.joints,nearHand,farHand,nearElbow:near.elbow,farElbow:far.elbow,tip:nearHand}};
}
