import { bendArm } from './arm';
import type { HumanoidSkin } from '../../assets';
import { oblique, sampleAction, type FramePose } from '../transitions/action';
import type { articulateHumanoid, SkinLayer } from './humanoid';

// The unarmed guard brings both hands together. With a shield keep the sword low
// at the near hip instead, clear of the boss for the entire guard transition.
function guardSword(rig:ReturnType<typeof articulateHumanoid>, layers:SkinLayer[], sign:number, side:boolean, guard:number) {
  const arm=layers.findIndex(l=>l.name==='nearArm'||l.name==='near-sleeve');
  const hand=layers.findIndex(l=>l.name==='nearHand'||l.name==='near-glove');
  const blade=layers.findIndex(l=>l.name==='near-blade');
  if(arm<0 || hand<0 || blade<0)return rig;
  const upper=side ? .12+.42*guard : -.12-.12*guard;
  const lower=side ? -.35-.55*guard : -.12-.32*guard;
  const {elbow,grip}=bendArm(layers,arm,hand,sign*upper,sign*lower);
  const sword=layers[blade];
  const rotation=sign*(2.22-.16*guard);
  const reach=(sword.part.tipLength??sword.part.pivotY)*sword.scaleY;
  const tip={x:grip.x+Math.sin(rotation)*reach,y:grip.y-Math.cos(rotation)*reach};
  layers[blade]={...sword,...grip,rotation};
  return {...rig,nearHand:grip,tip,cast:tip,joints:{...rig.joints,nearHand:grip,nearElbow:elbow,tip}};
}

export function carryShield(rig: ReturnType<typeof articulateHumanoid>, skin: HumanoidSkin, p: FramePose, size: number) {
  const layers = [...rig.layers];
  const arm = layers.findIndex(l => l.name==='farArm' || l.name==='far-sleeve');
  const hand = layers.findIndex(l => l.name==='farHand' || l.name==='far-glove');
  const action = sampleAction(p);
  if (arm<0 || hand<0 || action.action==='cast' || p.customClip) return rig;
  const sleeve=layers[arm];
  const sign=p.dir==='left' ? -1 : 1;
  const diagonal=oblique(p), side=action.view==='side', back=p.dir==='up'||diagonal==='ne';
  const guard=action.action==='guard' ? Math.sin(Math.min(1,action.phaseOfDefense*2.5)*Math.PI/2) : 0;
  const stride=action.action==='walk' ? Math.sin(action.phase*Math.PI*2) : 0;
  // Clear the blade before contact. Let the forearm lead the return to guard.
  const strike=action.action==='strike' ? p.strike??0 : -1;
  const stage=p.stage??0;
  const ease=(x:number)=>{
    const t=Math.min(1,Math.max(0,x));
    return t*t*(3-2*t);
  };
  const brace=p.heavyPower===undefined?0:ease((strike+1)/.38)*(1-ease((strike+.16)/.21));
  const tuck=ease((strike+1)/.74)*(1-ease((strike-.2)/.8))*(1-brace);
  const effort=tuck*(stage===2 ? 1.08 : stage===1 ? .86 : 1);
  // The return cut winds up across the abdomen. Lift the rim before the blade
  // comes across, then lower it as the cut leaves the centre line.
  const lift=!side && !back && stage===1
    ? ease((strike+1)/.38)*(1-ease((strike+.43)/.54)) : 0;
  const upper=sign*(side
    ? -.68 - brace*.58 + effort*1.9 - .63*guard + .13*stride
    : .62 + effort*.62 + lift*.22 - guard*(back ? .22 : .36) + .1*stride);
  const lower=sign*(side
    ? -1.66 + effort*2.22 - .14*guard + .06*stride
    : .42 + effort*.84 + lift*1.6 - guard*(back ? -.76 : 1.26) - .06*stride);
  const hd=sleeve.name==='farArm';
  // Three-quarter resident rigs project the far shoulder behind the torso.
  // Bring the braced shoulder forward so the rim clears the body in rear diagonals.
  const shoulder=!hd && diagonal==='ne' && !skin.dress
    ? {...sleeve,x:sleeve.x+sign*size*Math.SQRT1_2*10/96}
    : sleeve;
  layers[arm]=shoulder;
  const {elbow,grip:farHand}=bendArm(layers,arm,hand,upper,lower);
  if(action.action==='guard')rig=guardSword(rig,layers,sign,side,guard);
  const scale=size/157;
  const part=diagonal==='ne' ? skin.shield.backAngle : diagonal==='se' ? skin.shield.frontAngle :
    side ? skin.shield.side : back ? skin.shield.reverse : skin.shield.face;
  const shield={name:'offhand-shield',part,...farHand,
    rotation:sign*((side ? .12 : -.14)*(1-guard)-.36*effort+stride*.065),
    scaleX:sign*scale*(1-tuck*(side ? .1 : .32)),scaleY:scale,alpha:1};
  layers.splice(back?hand:hand+1,0,shield);
  return {...rig,layers,farHand,joints:{...rig.joints,farShoulder:{x:shoulder.x,y:shoulder.y},farElbow:elbow,farHand}};
}
