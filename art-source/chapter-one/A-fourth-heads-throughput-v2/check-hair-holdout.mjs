import {headOutput} from '../../../.agents/skills/pixel-benchmark/scripts/atom-head-output.mjs';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync} from 'node:fs';
import {load} from '../../../tools/workbench/frames.mjs';
import {visibilitySampler} from '../../../.agents/skills/pixel-benchmark/scripts/atom-visibility.mjs';
import {rimSampler,rimGate} from './native-scalp-rim.mjs';
import {actionPose} from '../../../.agents/skills/pixel-benchmark/scripts/atom-motion-quality.mjs';
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe}=await load('assets'),{sampleActorRig,drawSkin}=await load('animation');
const image=p=>loadImage('public/assets/'+p),json=p=>JSON.parse(readFileSync('public/assets/'+p)),hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,json);
const previous=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};let skin;try{skin=bindHero(hero)}finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous}const skins=bindResidentLibrary(skin);skins[0]=skin;const sheets={hero,skill:hero,production:await image('actors/production.webp'),assembly:lib,skins};
const here=new URL('./',import.meta.url),reference=JSON.parse(readFileSync(new URL('preview/hair-fit-five-view.json',here))),dirs=['down','se','right','ne','up','nw','left','sw'],source=['down','se','right','ne','up','ne','right','se'],actual=['down','right','right','right','up','left','left','left'],actions={idle:[0,.5,.875],walk:[.125,.375,.75],run:[.125,.375,.75],attack:[0,.5,1],cast:[.15,.5,.85]},vis=visibilitySampler(drawSkin),rim=rimSampler(drawSkin);
const results=[],failures=[];
for(const id of ['lily','nico']){
 const cell=+Object.keys(lib.cells).find(k=>lib.cells[k].id===id),base=lib.cells[cell],recipe={...base,slots:{...base.slots,face:'dot-'+id+'-face',hair:'dot-'+id+'-hair'}};await lib.prepare(recipe.slots);
 const assembly=withRecipe(lib,cell,recipe),byView=Object.fromEntries(reference.rows.filter(r=>r.id===id).map(r=>[r.dir,r])),rows=[];
 for(const [di,dir] of dirs.entries())for(const [action,phases] of Object.entries(actions))for(const phase of phases){
  const contract=byView[source[di]],n=lib.bases[base.body].views[source[di]].frames[action].length;
  const pose={dir:actual[di],aimAngle:(2-di)*Math.PI/4,phase:0,...actionPose(action,phase,n)},rig=sampleActorRig({...sheets,assembly},cell,pose,{x:160,y:600},12).live;
  const observed=vis(rig,contract.regions,['hair']).regions;
  const tests=Object.entries(observed).map(([key,r])=>({key,...r,pass:r.faceSupport>=80&&r.outside===0&&Number.isFinite(r.occluded)&&(key.toLowerCase().includes('eye')?r.occluded<=10:key==='mouth'?r.occluded<=2:r.occluded>=96)}));
  const scalpRim=rim(rig);const row={dir,action,phase,tests,scalpRim,pass:tests.length>0&&tests.every(t=>t.pass)&&rimGate(scalpRim)==='OBSERVED'};rows.push(row);if(!row.pass)failures.push({id,...row,tests:tests.filter(t=>!t.pass)});
 }
 const eyes=rows.flatMap(r=>r.tests.filter(t=>t.key.toLowerCase().includes('eye'))),scalp=rows.flatMap(r=>r.tests.filter(t=>!t.key.toLowerCase().includes('eye')&&t.key!=='mouth'));
 results.push({id,frames:rows.length,passed:rows.filter(r=>r.pass).length,maxEye:Math.max(...eyes.map(t=>t.occluded??100)),minScalp:Math.min(...scalp.map(t=>t.occluded??0)),minRim:Math.min(...rows.map(r=>r.scalpRim.coverage)),rows});
}
writeFileSync(headOutput(process.env.DOT_HEAD_RUN,new URL('preview/',here).pathname)+'/hair-holdout.json',JSON.stringify({scope:'actual native eight rendered directions and five actions, source semantic ROI held out from fitting, no formal score',results,failures},null,2)+'\n');
console.log(results.map(({rows,...x})=>x));console.log('failures',failures.slice(0,3));if(failures.length)process.exitCode=1;
