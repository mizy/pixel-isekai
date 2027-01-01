import {templates} from './templates.mjs';
import { weaponStage } from '../../../src/data/index.ts';
import { starfall } from './sword/starfall.mjs';

import { plantFeet } from './weapon-footwork.mjs';
import { advance } from './sword/advance.mjs';

// Hip travel, compression, trunk, striking upper arm / forearm, support arm, blade.
// The exit is also the next wind-up's starting pose. Angles are local to right-facing art.
const rest=[0,0,0,3,-9,3,126];
const cuts={
  sword:[
    ['右剑斜切',12,0,[-36,84,-14,-74,-155,-102,-12],[93,64,24,-84,-96,-36,90],[124,105,32,-41,-50,-110,161],[68,70,14,-23,-42,-125,147]],
    ['左剑反挑',14,1,[23,120,24,26,-15,-132,198],[116,42,8,-76,-99,-60,90],[102,8,-16,-145,-162,48,-16],[40,24,-17,-118,-162,56,4]],
    ['回身交剪',23,3,[-54,94,-22,-138,-205,4,-46],[143,49,28,-86,-92,-84,90],[171,112,40,-42,-57,-132,153],rest],
  ],
  polearm:[
    ['探步平刺',11,2,[-61,49,-9,12,-89,-61,78],[110,47,17,-86,-94,-44,90],[135,56,24,-88,-90,-43,92],[30,40,4,-34,-84,-46,88]],
    ['沉肩进刺',16,2,[-40,106,17,30,-85,-32,110],[152,95,32,-91,-88,-39,90],[177,99,38,-91,-92,-45,87],[61,75,14,-33,-73,-31,108]],
    ['旋身横扫',19,0,[-77,99,-29,-106,-167,-67,-24],[141,58,27,-86,-92,-45,90],[165,103,37,-31,-59,-28,150],rest],
  ],
  fist:[
    ['垫步直拳',8,2,[-17,56,-12,10,-136,-44,51],[82,46,22,-88,-94,18,90],[99,55,27,-84,-87,27,94],[26,47,7,-3,-137,-34,47]],
    ['转髋摆拳',9,0,[-36,82,-21,43,-119,-73,8],[111,69,26,-72,-110,23,90],[118,78,33,-96,-132,44,62],[51,67,19,-55,-136,-30,51]],
    ['蹬地升龙拳',12,1,[17,143,32,47,-13,-51,166],[106,41,8,-58,-123,57,67],[97,3,-17,-111,-166,72,5],rest],
  ],
  bow:[
    ['举弓速射',0,2,[12,41,9,-56,-88,-94,21],[19,32,-4,-88,-91,21,0],[-6,28,-10,-92,-99,58,-5],[5,32,0,-71,-94,-23,8]],
    ['压弓连射',0,2,[37,84,13,-49,-85,-76,28],[43,71,5,-91,-88,34,0],[21,68,-5,-98,-91,69,-9],[13,47,1,-81,-92,-26,4]],
    ['落星箭雨',0,2,[42,62,18,-35,-82,-83,32],[-11,38,-13,-93,-89,56,0],[-43,24,-21,-109,-106,83,-15],rest],
  ],
};
const key=(phase,[x,y,pitch,arm,elbow,off,blade],stride,aim,drag)=>[
  phase,x,y,pitch,arm,elbow,off,drag,stride,0,pitch*.72,arm*.67,elbow-arm+9,blade,aim,
];
const ease=p=>p<0?(1+p)**1.46-1:1-(1-p)**1.5;

function basic(def,kind){
  return cuts[kind].map(([name,distance,reaction,wind,contact,follow,end],i)=>{
    const {dur,hitAt,thrustWidth}=weaponStage(def,i);
    // One two-handed footwork track. The equipment hit shape selects the
    // point or the sweeping edge, including on charged attacks.
    if(kind==='polearm'&&!thrustWidth&&i<2){
      name=i===0?'探步横扫':'沉肩回扫';
      reaction=i===0?0:1;
    }
    const last=i===2,bow=kind==='bow';
    const stride=bow?.3:.54+i*.105;
    const start=kind==='sword'?[6,48,9,17,-67,-56,103]:bow?[...rest.slice(0,6),36]:rest;
    const keys=[
      key(-1,i?cuts[kind][i-1][6]:start,i?(bow?.3:.54+(i-1)*.105):0,i?.52:0,0),
      key(last?-.39:-.55,wind,stride*.7,.68,20),
      key(0,contact,stride,1,-32),
      key(.23,follow,stride,.94,-55),
      key(1,last?start:end,last?0:stride,last?0:.52,0),
    ];
    return {name,dur,hitAt,flight:bow?(last?.18:.085):0,radius:bow&&last?59:0,keys,distance,reaction,ease,color:last?def.color:def.accent,
      effect:bow?'arrow':reaction===2?'thrust':reaction===3?'fall':'arc',
      trait:{hold:bow?0:[.019,.027,.052][i],trailStart:-.48,trailEnd:.36,charge:last,echo:last}};
  });
}
export function weaponForm(def,kind,id){
  const advanced=id==='pursuit';
  const selected=Object.hasOwn(templates,id)?templates[id]:null;
  const steps=selected?.steps??(kind==='single'?[0,1,3].map((n,i)=>({
    ...starfall.steps[n],...weaponStage(def,i),name:['横斩','反挑','蓄力下劈'][i],
    distance:[11,13,19][i],reaction:[0,1,3][i],
    keys:n===3?[[ -1,...starfall.steps[1].keys.at(-1).slice(1)],...starfall.steps[n].keys.slice(1)]:starfall.steps[n].keys,
  })):basic(def,kind));
  const total=steps.length;
  const finishDistance={polearm:30,sword:36,fist:24,single:28,bow:0};
  const travel=i=>!selected&&i===total-1?finishDistance[kind]:steps[i]?.distance;
  return {track:kind+'/'+id,steps:steps.map((step,i)=>{
    const finish=!selected&&i===total-1&&kind!=='bow';
    const distance=travel(i)??[12,10,22,13][i];
    const last=i===total-1;
    const reaction=typeof step.reaction==='number'?step.reaction:i;
    const tier=step.breaker?2:advanced?2:selected?1:last?2:i===1?1:0;
    const offset=step.breaker?step.offset:phase=>advance(i,phase,distance,
      finish&&kind==='sword'?10:advanced&&last?7:0);
    const spin=finish&&(kind==='polearm'||kind==='sword');
    const turn=spin?p=>{
      const u=Math.min(1,Math.max(0,(p+.98)/.98));
      return Math.round(8*u*u*(3-2*u))%8;
    }:step.turn;
    const start=steps[(i+total-1)%total].keys.at(-1)[8];
    const end=step.keys.at(-1)[8];
    const land=step.keys.find(k=>k[0]===0)[8];
    const keys=step.keys.map(row=>{
      if(kind!=='single'||step.breaker)return row;
      const k=row.slice();
      if(Math.abs(k[0])===1&&k[8]===0){
        k[4]=-8;k[5]=-51;k[6]=-21;k[13]=114;
      }
      // Keep the windup outside the head silhouette in profile.
      if(k[4]<-100&&k[13]<20){
        k[4]=Math.max(k[4],-105);
        k[5]=Math.max(k[5],-127);
        k[13]=13+k[13]*.11;
      }
      if(row[0]!==0||step.effect==='thrust')return k;
      // The cut descends past the shoulder. The return passes under the
      // opponent's guard; only the thrust lines up the elbow and point.
      const rising=i===1;
      k[2]=rising?78:last?91:53;
      k[3]=rising?4:last?32:18;
      k[4]=rising?-53:last?-104:-72;
      k[5]=rising?-76:last?-91:-104;
      k[6]=rising?17:last?38:23;
      k[13]=rising?72:last?109:97;
      k[10]=rising?-13:last?18:10;
      return k;
    });
    return {...step,keys,kind,last,tier,distance,offset,reaction,turn,
      airTime:step.breaker&&i===2?(step.dur+step.trait.hold-step.hitAt+steps[3].hitAt)/def.speed:undefined,
      reach:step.breaker?61:({sword:56,polearm:def.family==='staff'?94:112,fist:33,bow:138})[kind]??(def.swordStyle==='crescent'?68:62),
      recoil:step.breaker&&last?66:travel(i+1)??(last?(kind==='bow'?0:18):[10,22,13][i]),
      ease:step.ease??ease,
      color:kind==='single'&&!selected?(last?def.accent:def.color):step.color,
      footwork(p,b){
        plantFeet(b,kind,p,{distance,start,end,land,offset});
        if(finish&&p<0){
          const load=Math.sin(-p*Math.PI)**2;
          b.y+=load*(kind==='fist'?.24:.13);
          b.pitch+=load*(kind==='fist'?.28:-.13);
          b.x-=load*.13;
        }
        if(step.breaker&&last&&p<0){
          const tuck=-offset(p).y/53;
          b.stride+=(.23-b.stride)*tuck;
          b.rearStride+=(-.41-b.rearStride)*tuck;
          b.y+=(.18-b.y)*tuck;
          b.lift+=.38*tuck;
          if(tuck>0)b.rearLift=0;
        }
      },
      trait:{...step.trait,charge:last&&kind!=='fist',echo:last||step.trait.echo},
    };
  })};
}
