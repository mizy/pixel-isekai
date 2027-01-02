// Candidate local plane navigation and depth-order oracle; not game runtime.
const within=(p,b,pad=0)=>p[0]>=b[0]+pad&&p[1]>=b[1]+pad&&p[0]<=b[0]+b[2]-pad&&p[1]<=b[1]+b[3]-pad;
const distanceToRect=(p,b)=>Math.hypot(Math.max(b[0]-p[0],0,p[0]-b[0]-b[2]),Math.max(b[1]-p[1],0,p[1]-b[1]-b[3]));
export function walkProof(assembly,points,radius,step=.25){
 if(!Array.isArray(points)||points.length<2||!Number.isFinite(radius)||radius<=0||!Number.isFinite(step)||step<=0||step>.5)throw Error('invalid path sample');
 let collision=0,undeclared=0,inside=0,count=0,minClearance=Infinity;
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i];if(!a.every(Number.isFinite)||!b.every(Number.isFinite))throw Error('invalid point');
  const steps=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/step));
  for(let j=i===1?0:1;j<=steps;j++){
   const p=a.map((v,k)=>v+(b[k]-v)*j/steps);count++;
   const clearance=Math.min(...assembly.collision.map(c=>distanceToRect(p,c)))-radius;minClearance=Math.min(minClearance,clearance);
   if(clearance<0)collision++;
   if(within(p,assembly.footprint)){
    inside++;if(!assembly.walkable.some(w=>within(p,w,0)))undeclared++;
   }
  }
 }
 // Distance to a rectangle is 1-Lipschitz. Between neighboring samples
 // at most step/2 from one of the two samples; enough positive margin
 // proves continuous collision clearance for the declared fixed local plane.
 const continuousCollisionClear=minClearance>step/2;
 return {status:collision||undeclared||!inside||!continuousCollisionClear?'REVIEW':'OBSERVED',count,inside,collision,undeclared,minClearance,step,continuousCollisionClear};
}
export function depthPhase(y,policy){
 if(!Number.isFinite(y)||!Number.isFinite(policy?.frontSortGroundY)||!Number.isFinite(policy?.behindSortGroundY)||policy.behindSortGroundY>=policy.frontSortGroundY)throw Error('invalid depth policy');
 return y>=policy.frontSortGroundY?'front':y<=policy.behindSortGroundY?'behind':'inside';
}
