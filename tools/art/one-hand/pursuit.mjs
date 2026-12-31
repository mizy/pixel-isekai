import { starfall as original } from './starfall.mjs';
import { advance,footwork,travel } from './advance.mjs';

// Keep shared end poses intact. Push the wind-up and follow-through silhouettes.
const trial=structuredClone(original);
trial.steps.forEach((step,i)=>step.footwork=(phase,body)=>footwork(i,phase,body));
const [slash,rise,stab,fall]=trial.steps;
slash.keys[1].splice(1,3,-45,75,-24);
slash.keys[4].splice(1,3,148,103,37);
rise.keys[1].splice(1,3,55,129,34);
rise.keys[4].splice(1,3,82,-10,-24);
stab.keys[1].splice(1,3,-54,72,-17);
stab.keys[4].splice(1,3,203,93,39);
fall.keys[2].splice(1,3,-84,4,-31);
fall.keys[5].splice(1,3,186,135,47);
const timing=[
  [163,23,159,'斜向后仰'],[118,28,168,'向上弹起'],
  [183,34,195,'直线后退'],[369,75,402,'下压回弹'],
];

trial.name='星落追击 · 四连';
trial.steps.forEach((step,i)=>{
  const [wind,hold,recover,reaction]=timing[i];
  const unit=.86/1000; // Original review timings at iron sword speed.
  step.hitAt=wind*unit;
  step.trait.hold=hold*unit;
  step.dur=(wind+recover)*unit;
  step.reaction=reaction;
  step.distance=travel[i];
  step.offset=phase=>advance(i,phase);
  step.ease=phase=>phase<0?(1+phase)**1.45-1:1-(1-phase)**1.55;
});
export {trial as pursuit};
