import { bendArm } from './arm';
import { oblique, sampleAction, type FramePose } from '../transitions/action';
import type { articulateHumanoid } from './humanoid';

type Rig=ReturnType<typeof articulateHumanoid>;
type Posture=readonly [number,number,number,number,number,number];
// Absolute upper-arm, forearm and sword angles for the close and distant arms.
// Elbows stay bent in guard. Both points face the opponent on separate lines.
const ready:Posture=Object.freeze([-12,-92,112, -54,-119,56]);
const strokes:readonly (readonly Posture[])[]=Object.freeze([
  [ready,[-62,-157,9,-34,-104,82],[-84,-96,91,-25,-114,56],
    [-40,-61,148,-37,-122,68],ready],
  [ready,[-18,-115,67,-6,-51,156],[-13,-96,119,-87,-95,86],
    [-24,-86,111,-118,-134,28],ready],
  [ready,[-70,-149,13,-9,-41,154],[-103,-103,106,-63,-84,68],
    [-22,-59,147,-110,-139,31],ready],
] as const);
const times=Object.freeze([-1,-.48,0,.27,1]);
function sample(stage:number,t:number){
  const keys=strokes[stage]??strokes[0];
  const n=times.findIndex(k=>k>=t);
  if(n<=0)return ready;
  const u=(t-times[n-1])/(times[n]-times[n-1]);
  const w=u*u*(3-2*u);
  return keys[n].map((v,i)=>keys[n-1][i]+w*(v-keys[n-1][i]));
}

export function pairedSwords(rig:Rig,p:FramePose):Rig{
  const action=sampleAction(p);
  if(p.customClip||action.action==='cast')return rig;
  const side=action.view==='side',sign=p.dir==='left'?-1:1;
  const diagonal=oblique(p),back=p.dir==='up';
  const stage=p.stage??0;
  const phase=action.action==='strike'?p.strike??-1:-1;
  const gait=action.action==='walk'?Math.sin(action.phase*Math.PI*2)*6:0;
  const layers=rig.layers.slice();
  function apply(t:number){
    const track=sample(stage,t);
    function arm(near:boolean){
      const k=near?'near':'far';
      const shoulder=layers.findIndex(l=>l.name===k+'Arm'||l.name===k+'-sleeve');
      const hand=layers.findIndex(l=>l.name===k+'Hand'||l.name===k+'-glove'||(near&&l.name==='fist'));
      const blade=layers.findIndex(l=>l.name===k+'-blade');
      if(Math.min(shoulder,hand,blade)<0)return;
      const offset=near?0:3,rad=Math.PI/180;
      const spread=near?1:-1;
      const turn=side?sign:spread;
      const upper=side?track[offset]+gait*spread+(diagonal==='ne'&&near?-14:0):-(18+Math.abs(track[offset])*.22);
      const lower=side?track[offset+1]+gait*spread:-24+track[offset+1]*.18;
      const {elbow,grip}=bendArm(layers,shoulder,hand,turn*upper*rad,turn*lower*rad);
      const skew=diagonal==='se'?28:diagonal==='ne'?-28:0;
      const bearing=side?track[offset+2]+skew:back?41+(track[offset+2]-90)*.42:139+(track[offset+2]-90)*.38;
      const rotation=turn*bearing*rad;
      const sword={...layers[blade],...grip,rotation};
      layers[blade]=sword;
      const length=(sword.part.tipLength??sword.part.pivotY)*sword.scaleY;
      return {grip,elbow,sword,tip:{x:grip.x+Math.sin(rotation)*length,y:grip.y-Math.cos(rotation)*length}};
    }
    return {near:arm(true),far:arm(false)};
  }
  const echoes=rig.echoes.map(edge=>{
    if(edge.sampledStrike===undefined)return edge;
    const prev=apply(edge.sampledStrike);
    const sample=stage===1?prev.far:prev.near;
    return sample?{...edge,...sample.grip,rotation:sample.sword.rotation}:edge;
  });
  const {near,far}=apply(phase);
  if(!near||!far)return rig;
  const tip=near.tip;
  return {...rig,layers,echoes,nearHand:near.grip,farHand:far.grip,tip,cast:tip,
    joints:{...rig.joints,nearHand:near.grip,farHand:far.grip,nearElbow:near.elbow,farElbow:far.elbow,tip}};
}
