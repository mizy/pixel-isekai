import { ACTION_SAMPLING } from '../../data';
import type { FramePose } from '../transitions/action';
import { chain } from './arm-chain';
import type { articulateHumanoid } from './humanoid';
import type { Point } from './pose';

function ease(t:number){
  const x=Math.max(0,Math.min(1,t));
  return x*x*(3-2*x);
}

// Draw both palms together, lead with the shoulder, then let the elbow absorb recoil.
// Keep the hips planted and constrain both wrists to the actual costume's arm lengths.
export function throwFlame(rig:ReturnType<typeof articulateHumanoid>,pose:FramePose,feet:Point){
  const t=pose.cast??0,release=ACTION_SAMPLING.castWindup;
  const load=ease(t/(release*.48)),push=ease((t/release-.48)/.52);
  const recover=ease((t-release-.06)/(1-release-.06));
  const coil=load*(1-push),drive=push*(1-recover);
  const kick=Math.sin(Math.PI*ease((t-release)/.115));
  const angle=pose.aimAngle??({right:0,left:Math.PI,up:-Math.PI/2,down:Math.PI/2}[pose.dir]);
  const x=Math.cos(angle),y=Math.sin(angle),side=x<-.01?-1:1;
  const lean=x*(.24*drive-.17*coil-.13*kick);
  const layers=rig.layers.slice();
  const pivot=feet.y+(rig.chest.y-feet.y)*.62;
  function turn(p:Point){
    const dx=p.x-feet.x,dy=p.y-pivot;
    return {x:feet.x+dx*Math.cos(lean)-dy*Math.sin(lean),y:pivot+dy*Math.cos(lean)+dx*Math.sin(lean)};
  }
  for(const [i,l] of layers.entries()){
    if(/^(near|far)($|Boot|Shoe|-leg|-boot)/.test(l.name))continue;
    layers[i]={...l,...turn(l),rotation:l.rotation+lean};
  }
  const chest=turn(rig.chest);
  function reach(key:'near'|'far',start:Point){
    // Some coats have a separate sleeve between the elbow and the palm.
    const cuff=layers.findIndex(l=>l.name===key+'Sleeve-cuff');
    const palm=layers.findIndex(l=>l.name===key+'Hand');
    const split=cuff>=0&&palm>=0;
    const work=split?layers.map((l,i)=>i===palm?{...l,name:'palm'}:i===cuff?{...l,name:key+'Hand'}:l):layers;
    const wrist=turn(start),arm=chain(work,key,wrist);
    if(!arm)return;
    const near=key==='near',r=arm.length;
    const stretch=near ? .68+.53*drive-.2*kick : .7-1.25*drive;
    const goal={
      x:chest.x+r*(x*stretch+(near?1:-1)*side*.28),
      y:arm.shoulder.y+r*(.31-.45*coil+(near?y*.86-.44:.38)*drive-.14*kick),
    };
    const blend=(1-recover)*load;
    const hand=arm.reachable({x:wrist.x+(goal.x-wrist.x)*blend,y:wrist.y+(goal.y-wrist.y)*blend});
    const elbow=arm.solve(hand,near?side:-side);
    if(split){
      const upper=layers.findIndex(l=>l.name===key+'Arm');
      if(upper>=0)layers[upper]=work[upper];
      const sleeve=layers[cuff],tip=layers[palm],delta=work[cuff].rotation-sleeve.rotation;
      const dx=tip.x-sleeve.x,dy=tip.y-sleeve.y;
      layers[cuff]={...work[cuff],name:sleeve.name};
      layers[palm]={...tip,rotation:tip.rotation+delta,
        x:elbow.x+dx*Math.cos(delta)-dy*Math.sin(delta),y:elbow.y+dx*Math.sin(delta)+dy*Math.cos(delta)};
    }
    return {hand,elbow,r};
  }
  const near=reach('near',rig.nearHand),far=reach('far',rig.farHand);
  if(!near||!far)return rig;
  const nearHand=near.hand,farHand=far.hand;
  const cast={
    x:nearHand.x+(farHand.x-nearHand.x)*.5*(1-push)+near.r*x*.17,
    y:nearHand.y+(farHand.y-nearHand.y)*.5*(1-push)+near.r*(y*.17-.14*coil),
  };
  return {...rig,layers,chest,nearHand,farHand,cast,
    joints:{...rig.joints,nearHand,farHand,nearElbow:near.elbow,farElbow:far.elbow}};
}
