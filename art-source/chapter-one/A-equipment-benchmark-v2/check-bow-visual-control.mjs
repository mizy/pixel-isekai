// Game sprite rendering only: default built-in animations with real game source.
// No new candidate bow art, physical weapon modelling, or runtime edits.
import assert from 'node:assert/strict';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {runnerImport} from 'vite';
import {resolve} from 'node:path';
import {writeFileSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {bindHero}=await load('src/assets/index.ts'),{sampleActorRig,drawSkin}=await load('src/animation/index.ts'),{WEAPONS}=await load('src/data/index.ts'),{weaponForm}=await load('art-source/animation/combat/weapon-moves.mjs'),{templateClips}=await load('tools/workbench/live/sword-templates.js');
const hero=await loadImage('public/assets/web/dawn-hero.webp'),production=await loadImage('public/assets/actors/production.webp'),before=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};let skin;
try{skin=bindHero(hero)}finally{if(before===undefined)delete globalThis.document;else globalThis.document=before;}
const sheets={hero,skill:hero,skins:[skin],production},dirs=['right','se','down','sw','left','nw','up','ne'],phases=[{id:'start',strike:-.68},{id:'held',strike:0},{id:'after',strike:.16}],W=192,H=192,origin={x:96,y:160};
const overlays=new Set(['bow-top','bow-bottom','shaft','arrowhead']),rows=[],board=createCanvas(8*W,6*H),g=board.getContext('2d');g.fillStyle='#20304a';g.fillRect(0,0,board.width,board.height);g.fillStyle='white';g.font='13px sans-serif';
function frame(rig){const c=createCanvas(W,H),ctx=c.getContext('2d');drawSkin(ctx,rig);return {c,data:ctx.getImageData(0,0,W,H).data};}
let w=0;
for(const def of WEAPONS.filter(w=>w.family==='bow')){
 const clips=templateClips(weaponForm(def,'bow','base'),def.speed);
 for(const clip of clips)for(const [i,dir] of dirs.entries())for(const [j,p] of phases.entries()){
  const pose={dir:'down',aimAngle:i*Math.PI/4,weapon:def.id,phase:0,time:0,stage:clip.stage,strike:p.strike,swordMotion:clip.motion(dir,p.strike)};
  const rig=sampleActorRig(sheets,0,pose,origin,2.6).live,names=rig.layers.map(l=>l.name),full=frame(rig),base=frame({...rig,layers:rig.layers.filter(l=>!overlays.has(l.name))});
  const parts=names.filter(n=>overlays.has(n)),body=names.includes('near-blade');assert(body&&parts.includes('bow-top')&&parts.includes('bow-bottom'));assert.equal(parts.includes('shaft'),j!==2);
  let changed=0,opaque=0;for(let k=0;k<full.data.length;k+=4){if(full.data[k+3])opaque++;if(full.data.slice(k,k+4).some((v,offset)=>v!==base.data[k+offset]))changed++;}
  assert(opaque>100,'actual native game frame empty');
  rows.push({asset:def.id,stage:clip.stage,direction:dir,phase:p.id,visualBodyPresent:body,visualOverlayNames:parts,fullOpaquePixels:opaque,overlayPixelContribution:changed,reviewOnly:changed===0,hash:createHash('sha256').update(full.data).digest('hex')});
  if(clip.stage===0){const y=(w*3+j)*H;g.drawImage(full.c,i*W,y);g.fillText(def.id+' '+p.id+' '+dir,i*W+4,y+15);}
 }
 w++;
}
assert.equal(rows.length,144);const source=readFileSync('src/animation/skeletal/bow.ts','utf8'),summary={schema:'bow-default-visual-control-v1',scope:'Two actual existing default game sprite sets, fixed 3 representative presentation phases, 3 existing clips and eight directions. Visual native raster only; no game physics or real-world weapon instructions.',count:rows.length,defaultControl:rows.every(r=>r.overlayPixelContribution>0)?'OBSERVED':'REVIEW',observedOverlayContributions:rows.filter(r=>r.overlayPixelContribution>0).length,zeroOverlayReview:rows.filter(r=>r.overlayPixelContribution===0).length,defaultArrowsObserved:rows.filter(r=>r.visualOverlayNames.includes('shaft')).length,afterWithoutArrow:rows.filter(r=>r.phase==='after'&&!r.visualOverlayNames.includes('shaft')).length,existingTest:'tests/integration/weapon-studio.test.mjs: 两把弓八向三段',candidate:{status:'NOT_COVERED',reason:'Current built-in artwork overlay conditions suppress default visual string/arrow layers when heldArt replacement is present. No declared independent candidate overlay contract or approved new bow artwork; default observations do not certify that replacement path.',sourceSha256:createHash('sha256').update(source).digest('hex'),sourceGuardObserved:source.includes('if(!p.heldArt)')&&source.includes('t>=-.69&&t<=0&&!p.heldArt')},rows};
assert(summary.candidate.sourceGuardObserved);const out=new URL('preview/',import.meta.url);writeFileSync(new URL('bow-default-visual-control.json',out),JSON.stringify(summary,null,2)+'\n');writeFileSync(new URL('bow-default-visual-control.png',out),board.toBuffer('image/png'));console.log({...summary,rows:undefined});
