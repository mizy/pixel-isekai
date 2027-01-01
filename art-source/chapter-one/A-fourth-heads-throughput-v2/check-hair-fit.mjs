// Five independently authored directional source ROI contracts, actual native fitting.
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync} from 'node:fs';
import {load} from '../../../tools/workbench/frames.mjs';
import {visibilitySampler} from '../../../.agents/skills/pixel-benchmark/scripts/atom-visibility.mjs';
import {rimSampler} from './native-scalp-rim.mjs';
import {headBoxCandidate} from '../../../.agents/skills/pixel-benchmark/scripts/atom-head-fit.mjs';
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe}=await load('assets');const {sampleActorRig,drawSkin}=await load('animation');
const image=p=>loadImage('public/assets/'+p),json=p=>JSON.parse(readFileSync('public/assets/'+p));const hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,json);const prev=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};let skin;try{skin=bindHero(hero)}finally{if(prev===undefined)delete globalThis.document;else globalThis.document=prev}const skins=bindResidentLibrary(skin);skins[0]=skin;const sheets={hero,skill:hero,production:await image('actors/production.webp'),assembly:lib,skins};
const here=new URL('./',import.meta.url),ids=['lily','nico'],views=['down','se','right','ne','up'],actual=['down','right','right','right','up'];
const paired=JSON.parse(readFileSync('.agents/skills/pixel-benchmark/scripts/atom-semantic-contracts.json')).pairedFront,initial=JSON.parse(readFileSync(new URL('fit.json',here)));
const vis=visibilitySampler(drawSkin),rim=rimSampler(drawSkin),measureRows=[],fit={};
const board=createCanvas(5*196,4*220),g=board.getContext('2d');g.fillStyle='#20304a';g.fillRect(0,0,board.width,board.height);g.font='13px sans-serif';
const c=createCanvas(320,640),ctx=c.getContext('2d');
function draw(r,i,j,label){ctx.clearRect(0,0,320,640);drawSkin(ctx,r);g.drawImage(c,50,110,220,270,j*196,i*220,196,208);g.fillStyle='white';g.fillText(label,j*196+5,i*220+14);}
for(const [a,id] of ids.entries()){
 const cell=+Object.keys(lib.cells).find(k=>lib.cells[k].id===id),recipe={...lib.cells[cell],slots:{...lib.cells[cell].slots,face:'dot-'+id+'-face',hair:'dot-'+id+'-hair'}};await lib.prepare(recipe.slots);fit[id]={};
 for(const [di,dir] of views.entries()){
  const part=lib.items[dir].hair[recipe.slots.hair].head,base=part.box.slice();
  const front=paired.find(p=>p.actor===id).regions;
  // Source marks from actual 200px grid, not guessed from a frontal landmark.
  const protect=dir==='down'?front:dir==='se'?{nearEye:id==='lily'?[.55,.53,.09,.065]:[.57,.55,.09,.065],farEye:[.90,.55,.05,.055],mouth:[.72,.82,.08,.025]}:dir==='right'?{nearEye:[.78,.54,.06,.055],mouth:[.85,.82,.04,.025]}:{};
  const covered={crown:[.50,.09,.18,.045],upperScalp:[.50,.15,.28,.07],crownLeft:[.22,.20,.095,.06],crownRight:[.78,.20,.095,.06],...(dir==='up'?{backScalp:[.50,.75,.20,.06],lowerBack:[.50,.87,.16,.05]}:{}),...(dir==='right'||dir==='ne'?{rearScalp:[.18,.40,.08,.09]}:{})};
  const regs={...protect,...covered};
  const rig=()=>sampleActorRig({...sheets,assembly:withRecipe(lib,cell,recipe)},cell,{dir:actual[di],aimAngle:(2-di)*Math.PI/4,phase:0,moving:false,stride:0,time:.43},{x:160,y:600},12).live;
  function probe(box){part.box=box;const r=rig(),m=vis(r,regs,['hair']).regions,good=Object.values(m).every(v=>v.faceSupport>=80&&v.outside===0&&Number.isFinite(v.occluded));const rimResult=rim(r);return {m,rim:rimResult,eligible:good&&rimResult.support>=80&&rimResult.coverage>=99&&Object.keys(protect).every(k=>m[k].occluded<=(k==='mouth'?2:10))&&Object.keys(covered).every(k=>m[k].occluded>=96),r};}
  const init=probe(base);draw(init.r,a*2,di,id+' '+dir+' before');
  const candidates=[],seen=new Set(),start=performance.now();
  function tryFit(sx,sy,dy,dx){
   const box=headBoxCandidate(base,{sx,sy,dy,dx}),key=JSON.stringify(box);if(seen.has(key))return;seen.add(key);
   const q=probe(box),cost=Math.abs(dx)*.4+Math.abs(dy)*.15+Math.abs(sx-1)*40+Math.abs(sy-1)*40;
   if(q.eligible)candidates.push({sx,sy,dy,dx,box,cost,m:q.m,rim:q.rim});
  }
  tryFit(1,1,0,0);for(const sx of [1,1.06,1.12,1.18,1.24])for(const sy of [.9,.96,1,1.06,1.12,1.18,1.24])for(const dy of [0,-8,-16,-24,-36,-48,-60])for(const dx of [-10,0,10])tryFit(sx,sy,dy,dx);
  candidates.sort((x,y)=>x.cost-y.cost);const selected=candidates[0];
  const old=initial[id]?.[dir]??[1,0,1,0],next=selected?[old[0]*selected.sx,old[1]+selected.dy*1.16,old[2]*selected.sy,old[3]+selected.dx*1.16]:old;
  fit[id][dir]=next;const final=probe(selected?.box??base);draw(final.r,a*2+1,di,id+' '+dir+' '+(selected?'fit':'REVIEW'));
  measureRows.push({id,dir,regions:regs,before:init.m,beforeRim:init.rim,totalCandidates:seen.size,eligible:candidates.length,selected,after:final.m,afterRim:final.rim,fit:next,elapsedMs:performance.now()-start,status:selected?'OBSERVED':'REVIEW'});
  part.box=base;
 }
}
writeFileSync(new URL('preview/hair-fit-five-view.json',here),JSON.stringify({scope:'actual native five directional candidate boxes, front and side face visibility and crown regions; independent of formal score',rows:measureRows,fit},null,2)+'\n');
writeFileSync(new URL('preview/hair-fit-five-view.png',here),board.toBuffer('image/png'));
console.log(measureRows.map(r=>({id:r.id,dir:r.dir,eligible:r.eligible,before:Object.fromEntries(Object.entries(r.before).map(([k,v])=>[k,Math.round(v.occluded??-1)])),after:Object.fromEntries(Object.entries(r.after).map(([k,v])=>[k,Math.round(v.occluded??-1)])),rim:[r.beforeRim.coverage,r.afterRim.coverage],fit:r.fit})));
if(measureRows.every(r=>r.status==='OBSERVED')){if(process.argv.includes('--apply'))writeFileSync(new URL('fit.json',here),JSON.stringify(fit,null,2)+'\n');}else process.exitCode=1;
