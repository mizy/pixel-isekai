import {weaponPose} from '../../data';
import { chain } from './arm-chain';
import { oblique,sampleAction,type FramePose } from '../transitions/action';
import type { articulateHumanoid } from './humanoid';
import type { Point } from './pose';

type Rig=ReturnType<typeof articulateHumanoid>;
const dist=(a:Point,b:Point)=>Math.hypot(b.x-a.x,b.y-a.y);
const ease=(x:number)=>{const u=Math.max(0,Math.min(1,x));return u*u*(3-2*u)};

// Resolve both grips on one shaft after the final HD or resident shoulders are known.
export function carryPolearm(rig:Rig,p:FramePose,feet:Point):Rig{
  const action=sampleAction(p);
  const layers=rig.layers.slice(),index=layers.findIndex(l=>l.name==='near-blade');
  if(index<0||p.customClip||action.action==='cast')return rig;
  const front=chain(layers,'near',rig.nearHand),rear=chain(layers,'far',rig.farHand);
  if(!front||!rear)return rig;
  const blade=layers[index],unit=Math.abs(blade.scaleX),sign=p.dir==='left'?-1:1;
  const diagonal=oblique(p),side=action.view==='side';
  const staff=weaponPose(p.weapon).grip==='staff';
  const stage=p.stage??0;
  const angle=side?sign*(Math.PI/2+(diagonal==='ne'?-1:diagonal==='se'?1:0)*Math.PI/4)
    :p.dir==='up'?0:Math.PI;
  const moving=action.action==='walk';
  const length=Math.min(front.length,rear.length);
  function pose(t:number){
    // Lower the point before extension, pull back level before lifting the butt.
    const level=ease((t+1)/.61)*(1-ease((t-.44)/.56));
    const drive=ease((t+.44)/.44)*(1-ease((t-.12)/.64));
    const sweep=staff?Math.sin(Math.PI*t)*[.96,-1.04,1.26][stage]:
      stage===2?Math.sin(Math.PI*t)*1.05:stage===1?-.11:.06;
    const requested=moving?sign*(.32+.06*Math.sin(action.phase*2*Math.PI)):
      angle*level+sign*sweep*level*(staff||stage===2?1:1-drive);
    // Keep a rigid shaft in profile. Turn through the contact, then
    // lift the point before the trailing end passes the supporting foot.
    const maxDrop=Math.asin(Math.min(1,Math.max(0,(feet.y-front!.shoulder.y-length*.29-unit)/
      (unit*(staff?2.42:2.72)*(blade.part.tipLength??blade.part.pivotY)))));
    const rotation=side&&!diagonal?sign*Math.min(Math.PI/2+maxDrop,sign*requested):requested;
    const dx=Math.sin(rotation),dy=-Math.cos(rotation);
    const origin=front!.shoulder;
    const hand={x:origin.x+length*sign*((side ? .91 : .64)*(1-level)+
        (side ? .19+(staff ? .62 : .75)*drive : .18)*level),
      y:origin.y+length*(-.31*(1-level)+level*(side?(stage===1 ? .28 : .09):.45*dy))};
    // Solve both wrist targets together. Translating the pair keeps both palms on
    // the shaft even as a three-quarter view separates the projected shoulders.
    const back=rear!.shoulder;
    const tipLength=blade.part.tipLength??blade.part.pivotY;
    const span=length*((staff ? .88 : .78)+.21*drive)*(side?1:.78);
    let gap=span;
    const project=(center:Point,r:number)=>{
      const d=dist(hand,center);
      if(d<=r)return;
      hand.x=center.x+(hand.x-center.x)*r/d;
      hand.y=center.y+(hand.y-center.y)*r/d;
    };
    const clearance=()=>Math.min(unit*(staff?2.42:2.72),
      (feet.y-hand.y-unit)/Math.max(.01,dy*tipLength,-dy*13));
    for(let i=0;i<8;i++){
      gap=Math.min(span,Math.max(0,clearance())*11);
      project({x:back.x+gap*dx,y:back.y+gap*dy},rear!.length*.995);
      project(origin,front!.length*.995);
    }
    const scaleY=Math.max(unit*.15,clearance());
    const other={x:hand.x-gap*dx,y:hand.y-gap*dy};
    const tip={x:hand.x+dx*tipLength*scaleY,y:hand.y+dy*tipLength*scaleY};
    return {hand,other,tip,rotation,scaleY};
  }
  const t=action.action==='strike'?p.strike??-1:-1;
  const {hand,other,tip,rotation,scaleY}=pose(t);
  const nearElbow=front.solve(hand,sign),farElbow=rear.solve(other,side?sign:-sign);
  layers[index]={...blade,...hand,scaleY,rotation};
  // The rear glove wraps over the shaft in profile.
  const glove=layers.findIndex(l=>l.name==='farHand'||l.name==='far-glove');
  if(side&&glove>=0&&glove<index){
    const [part]=layers.splice(glove,1);
    layers.splice(index,0,part);
  }
  const echoes=rig.echoes.map(edge=>{
    const prev=pose(edge.sampledStrike??t);
    return {...edge,...prev.hand,scaleY:prev.scaleY,rotation:prev.rotation};
  });
  return {...rig,layers,echoes,nearHand:hand,farHand:other,tip,cast:tip,
    joints:{...rig.joints,nearHand:hand,farHand:other,nearElbow,farElbow,tip}};
}
