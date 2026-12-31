import { sample } from 'mz-animate/core';
import { actorProduction } from '../../../src/assets/index.ts';
import { swordClip } from '../../art/hero-four/sword.mjs';
import { starfall, swingPose } from '../../art/one-hand/starfall.mjs';
import rigs from './sword-rigs.json' with {type:'json'};

import { pursuit } from '../../art/one-hand/pursuit.mjs';
export const templates={starfall,pursuit};
export const formName=id=>({base:'基础 · 三连',fire:'火球三分',frost:'冰环'})[id]??templates[id].name;
const angles={down:90,up:-90,right:0,se:45,ne:-45};
const mirror={left:'right',sw:'se',nw:'ne'};
function compile(step,stage,dir) {
  const poses=Array.from({length:21},(_,i)=>swingPose(step,(i-10)/10).body);
  const rig={...rigs[dir],clips:{cut:swordClip(dir,stage,poses)}};
  const parts=new Map(actorProduction.clips[dir+'-cut0'][0].map(([id])=>[actorProduction.parts[id].id,id]));
  return poses.map((_,i)=>{
    const pose=sample(rig,'cut',40*i);
    if(pose.errors.length)throw Error(pose.errors.join(', '));
    return pose.layers.map(layer=>{
      const id=parts.get(layer.id);
      if(id===undefined)throw Error(dir+' 未绑定 '+layer.id);
      return [id,...layer.m,layer.matrix[0],layer.matrix[3],layer.px/2,layer.py/2,layer.color[3]]
        .map(n=>Math.round(n*10000)/10000);
    });
  });
}
export function templateClips(template,speed,miss=false) {
  return template.steps.map((step,stage)=>{
    if(miss)step={...step,trait:{...step.trait,hold:0}};
    const tracks=new Map();
    return {...step,id:'cut'+stage,stage,duration:(step.dur+step.trait.hold)/speed,
      phase(t) {
        const elapsed=t*(step.dur+step.trait.hold);
        if(Math.abs(elapsed-step.hitAt)<1e-12)return 0;
        const raw=elapsed<step.hitAt ? elapsed/step.hitAt-1 :
          Math.max(0,elapsed-step.hitAt-step.trait.hold)/(step.dur-step.hitAt);
        return step.ease?.(Math.max(-1,Math.min(1,raw)))??raw;
      },
      motion(view,phase) {
        const dir=mirror[view]??view;
        if(!tracks.has(dir))tracks.set(dir,compile(step,stage,dir));
        const {body,blade,aim}=swingPose(step,phase);
        return {body,frames:tracks.get(dir),blade:blade+aim*angles[dir]*Math.PI/180};
      },
    };
  });
}
