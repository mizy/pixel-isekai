import fs from 'node:fs';import assert from 'node:assert/strict';import path from 'node:path';
import {runnerImport} from 'vite';
const repo=process.cwd(),output=process.env.RETURN_STUDY_DIR;assert.ok(output,'Set RETURN_STUDY_DIR to an output directory');
const {createValleyQuery}= (await runnerImport(path.resolve(repo,'src/world/index.ts'),{configFile:false})).module;
const {VALLEY_HUNTS,VALLEY,TILE}= (await runnerImport(path.resolve(repo,'src/data/index.ts'),{configFile:false})).module;
const ranges={spawn:224,sight:112,playerRadius:6,step:2};
const center=([x,y])=>[(x+.5)*TILE,(y+.5)*TILE];
const hunts=VALLEY_HUNTS.map(h=>({kind:h.kind,tile:[h.tx,h.tz],position:center([h.tx,h.tz])}));
const nearest=(x,y)=>hunts.map(h=>({kind:h.kind,distance:Math.hypot(x-h.position[0],y-h.position[1])})).sort((a,b)=>a.distance-b.distance)[0];
const key=p=>p.join(',');
function staging(q,point,halfWidth=24,halfDepth=16){
 const [x,y]=center(point);let samples=0,blocked=0,enrollment=0,min=Infinity,kind=null;
 for(let dx=-halfWidth;dx<=halfWidth;dx+=2)for(let dy=-halfDepth;dy<=halfDepth;dy+=2){
  samples++;if(q.circleBlocked(x+dx,y+dy,6))blocked++;
  const n=nearest(x+dx,y+dy);if(n.distance<=224)enrollment++;
  if(n.distance<min){min=n.distance;kind=n.kind}
 }
 return {halfWidth,halfDepth,samples,blocked,enrollment,minDistance:min,margin:min-224,closest:kind};
}
function measure(q,cells){
 let samples=0,blocked=0,enrollment=0,min=Infinity,closest=null,firstEnrollment=null;
 const terrain={};
 for(const tile of cells){const k=q.tileKindAt(...tile);terrain[k]=(terrain[k]??0)+1}
 for(let i=1;i<cells.length;i++){
  const [x,y]=center(cells[i-1]),[xx,yy]=center(cells[i]),n=Math.ceil(Math.hypot(xx-x,yy-y)/2);
  for(let j=0;j<=n;j++){
   const X=x+(xx-x)*j/n,Y=y+(yy-y)*j/n;samples++;if(q.circleBlocked(X,Y,6))blocked++;
   const p=nearest(X,Y);if(p.distance<min){min=p.distance;closest=p.kind}
   if(p.distance<=224){enrollment++;if(!firstEnrollment)firstEnrollment={x:X,y:Y,nearest:p}}
  }
 }
 return {steps:cells.length-1,samples,blocked,enrollment,minDistance:min,margin:min-224,closest,firstEnrollment,terrain,cells};
}
function pathTo(q,end,avoidHunts){
 const start=[VALLEY.destination.tx,VALLEY.destination.tz],front=[start],prev=new Map([[key(start),null]]);let head=0;
 const radius=6;
 function validEdge(a,b){
  const [x,y]=center(a),[xx,yy]=center(b),steps=Math.ceil(Math.hypot(xx-x,yy-y)/2);
  for(let i=0;i<=steps;i++){const X=x+(xx-x)*i/steps,Y=y+(yy-y)*i/steps;if(q.circleBlocked(X,Y,radius)||(avoidHunts&&nearest(X,Y).distance<=224))return false;}
  return true;
 }
 while(head<front.length){
  const a=front[head++];if(key(a)===key(end))break;
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const b=[a[0]+dx,a[1]+dy];if(b[0]<0||b[1]<0||b[0]>=q.width/TILE||b[1]>=q.height/TILE||prev.has(key(b))||!validEdge(a,b))continue;
    prev.set(key(b),a);front.push(b);
  }
 }
 if(!prev.has(key(end)))return null;
 const cells=[];for(let x=end;x;x=prev.get(key(x)))cells.push(x);cells.reverse();
 return measure(q,cells);
}
const candidates=[];
for(let x=70;x<=76;x++)for(let y=48;y<=53;y++)candidates.push([x,y]);
const states=[false,true].map(bridgeRestored=>{
 const q=createValleyQuery(bridgeRestored);
 const rows=candidates.map(tile=>({tile,world:center(tile),terrain:q.tileKindAt(...tile),centerBlocked:q.circleBlocked(...center(tile),6),nearest:nearest(...center(tile)),staging:staging(q,tile)}));
 const selected=[[75,53],[75,49],[75,48],[74,48],[73,48],[72,48],[71,48],[70,48]];
 const paths=selected.map(tile=>({tile,normal:pathTo(q,tile,false),avoidEnrollment:pathTo(q,tile,true)}));
 // Same true route to 75,48, then walk west along the original grass row.
 // The other 22-step BFS route approaches through an original ruined work area.
 const eastern=paths.find(p=>key(p.tile)==='75,48').avoidEnrollment;
 assert.ok(eastern);
 const viaEastGrass=measure(q,[...eastern.cells,[74,48],[73,48],[72,48],[71,48]]);
 assert.equal(viaEastGrass.steps,22);assert.equal(viaEastGrass.blocked,0);assert.equal(viaEastGrass.enrollment,0);
 return {bridgeRestored,rows,paths,viaEastGrass};
});
assert.equal(states.length,2);
const evidence={scope:'Read-only original terrain plus exact current hunt home radii; no actual building, interaction/door, dynamic hunt, Knight placement or game changes.',source:'21c50534c54fa582100457dee1f390f790c794ea shared runtime base 3c79f867',ranges,hunts,rectangle:'candidate study checks hypothetical center staging +/-24px X +/-16px Y on 2px grid; not final collision or trigger.',states};
fs.writeFileSync(path.join(output,'staging-scan.json'),JSON.stringify(evidence,null,2)+'\n');
for(const s of states){
 console.log('bridge',s.bridgeRestored,'east grass',s.viaEastGrass.terrain,s.viaEastGrass.margin);
 for(const tile of [[75,53],[75,49],[75,48],[74,48],[73,48],[72,48],[71,48],[70,48]]){
  const r=s.rows.find(x=>key(x.tile)===key(tile)),p=s.paths.find(x=>key(x.tile)===key(tile));
  console.log(tile, 'center margin',Math.round(r.nearest.distance-224),'rect margin',r.staging.margin.toFixed(2),'blocked',r.staging.blocked,'enrollment',r.staging.enrollment,'path',p.normal?.steps,p.normal?.enrollment,'avoid',p.avoidEnrollment?.steps);
 }
}
