import { airborneGrip } from './jump-strike';
import { dualStance } from './dual-stance';
import type { Point } from './pose';
import { bendArm } from './arm';
import { oblique, sampleAction, type FramePose } from '../transitions/action';
import type { articulateHumanoid, SkinLayer } from './humanoid';

type Rig=ReturnType<typeof articulateHumanoid>;
type Posture=readonly [number,number,number,number,number,number];
// Absolute upper-arm, forearm and sword angles for the close and distant arms.
// Elbows stay bent in guard. Both points face the opponent on separate lines.
const ready:Posture=Object.freeze([17,-67,103, -56,-113,69]);
const strokes:readonly (readonly Posture[])[]=Object.freeze([
  [ready,[-82,-134,13,-32,-97,73],[-78,-103,82,15,-75,49],
    [-38,-50,152,-12,-106,68],ready],
  [ready,[22,-94,63,-9,-34,161],[9,-101,40,-76,-96,101],
    [26,-77,93,-121,-158,7],ready],
  [ready,[-107,-137,12,-20,-46,157],[-86,-102,76,-66,-90,118],
    [-24,-61,149,-117,-140,26],ready],
] as const);
const aerial:readonly Posture[]=Object.freeze([
  ready,[-100,-125,19,-51,-87,147],[-99,-104,96,-83,-102,67],
  [-41,-68,144,-109,-131,25],ready,
] as const);
const times=Object.freeze([-1,-.48,0,.27,1]);
function sample(stage:number,t:number,air:boolean){
  const keys=air?aerial:strokes[stage]??strokes[0];
  const n=times.findIndex(k=>k>=t);
  if(n<=0)return ready;
  const u=(t-times[n-1])/(times[n]-times[n-1]);
  // Keep angular speed through contact, easing only into the extremes.
  const w=n===2?u*u:n===3?u*(2-u):u*u*(3-2*u);
  return keys[n].map((v,i)=>keys[n-1][i]+w*(v-keys[n-1][i]));
}

export function pairedSwords(rig:Rig,p:FramePose,feet:Point):Rig{
  const action=sampleAction(p);
  if(p.customClip||action.action==='cast')return rig;
  const side=action.view==='side',sign=p.dir==='left'?-1:1;
  const diagonal=oblique(p),back=p.dir==='up';
  const gripPose=airborneGrip(p);
  const stage=gripPose.stage??0;
  const phase=action.action==='strike'||p.jumpAttack?gripPose.strike??-1:-1;
  const gait=action.action==='walk'?Math.sin(action.phase*Math.PI*2)*6:0;
  const layers=rig.layers.slice();
  if(action.action==='idle'||action.action==='strike'||action.action==='jump')dualStance(layers,p,feet,p.jump===undefined?phase:-1,side);
  const breath=action.action==='idle'?Math.sin(action.time*3.8):0;
  const turnWeight=Math.max(0,1-Math.abs(phase)*1.9);
  for(const [i,l] of layers.entries()){
    if(!side||!['nearArm','farArm','near-sleeve','far-sleeve'].includes(l.name))continue;
    const lead=l.name.startsWith('far')?1:-1;
    const twist=(stage===1?.5:1.7)*turnWeight+(p.jumpAttack?.95:0)*(1-turnWeight);
    const scale=Math.abs(l.scaleY)*(l.name.endsWith('Arm')?17:2.7);
    layers[i]={...l,x:l.x+sign*lead*scale*(1-twist)};
  }
  function apply(t:number){
    const track=sample(stage,t,!!p.jumpAttack);
    function arm(near:boolean){
      const k=near?'near':'far';
      const shoulder=layers.findIndex(l=>l.name===k+'Arm'||l.name===k+'-sleeve');
      const hand=layers.findIndex(l=>l.name===k+'Hand'||l.name===k+'-glove'||(near&&l.name==='fist'));
      const blade=layers.findIndex(l=>l.name===k+'-blade');
      if(Math.min(shoulder,hand,blade)<0)return;
      const offset=near?0:3,rad=Math.PI/180;
      const spread=near?1:-1;
      const turn=side?sign:spread;
      const upper=side?track[offset]+(gait+breath*2.6)*spread+(diagonal==='ne'&&near?-14:0):-(18+Math.abs(track[offset])*.22);
      const lower=side?track[offset+1]+gait*spread:-24+track[offset+1]*.18;
      const {elbow,grip}=bendArm(layers,shoulder,hand,turn*upper*rad,turn*lower*rad);
      const skew=diagonal==='se'?28:diagonal==='ne'?-28:0;
      const bearing=side?track[offset+2]+skew+breath*2*spread:back?41+(track[offset+2]-90)*.42:139+(track[offset+2]-90)*.38;
      const rotation=turn*bearing*rad;
      const sword={...layers[blade],...grip,rotation};
      layers[blade]=sword;
      const length=(sword.part.tipLength??sword.part.pivotY)*sword.scaleY;
      return {grip,elbow,sword,tip:{x:grip.x+Math.sin(rotation)*length,y:grip.y-Math.cos(rotation)*length}};
    }
    return {near:arm(true),far:arm(false)};
  }
  const trails:SkinLayer[]=[];
  if(p.jumpAttack && phase>-.4 && phase<.16){
    for(const i of [3,2,1]){
      const previous=apply(phase-i*.086);
      for(const arm of [previous.near,previous.far]){
        if(arm)trails.push({...arm.sword,alpha:(4-i)*.075});
      }
    }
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
  return {...rig,layers,echoes:trails.length?trails:echoes,nearHand:near.grip,farHand:far.grip,tip,cast:tip,
    joints:{...rig.joints,nearHand:near.grip,farHand:far.grip,nearElbow:near.elbow,farElbow:far.elbow,tip}};
}
