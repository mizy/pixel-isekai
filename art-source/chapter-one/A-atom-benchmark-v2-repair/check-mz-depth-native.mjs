// Candidate-only experiment using MZ Animate P0 depth. Never switches the game's
// runtime solver or changes any asset/geometry/legacy benchmark rule.
import assert from 'node:assert/strict';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync} from 'node:fs';
import {load} from '../../../tools/workbench/frames.mjs';
import {rasterizer} from '../../../.agents/skills/pixel-benchmark/scripts/atom-layers.mjs';
import {armReview} from '../../../.agents/skills/pixel-benchmark/scripts/atom-arms.mjs';
import {sample as solve,inspectMotion} from 'mz-animate';
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe,assemblyBase}=await load('assets');
const {sampleActorRig,drawSkin}=await load('animation');
const image=p=>loadImage('public/assets/'+p),json=p=>JSON.parse(readFileSync('public/assets/'+p));
const hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,json);
const prev=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};
let skin;try{skin=bindHero(hero);}finally{if(prev===undefined)delete globalThis.document;else globalThis.document=prev;}
const skins=bindResidentLibrary(skin);skins[0]=skin;
const sheets={hero,skill:hero,production:await image('actors/production.webp'),assembly:lib,skins};
const dirs=['down','se','right','ne','up','nw','left','sw'], nativeDirs=['down','right','right','right','up','left','left','left'];
const ids=['roland','ranger','bain','forest_hunter'],raster=rasterizer(drawSkin);
const board=createCanvas(6*192,ids.length*192),ctx=board.getContext('2d');ctx.fillStyle='#20304a';ctx.fillRect(0,0,board.width,board.height);ctx.fillStyle='white';ctx.font='12px sans-serif';
const sprite=createCanvas(192,192),s=sprite.getContext('2d');
const zoom=createCanvas(6*192,ids.length*192),z=zoom.getContext('2d');z.imageSmoothingEnabled=false;z.fillStyle='#20304a';z.fillRect(0,0,zoom.width,zoom.height);z.fillStyle='white';z.font='12px sans-serif';
function pixels(rig){s.clearRect(0,0,192,192);drawSkin(s,rig);return Buffer.from(s.getImageData(0,0,192,192).data)}
const errors=r=>r.problems.filter(p=>p.severity==='error').map(p=>p.bone+'/'+p.reason).sort();
function actual(cell,recipe,i,stride){
 const a=withRecipe(lib,cell,{...recipe,slots:recipe.slots});
 return sampleActorRig({...sheets,assembly:a},cell,{dir:nativeDirs[i],aimAngle:((2-i)*Math.PI)/4,moving:true,sprint:true,phase:0,stride,time:0},{x:96,y:164},3).live;
}
function depthCandidate(rig,i,reverse=false){
 const layers=rig.layers,body=layers.findIndex(l=>l.name==='body'||/^skirt\d*$/.test(l.name));
 assert(body>=0);
 const away=[];
 if(i===4){
  for(const side of ['near','far']){
   const hand=layers.find(l=>l.name===side+'Hand'),opposite=layers.find(l=>l.name===(side==='near'?'farHand':'nearHand'));
   if(hand&&opposite&&Math.abs(hand.scaleY/opposite.scaleY)<.94)away.push(side+'Hand');
  }
 }
 if(!away.length)return {rig,order:[],issues:[],moved:0};
 const bones={},parts=[],tracks={},order=[],affected=[];
 for(const [ix,l] of layers.entries()){
  const key='layer'+ix;
  bones[key]=[null,l.x,l.y,1];parts.push({id:key,bone:key,pivot:[0,0]});
  let z=ix;
  if(away.includes(l.name)&&ix>body){z=reverse?layers.length+ix:body-.5+ix/(10*layers.length);affected.push(key);order.push([key,'layer'+body]);}
  tracks[key+'.depth']=[[0,z]];
 }
 const project={bones,chains:[],parts,order:Object.keys(bones),clips:{run:{duration:1000,tracks,motion:{}}}};
 const pose=solve(project,'run',0),issues=inspectMotion(project,'run',0,pose,{order});
 const arranged=layers.map((l,ix)=>({layer:l,ix,z:pose.depth['layer'+ix]})).sort((a,b)=>a.z-b.z||a.ix-b.ix);
 assert(arranged.every(x=>Number.isFinite(x.z)),'MZ native depth did not resolve');
 return {rig:{...rig,layers:arranged.map(x=>x.layer)},order,issues,moved:affected.length};
}
const reports=[];
for(const [row,id] of ids.entries()){
 const cell=+Object.keys(lib.cells).find(k=>lib.cells[k].id===id),recipe=lib.cells[cell];
 const phases=new Set([.25,.75]);for(const v of Object.values(lib.bases[assemblyBase(recipe.body)].views))for(let f=0;f<v.frames.run.length;f++)phases.add(f/v.frames.run.length);
 const record={id,frames:0,beforeErrorFrames:0,afterErrorFrames:0,originalBadRecovered:0,newErrorFrames:0,nonBackPixelIdentical:0,negativeReproduced:0,negativeEngineOrderIssues:0,changed:0,rows:[]};
 let example=0;
 for(const stride of phases)for(let i=0;i<8;i++){
  const rig=actual(cell,recipe,i,stride),before=errors(armReview(raster(rig),dirs[i],true)),candidate=depthCandidate(rig,i),after=errors(armReview(raster(candidate.rig),dirs[i],true));
  const same=pixels(rig).equals(pixels(candidate.rig));
  assert(candidate.rig.layers.every(l=>rig.layers.includes(l)),'geometry / source changed');
  record.frames++;if(before.length)record.beforeErrorFrames++;if(after.length)record.afterErrorFrames++;
  if(before.length&&!after.length)record.originalBadRecovered++;
  if(after.some(e=>!before.includes(e)))record.newErrorFrames++;
  if(i!==4&&same)record.nonBackPixelIdentical++;if(!same)record.changed++;
  let negative=null;
  if(before.some(x=>x.includes('hand-over-torso'))){
   const inverted=depthCandidate(rig,i,true);
   const errs=errors(armReview(raster(inverted.rig),dirs[i],true));
   negative={errors:errs,issues:inverted.issues.map(x=>x.code)};
   if(errs.some(x=>x.includes('hand-over-torso')))record.negativeReproduced++;
   if(negative.issues.includes('order'))record.negativeEngineOrderIssues++;
   if(example<2){for(const [j,f] of [rig,candidate.rig,inverted.rig].entries()){ctx.save();ctx.translate((example*3+j)*192,row*192);drawSkin(ctx,f);ctx.fillText([id+' before','MZ depth candidate','inverted control'][j],6,15);ctx.restore();s.clearRect(0,0,192,192);drawSkin(s,f);z.drawImage(sprite,72,85,48,48,(example*3+j)*192+24,row*192+24,144,144);z.fillText([id+' before','MZ depth candidate','inverted control'][j],(example*3+j)*192+6,row*192+15);}example++;}
  }
  record.rows.push({direction:dirs[i],stride,before,after,negative,moved:candidate.moved,mzIssues:candidate.issues.map(x=>x.code),pixelIdentical:same});
 }
 reports.push(record);
}
assert.equal(reports.reduce((n,r)=>n+r.frames,0),512);assert.equal(reports.reduce((n,r)=>n+r.beforeErrorFrames,0),26);assert(reports.every(r=>r.afterErrorFrames===0&&r.newErrorFrames===0&&r.negativeReproduced===r.beforeErrorFrames&&r.negativeEngineOrderIssues===r.beforeErrorFrames&&r.rows.every(x=>!x.mzIssues.length)));assert.equal(reports.reduce((n,r)=>n+r.nonBackPixelIdentical,0),448);
const out=new URL('./preview/',import.meta.url);
writeFileSync(new URL('mz-depth-candidate.json',out),JSON.stringify({scope:'Candidate-only real native renderer; MZ sample/inspectMotion depth, unchanged geometry/runtime/legacy threshold',records:reports},null,2)+'\n');
writeFileSync(new URL('mz-depth-candidate.png',out),board.toBuffer('image/png'));
writeFileSync(new URL('mz-depth-candidate-zoom.png',out),zoom.toBuffer('image/png'));
console.log(reports.map(({rows,...r})=>r));
