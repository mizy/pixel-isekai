import { weaponStage } from '../../../src/data/index.ts';
import { starfall } from '../../art/one-hand/starfall.mjs';
import { pursuit } from '../../art/one-hand/pursuit.mjs';
import { footwork,advance } from '../../art/one-hand/advance.mjs';

// Hip travel, compression, trunk, striking upper arm / forearm, support arm, blade.
// The exit is also the next wind-up's starting pose. Angles are local to right-facing art.
const rest=[0,0,0,3,-9,3,126];
const cuts={
  sword:[
    ['右剑斜切',12,0,[-42,52,-20,-74,-155,-102,-12],[90,41,21,-84,-96,-36,90],[119,82,29,-41,-50,-110,161],[68,70,14,-23,-42,-125,147]],
    ['左剑反挑',14,1,[30,109,29,26,-15,-132,198],[116,42,8,-76,-99,-60,90],[102,8,-16,-145,-162,48,-16],[40,24,-17,-118,-162,56,4]],
    ['双剑交剪',23,3,[-55,81,-26,-138,-205,4,-46],[143,49,28,-86,-92,-84,90],[171,112,40,-42,-57,-132,153],rest],
  ],
  spear:[
    ['探步平刺',11,2,[-61,49,-9,12,-89,-61,78],[110,47,17,-86,-94,-44,90],[135,56,24,-88,-90,-43,92],[30,40,4,-34,-84,-46,88]],
    ['沉肩进刺',16,2,[-40,106,17,30,-85,-32,110],[152,95,32,-91,-88,-39,90],[177,99,38,-91,-92,-45,87],[61,75,14,-33,-73,-31,108]],
    ['拧腰横扫',19,0,[-77,99,-29,-106,-167,-67,-24],[141,58,27,-86,-92,-45,90],[165,103,37,-31,-59,-28,150],rest],
  ],
  staff:[
    ['开步横扫',9,0,[-54,77,-25,-102,-181,-38,-12],[89,62,18,-82,-93,-49,90],[131,96,32,-33,-61,-28,153],[74,80,17,-15,-53,-27,141]],
    ['反撩回扫',10,1,[22,128,26,34,-13,-5,184],[100,42,9,-75,-99,-42,90],[99,12,-17,-139,-174,-61,-20],[45,24,-15,-131,-156,-73,-24]],
    ['压身劈扫',16,3,[-62,24,-28,-149,-206,-88,-64],[148,78,31,-85,-97,-43,90],[157,137,46,-28,-42,-3,163],rest],
  ],
  fist:[
    ['垫步直拳',8,2,[-17,56,-12,10,-136,-44,51],[82,46,22,-88,-94,18,90],[99,55,27,-84,-87,27,94],[26,47,7,-3,-137,-34,47]],
    ['转髋摆拳',9,0,[-36,82,-21,43,-119,-73,8],[111,69,26,-72,-110,23,90],[118,78,33,-96,-132,44,62],[51,67,19,-55,-136,-30,51]],
    ['蹬地上勾',12,1,[17,143,32,47,-13,-51,166],[106,41,8,-58,-123,57,67],[97,3,-17,-111,-166,72,5],rest],
  ],
  bow:[
    ['举弓速射',0,2,[12,41,9,-56,-88,-94,21],[19,32,-4,-88,-91,21,0],[-6,28,-10,-92,-99,58,-5],[5,32,0,-71,-94,-23,8]],
    ['压弓连射',0,2,[37,84,13,-49,-85,-76,28],[43,71,5,-91,-88,34,0],[21,68,-5,-98,-91,69,-9],[13,47,1,-81,-92,-26,4]],
    ['满弦贯射',0,2,[42,62,18,-35,-82,-83,32],[-11,38,-13,-93,-89,56,0],[-43,24,-21,-109,-106,83,-15],rest],
  ],
};
const key=(phase,[x,y,pitch,arm,elbow,off,blade],stride,aim,drag)=>[
  phase,x,y,pitch,arm,elbow,off,drag,stride,0,pitch*.72,arm*.67,elbow-arm+9,blade,aim,
];
const ease=p=>p<0?(1+p)**1.46-1:1-(1-p)**1.5;

function basic(def,kind){
  return cuts[kind].map(([name,distance,reaction,wind,contact,follow,end],i)=>{
    const {dur,hitAt}=weaponStage(def,i);
    const last=i===2,bow=kind==='bow';
    const stride=bow?.3:.54+i*.105;
    const start=bow?[...rest.slice(0,6),36]:rest;
    const keys=[
      key(-1,i?cuts[kind][i-1][6]:start,i?(bow?.3:.54+(i-1)*.105):0,i?.52:0,0),
      key(last?-.39:-.55,wind,stride*.7,.68,20),
      key(0,contact,stride,1,-32),
      key(.23,follow,stride,.94,-55),
      key(1,last?start:end,last?0:stride,last?0:.52,0),
    ];
    return {name,dur,hitAt,flight:bow?.085:0,keys,distance,reaction,ease,color:last?def.color:def.accent,
      effect:bow?'arrow':reaction===2?'thrust':reaction===3?'fall':'arc',
      trait:{hold:bow?0:[.019,.027,.052][i],trailStart:-.48,trailEnd:.36,charge:last,echo:last}};
  });
}
export function weaponForm(def,kind,id){
  const advanced=id==='pursuit';
  const selected=advanced?pursuit:id==='starfall'?starfall:null;
  const steps=selected?.steps??(kind==='single'?[0,1,3].map((n,i)=>({
    ...starfall.steps[n],...weaponStage(def,i),name:['横斩','反挑','蓄力下劈'][i],
    distance:[11,13,19][i],reaction:[0,1,3][i],
    keys:n===3?[[ -1,...starfall.steps[1].keys.at(-1).slice(1)],...starfall.steps[n].keys.slice(1)]:starfall.steps[n].keys,
  })):basic(def,kind));
  const total=steps.length;
  return {steps:steps.map((step,i)=>{
    const distance=step.distance??[12,10,22,13][i];
    const last=i===total-1;
    const reaction=typeof step.reaction==='number'?step.reaction:i;
    const tier=advanced?2:selected?1:0;
    const offset=step.offset??(phase=>advance(i,phase,distance,kind==='bow'?0:last?4:1));
    const start=steps[(i+total-1)%total].keys.at(-1)[8];
    const end=step.keys.at(-1)[8];
    const land=step.keys.find(k=>k[0]===0)[8];
    return {...step,kind,last,tier,distance,offset,reaction,
      reach:({sword:62,spear:117,staff:98,fist:42,bow:138})[kind]??(def.id==='iron_sword'?74:69),
      recoil:steps[i+1]?.distance??(last?(kind==='bow'?0:18):[10,22,13][i]),
      ease:step.ease??ease,
      color:kind==='single'&&!selected?(last?def.accent:def.color):step.color,
      footwork:step.footwork??((p,b)=>footwork(i,p,b,{distance,start,end,land,offset})),
      trait:{...step.trait,charge:last&&kind!=='fist',echo:last||step.trait.echo},
    };
  })};
}
