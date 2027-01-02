// Diagnostic only. Independent expectation from native costumeLayers formula:
// hideHair helmet drawn at y - 32*(frame.w*scale/1130), face at +14 units.
// A raw bare-head-to-hat anchor distance is not a registration invariant.
import assert from 'node:assert/strict';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync} from 'node:fs';
import {load} from '../../../tools/workbench/frames.mjs';
import {rasterizer,union,distance} from '../../../.agents/skills/pixel-benchmark/scripts/atom-layers.mjs';
import {actionPose,motionProfiles,phaseList} from '../../../.agents/skills/pixel-benchmark/scripts/atom-motion-quality.mjs';
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe}=await load('assets');
const {sampleActorRig,drawSkin}=await load('animation');
const image=p=>loadImage('public/assets/'+p),json=p=>JSON.parse(readFileSync('public/assets/'+p));
const hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,json);
const prev=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};
const skin=bindHero(hero);if(prev===undefined)delete globalThis.document;else globalThis.document=prev;
const skins=bindResidentLibrary(skin);skins[0]=skin;
const sheets={hero,skill:hero,production:await image('actors/production.webp'),assembly:lib,skins};
const dirs=['down','se','right','ne','up','nw','left','sw'],native=['down','se','right','ne','up','ne','right','se'],actual=['down','right','right','right','up','left','left','left'];
const c=createCanvas(192,192),ctx=c.getContext('2d'),board=createCanvas(150+8*132,3*3*160),g=board.getContext('2d');g.fillStyle='#20304a';g.fillRect(0,0,board.width,board.height);g.font='13px sans-serif';g.fillStyle='white';
const hosts=['male','female','sturdy'].map(body=>({cell:+Object.keys(lib.cells).find(k=>+k>1&&lib.cells[k].body===body),body}));
const root='art-source/chapter-one/A-atom-benchmark-v2-repair/preview/';
const raster=rasterizer(drawSkin);
await lib.prepare({hat:'roland'});
function sample(cell,slots,i,action,phase,n){
 const host=lib.cells[cell];return sampleActorRig({...sheets,assembly:withRecipe(lib,cell,{...host,slots})},cell,{dir:actual[i],aimAngle:(2-i)*Math.PI/4,phase:0,...actionPose(action,phase,n)},{x:96,y:164},3);
}
function residual(target,ctrl,unit,piece){
 if(!piece.hideHair)return {pending:'not declared as a helmet'};
 const hat=target.layers.find(l=>l.name==='hat'),head=ctrl.layers.find(l=>l.name==='head'),fittedHead=target.layers.find(l=>l.name==='head');
 assert(hat&&head&&fittedHead);
 const observed={dx:hat.x-head.x,dy:hat.y-head.y},expected={dx:0,dy:-32*unit};
 const faceObserved={dx:fittedHead.x-head.x,dy:fittedHead.y-head.y},faceExpected={dx:0,dy:14*unit};
 return {observed,expected,rawDistance:Math.hypot(observed.dx,observed.dy),residual:Math.hypot(observed.dx-expected.dx,observed.dy-expected.dy),faceResidual:Math.hypot(faceObserved.dx-faceExpected.dx,faceObserved.dy-faceExpected.dy)};
}
function render(rig,x,y){ctx.clearRect(0,0,192,192);drawSkin(ctx,rig);g.drawImage(c,25,40,142,142,x,y,128,145);}
const records=[];
for(const [j,h] of hosts.entries()){
 let count=0,maxRaw=0,maxResidual=0,maxFace=0,minNegative=Infinity,missingHair=true,negCount=0;const sampleRows=[];
 for(let i=0;i<8;i++){
  const body=h.body==='sturdy'?'male':h.body,piece=lib.items[native[i]].hat.roland.head;assert.equal(piece.hideHair,true);
  for(const action of Object.keys(motionProfiles.full)){
   const n=lib.bases[body].views[native[i]].frames[action]?.length;if(!n)continue;
   for(const [f,phase] of phaseList(action,'full',n).entries()){
    const a=sample(h.cell,{},i,action,phase,n),b=sample(h.cell,{hat:'roland'},i,action,phase,n);assert(a.live&&b.live);
    const unit=b.frame.w*3/1130,p=residual(b.live,a.live,unit,piece);
    maxRaw=Math.max(maxRaw,p.rawDistance);maxResidual=Math.max(maxResidual,p.residual);maxFace=Math.max(maxFace,p.faceResidual);missingHair&&=!b.live.layers.some(l=>l.name==='hair');count++;
    // Explicit wrong output: shift the real rendered hat layer down four
    // normalized pixels. Same native texture/layers, real renderer, not a hand-drawn test.
    const neg={...b.live,layers:b.live.layers.map(l=>l.name==='hat'?{...l,y:l.y+4}:l)};
    const bad=residual(neg,a.live,unit,piece);minNegative=Math.min(minNegative,bad.residual);if(bad.residual>1)negCount++;
    if(action==='run'&&f===Math.floor(n*.25)){
      render(a.live,150+i*132,(j*3)*160);render(b.live,150+i*132,(j*3+1)*160);render(neg,150+i*132,(j*3+2)*160);
      g.fillText(dirs[i],190+i*132,(j*3+2)*160+157);
      sampleRows.push({direction:dirs[i],phase,...p,negativeResidual:bad.residual});
    }
   }
  }
 }
 for(const [k,label] of ['bare head','declared helm','negative +4px'].entries()){g.fillText(h.body,5,(j*3+k)*160+52);g.fillText(label,5,(j*3+k)*160+74);}
 assert.equal(missingHair,true);assert(maxResidual<1e-6);assert(maxFace<1e-6);assert(minNegative>3.999);assert.equal(negCount,count);
 records.push({body:h.body,frames:count,negativeDetected:negCount,helmetHairPolicy:missingHair,maxRaw,maxResidual,maxFace,minNegative,sampleRows});
}
writeFileSync(root+'helmet-intent-native.png',board.toBuffer('image/png'));
writeFileSync(root+'helmet-intent-native.json',JSON.stringify({reference:'Existing costumeLayers native authored offsets only, no comparison to concept art or target self-calibration',status:'diagnosis, not approved gate',records},null,2)+'\n');console.log(records.map(({body,frames,negativeDetected,maxRaw,maxResidual,maxFace,minNegative})=>({body,frames,negativeDetected,maxRaw,maxResidual,maxFace,minNegative})));
