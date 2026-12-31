// Right-facing study. Distances in review canvas units, not game tiles.
export const travel=[20,14,33,28];
const leg=336*38.25*2.6/1130;
function ease(x){
  const t=Math.max(0,Math.min(1,x));
  return t*t*(3-2*t);
}
export function advance(i,phase,distance=travel[i],height=[2,3,5,21][i]){
  const u=1+Math.min(0,phase);
  const progress=ease((u-[.13,.08,.22,.21][i])/[.83,.87,.75,.77][i]);
  const air=Math.sin(Math.PI*progress);
  return {x:distance*progress,y:-height*air};
}
export function footwork(i,phase,body,options){
  const u=1+Math.min(0,phase);
  const {x}=options?.offset(phase)??advance(i,phase);
  const distance=options?.distance??travel[i];
  const lead=ease((u-.06)/.8),rear=ease((u-.28)/.72);
  // Separate toe-off and landing. Cancel root travel while each boot bears weight.
  const stride=options?.start??[0,.57,.48,.7][i],land=options?.land??[.57,.61,.79,.8][i];
  if(phase<=0){
    body.stride=stride+(land-stride)*lead+(distance*lead-x)/leg;
    body.lift=(distance?.23:stride?0:.12)*Math.sin(Math.PI*lead);
    body.rearStride=(distance*rear-x)/leg;
    body.rearLift=(distance?(i===3?.39:.22):0)*Math.sin(Math.PI*rear);
  }else{
    const close=ease((phase-.32)/.68);
    body.stride=land+((options?.end??[.57,.48,.7,0][i])-land)*close;
    body.lift=(options&&land!==options.end?.13:[0,.06,.05,.15][i])*Math.sin(Math.PI*close);
  }
}
