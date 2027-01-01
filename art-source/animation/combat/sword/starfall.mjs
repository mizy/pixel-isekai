import { pose } from './body.mjs';

// Phase, hip travel/compression, torso, upper/lower arm, free arm, scarf,
// planted stride, sole lift, front roll, front arm/elbow, blade, facing weight.
const rest=[0,0,0,3,-9,3,0, 0,0,0,0,0,126,0];
const low=[92,77,21,-28,-42,48,-24, .57,0,16,32,15,147,.64];
const high=[50,12,-14,-126,-159,56,-36, .48,0,-14,-92,12,-14,.68];
const point=[112,55,18,-64,-85,42,-30, .7,0,13,-32,10,87,.9];
export const starfall={
  name:'星落 · 四连',
  steps:[
    {name:'踏步斜斩',dur:.34,hitAt:.148,effect:'arc',trait:{trailStart:-.53,trailEnd:.30,hold:.018},color:'#42dfff',keys:[
      [-1,...rest],
      [-.62,-66,66,-21,-54,-156,-34,19,.14,.16,-18,-101,52,-5,.56],
      [-.29,2,48,-6,-104,-141,-14,12,.43,.11,-6,-97,23,21,.86],
      [0,99,38,22,-86,-93,51,-26,.57,0,12,-42,14,90,1],
      [.26,134,88,33,-37,-51,72,-46,.57,0,24,12,26,143,.88],
      [1,...low],
    ]},
    {name:'回身上挑',dur:.31,hitAt:.105,effect:'arc',trait:{trailStart:-.48,trailEnd:.44,hold:.016},color:'#8497ff',keys:[
      [-1,...low],
      [-.54,39,113,30,18,-19,-32,5,.57,0,21,48,-12,178,.68],
      [0,121,35,10,-75,-94,26,-25,.61,0,-7,-18,-31,90,1],
      [.32,128,4,-13,-126,-153,68,-48,.6,.02,-21,-79,-13,2,.88],
      [.65,76,10,-19,-141,-171,62,-41,.52,.03,-19,-104,3,-28,.7],
      [1,...high],
    ]},
    {name:'穿星突刺',dur:.35,hitAt:.151,effect:'thrust',trait:{trailStart:-.31,trailEnd:.19,hold:.022,echo:true},color:'#69faff',keys:[
      [-1,...high],
      [-.56,-30,63,-12,42,-92,-36,14,.28,.16,-17,-71,94,74,.73],
      [-.29,8,74,-4,26,-96,-10,9,.45,.12,-8,-52,63,91,.88],
      [0,159,70,31,-86,-90,70,-40,.79,0,17,-52,12,90,1],
      [.25,185,81,34,-88,-84,82,-55,.79,0,22,-46,9,93,1],
      [1,...point],
    ]},
    {name:'星落重劈',dur:.68,hitAt:.33,effect:'fall',trait:{trailStart:-.35,trailEnd:.24,hold:.052,echo:true,charge:true},color:'#ffaf45',keys:[
      [-1,...point],
      [-.64,-42,24,-18,-146,-214,-42,10,.39,.13,-16,-145,31,-31,.52],
      [-.38,-69,12,-26,-157,-221,-86,32,.37,.12,-22,-164,27,-53,.6],
      [-.18,1,18,-12,-139,-170,-63,17,.58,.09,-12,-134,25,-12,.8],
      [0,146,82,31,-80,-93,34,-46,.8,0,18,-52,9,90,1],
      [.15,173,122,44,-40,-55,78,-66,.8,0,29,15,20,151,.88],
      [.36,160,112,38,-36,-53,63,-39,.8,0,27,23,17,147,.8],
      [.72,49,28,12,-22,-36,32,16,.32,.09,10,4,9,129,.32],
      [1,...rest],
    ]},
  ],
};

export function swingPose(step,t) {
  const [,x,y,pitch,upper,lower,off,drag,stride,lift,roll,arm,elbow,blade,aim]=t===1 ? step.keys.at(-1) : pose(step.keys,t);
  const rad=Math.PI/180;
  const body={
    x:x/336,y:y/336,pitch:pitch*rad,drag:drag*rad,arm:(upper-3-pitch)*rad,
    elbow:(lower-upper+12)*rad,off:(off-3-pitch)*rad,bend:-.29*aim,stride,lift,
    shift:roll/118,roll:roll*rad,frontArm:arm*rad,frontElbow:elbow*rad,
    frontOff:(off-3)*.68*rad,open:stride*.42,
  };
  step.footwork?.(t,body);
  return {body,blade:blade*rad,aim};
}
