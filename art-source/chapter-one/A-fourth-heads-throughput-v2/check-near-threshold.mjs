// Freeze the shipped candidate; three groups chosen from actual nearest-margin prior results.
// This is a new spot check, never a replacement for the archived 240-frame regression.
import {createCanvas,loadImage} from '@napi-rs/canvas';import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';import {load} from '../../../tools/workbench/frames.mjs';
import {visibilitySampler} from '../../../.agents/skills/pixel-benchmark/scripts/atom-visibility.mjs';import {rimSampler,rimGate} from './native-scalp-rim.mjs';
import {actionPose,phaseList} from '../../../.agents/skills/pixel-benchmark/scripts/atom-motion-quality.mjs';import {nativeAssetFingerprint} from '../../../.agents/skills/pixel-benchmark/scripts/atom-profile-suite.mjs';
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe}=await load('assets'),{sampleActorRig,drawSkin}=await load('animation');
const image=p=>loadImage('public/assets/'+p),json=p=>JSON.parse(readFileSync('public/assets/'+p)),hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,json);
const previous=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};let skin;try{skin=bindHero(hero)}finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous}const skins=bindResidentLibrary(skin);skins[0]=skin;const sheets={hero,skill:hero,production:await image('actors/production.webp'),assembly:lib,skins};
const here=new URL('./',import.meta.url),reference=JSON.parse(readFileSync(new URL('preview/hair-fit-five-view.json',here))),prior=JSON.parse(readFileSync(new URL('preview/hair-holdout.json',here))),dirs=['down','se','right','ne','up','nw','left','sw'],source=['down','se','right','ne','up','ne','right','se'],actual=['down','right','right','right','up','left','left','left'],vis=visibilitySampler(drawSkin),rim=rimSampler(drawSkin);
const sha=x=>createHash('sha256').update(x).digest('hex'),before=nativeAssetFingerprint(),fitSha=sha(readFileSync(new URL('fit.json',here))),c=createCanvas(320,640),ctx=c.getContext('2d');
const requests=[...['se','sw'].flatMap(d=>[['nico',d,'idle',[.8125,.9375]],['nico',d,'walk',[.625,.8125]],['nico',d,'run',[.625,.8125]]]),['lily','down','idle',[.8125,.9375]],['lily','down','run',[.0625,.1875]]];
const rows=[],sheet=createCanvas(4*174,4*178),g=sheet.getContext('2d');g.fillStyle='#20304a';g.fillRect(0,0,sheet.width,sheet.height);g.font='12px sans-serif';
for(const [id,dir,action,phases] of requests){
 const cell=+Object.keys(lib.cells).find(k=>lib.cells[k].id===id),base=lib.cells[cell],recipe={...base,slots:{...base.slots,face:'dot-'+id+'-face',hair:'dot-'+id+'-hair'}};await lib.prepare(recipe.slots);const assembly=withRecipe(lib,cell,recipe),di=dirs.indexOf(dir),n=lib.bases[base.body].views[source[di]].frames[action].length,contract=reference.rows.find(r=>r.id===id&&r.dir===source[di]);
 function render(phase){
  const pose={dir:actual[di],aimAngle:(2-di)*Math.PI/4,phase:0,...actionPose(action,phase,n)},rig=sampleActorRig({...sheets,assembly},cell,pose,{x:160,y:600},12).live;
  ctx.clearRect(0,0,320,640);drawSkin(ctx,rig);
  const pixels=ctx.getImageData(0,0,320,640).data,layerHash=sha(JSON.stringify(rig.layers.map(l=>[l.name,l.x,l.y,l.rotation,l.scaleX,l.scaleY,l.alpha,l.part?.x,l.part?.y])));
  return {rig,pixelHash:sha(pixels),layerHash};
 }
 const old=prior.results.find(x=>x.id===id).rows.filter(r=>r.dir===dir&&r.action===action).map(x=>({phase:x.phase,...render(x.phase)})),seenPixels=new Set(old.map(x=>x.pixelHash)),seenLayers=new Set(old.map(x=>x.layerHash));
 for(const requested of phases){
  const proposals=[requested,...phaseList(action,'full',n).sort((x,y)=>Math.abs(x-requested)-Math.abs(y-requested))];let selected=null;
  for(const phase of proposals){if(old.some(x=>x.phase===phase))continue;const t=render(phase);if(!seenPixels.has(t.pixelHash)&&!seenLayers.has(t.layerHash)){selected={phase,...t};break;}}
  if(!selected){rows.push({id,dir,action,requested,status:'NOT_COVERED',reason:'no distinct extra real pose'});continue;}
  seenPixels.add(selected.pixelHash);seenLayers.add(selected.layerHash);
  const measured=vis(selected.rig,contract.regions,['hair']).regions,tests=Object.entries(measured).map(([key,r])=>({key,...r,pass:r.faceSupport>=80&&r.outside===0&&Number.isFinite(r.occluded)&&(key.toLowerCase().includes('eye')?r.occluded<=10:key==='mouth'?r.occluded<=2:r.occluded>=96)})),scalpRim=rim(selected.rig),pass=tests.every(t=>t.pass)&&rimGate(scalpRim)==='OBSERVED';
  const i=rows.length;g.drawImage(c,50,110,220,275,(i%4)*174,Math.floor(i/4)*178,174,164);g.fillStyle=pass?'#a3e3b1':'#ffb2a0';g.fillText(id+' '+dir+' '+action+' '+selected.phase.toFixed(3),(i%4)*174+4,Math.floor(i/4)*178+174);
  rows.push({id,dir,action,requested,actualPhase:selected.phase,distinctFromOriginal:true,oldPhases:old.map(x=>x.phase),oldPixelHashes:old.map(x=>x.pixelHash),oldLayerHashes:old.map(x=>x.layerHash),pixelHash:selected.pixelHash,layerHash:selected.layerHash,tests,scalpRim,status:pass?'OBSERVED':'REVIEW'});
 }
}
const after=nativeAssetFingerprint();if(JSON.stringify(before)!==JSON.stringify(after)||fitSha!==sha(readFileSync(new URL('fit.json',here))))throw Error('frozen fit changed during spot check');
const report={schema:'native-near-threshold-sweep-v1',scope:'16 new neighboring native poses distinct by both actual rendered RGBA and layer transforms; selected by phase proximity only before measurement, no refit; not continuous-motion guarantee.',fingerprint:before,fitSha,rows,observed:rows.filter(r=>r.status==='OBSERVED').length,review:rows.filter(r=>r.status==='REVIEW').length,notCovered:rows.filter(r=>r.status==='NOT_COVERED').length};
writeFileSync(new URL('preview/near-threshold-sweep.json',here),JSON.stringify(report,null,2)+'\n');writeFileSync(new URL('preview/near-threshold-sweep.png',here),sheet.toBuffer('image/png'));console.log({observed:report.observed,review:report.review,notCovered:report.notCovered,checks:rows.map(r=>({id:r.id,dir:r.dir,action:r.action,requested:r.requested,actual:r.actualPhase,status:r.status,minRim:r.scalpRim?.coverage,maxEye:r.tests?Math.max(...r.tests.filter(t=>t.key.toLowerCase().includes('eye')).map(t=>t.occluded)):null}))});
