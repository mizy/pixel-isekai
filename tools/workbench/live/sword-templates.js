import {templates} from '../../../art-source/animation/combat/templates.mjs';
import {swingPose} from '../../../art-source/animation/combat/sword/starfall.mjs';
import {weaponTrack} from '../../../src/assets/index.ts';
export {templates};
export const formName=id=>({base:'基础 · 三连',neutral:'无属性 · 魔法三连',fire:'火球三连',frost:'冰环'})[id]??templates[id].name;
const angles={down:90,up:-90,right:0,se:45,ne:-45};
const mirror={left:'right',sw:'se',nw:'ne'};
export function templateClips(template,speed,miss=false) {
  const track=template.track??'study/'+Object.keys(templates).find(id=>templates[id]===template);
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
        if(!tracks.has(dir))tracks.set(dir,weaponTrack(track,stage,dir));
        const {body,blade,aim}=swingPose(step,phase);
        return {body,frames:tracks.get(dir),blade:blade+aim*angles[dir]*Math.PI/180};
      },
    };
  });
}
