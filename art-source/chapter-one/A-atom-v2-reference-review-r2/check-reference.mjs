import assert from 'node:assert/strict';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {load} from '../../../tools/workbench/frames.mjs';
import {visibilitySampler,regionsFromExpression,visibilityMeasures} from '../../../.agents/skills/pixel-benchmark/scripts/atom-visibility.mjs';
import {referenceFingerprint,loadReferenceApprovals} from '../../../.agents/skills/pixel-benchmark/scripts/atom-reference-approval.mjs';
const root=new URL('./preview/',import.meta.url);const q=JSON.parse(readFileSync(new URL('standard-full.json',root)));
const revision=execFileSync('git',['-C','node_modules/mz-animate','rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(revision,q.animationRevision);assert.equal(referenceFingerprint(revision),q.digest,'current native reference changed; review packet must be updated');
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe,assemblyBase,faceExpressions}=await load('assets');
const {sampleActorRig,drawSkin,paintActorPortrait}=await load('animation');
const image=p=>loadImage('public/assets/'+p),json=p=>JSON.parse(readFileSync('public/assets/'+p));
const hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,json);const prev=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};
let skin;try{skin=bindHero(hero)}finally{if(prev===undefined)delete globalThis.document;else globalThis.document=prev;}const skins=bindResidentLibrary(skin);skins[0]=skin;
const sheets={hero,skill:hero,production:await image('actors/production.webp'),assembly:lib,skins};
const vis=visibilitySampler(drawSkin),c=createCanvas(400,400),ctx=c.getContext('2d'),board=createCanvas(3*260,3*224),g=board.getContext('2d');g.fillStyle='#20304a';g.fillRect(0,0,board.width,board.height);g.fillStyle='white';g.font='14px sans-serif';g.imageSmoothingEnabled=true;
const records=[];
for(const [j,body] of q.bodyScope.entries()){
 const cell=q.hosts[j],base=lib.cells[cell],hair=assemblyBase(base.body)==='male'?'umber':'wine',slots={...base.slots,hair};delete slots.face;delete slots.hat;
 const recipe={...base,slots};await lib.prepare(slots);const local={...sheets,assembly:withRecipe(lib,cell,recipe)};
 const regions=regionsFromExpression(faceExpressions.parts[assemblyBase(base.body)]);assert(regions);
 const frame=()=>sampleActorRig(local,cell,{dir:'down',phase:0,moving:false,stride:0,time:.43},{x:160,y:600},12).live;
 function portrait(col,label){ctx.clearRect(0,0,400,400);assert(paintActorPortrait(ctx,local,cell,'speak','好',1,.25,0,0,400));g.drawImage(c,260*col+34,j*224+22,192,192);g.fillText(label,260*col+10,j*224+17);}
 const good=vis(frame(),regions,['hair']);portrait(0,body+' standard proposed');
 const p=lib.items.down.hair[hair].head,original=p.box.slice();
 let bad,badMeasurements;
 try{
  const [x,y,w,h]=original;p.box=[x+w*.14,y+75,w*.72,h*.92];
  bad=vis(frame(),regions,['hair']);badMeasurements=visibilityMeasures(bad,body+'/negative',{enforce:true,eyeLimit:10});
  portrait(1,'intentional bad anchor');
 }finally{p.box=original;}
 const restored=vis(frame(),regions,['hair']);assert.deepEqual(restored,good);
 portrait(2,'restored (same source)');
 const goodMeasure=visibilityMeasures(good,body+'/positive',{enforce:true,eyeLimit:10});
 assert(!goodMeasure.pending.length&&!goodMeasure.measurements.some(m=>m.hard));
 assert(badMeasurements.measurements.some(m=>m.hard),'bad control not rejected '+body);
 records.push({body,host:cell,role:base.id,hair,regions,good,bad,restored:JSON.stringify(restored)===JSON.stringify(good),positiveHard:goodMeasure.measurements.filter(x=>x.hard).length,negativeHard:badMeasurements.measurements.filter(x=>x.hard).length});
}
writeFileSync(new URL('assembled-controls.png',root),board.toBuffer('image/png'));
const packet={schema:'atom-reference-review-packet-v2',status:'PENDING_EXPLICIT_USER_APPROVAL',referenceDigest:q.digest,animationRevision:revision,scope:'adult face/hair only; not all other actor slots, child, equipment, terrain or formal runtime',proposedEntries:[{digest:q.digest,slots:['face','hair'],profiles:['quick'],bodyScope:['male','female']},{digest:q.digest,slots:['face','hair'],profiles:['batch','full'],bodyScope:['male','female','sturdy']}],actualProposedControls:records,manifestApprovalCount:loadReferenceApprovals().approved.length,ruleDelta:'Old reference 99e6d512... -> current. Existing native hideHair helmet -32*unit corrected from raw displacement to expected residual; same zero-residual thresholds, missing scale PENDING. No face/hair threshold lowered. Current reference independently bound to actual code and MZ revision.',runtimeBoundary:'Four legacy ATM-007 roles remain failed in official runtime even though isolated MZ candidate fixes 26/26 frames.',note:'Proposal only. The actual approval manifest must remain unchanged until user explicitly approves this precise digest and both ordered scopes.'};
writeFileSync(new URL('reference-proposal.json',root),JSON.stringify(packet,null,2)+'\n');
console.log(records.map(x=>({body:x.body,positive:x.positiveHard,negative:x.negativeHard,good:Object.fromEntries(Object.entries(x.good.regions).map(([k,v])=>[k,v.occluded])),bad:Object.fromEntries(Object.entries(x.bad.regions).map(([k,v])=>[k,v.occluded]))})));
