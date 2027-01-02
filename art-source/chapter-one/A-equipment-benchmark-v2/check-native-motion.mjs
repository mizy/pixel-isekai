import {equipmentOutput} from '../../../.agents/skills/pixel-benchmark/scripts/atom-equipment-output.mjs';
// Actual game renderer, purely fictional sprite replacement on candidate poses.
// No changes to gameplay registry, existing art, animation runtime or weapon rules.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {runnerImport} from 'vite';
import {inspectMotion} from 'mz-animate';
import {resolve} from 'node:path';
const root=new URL('../',import.meta.url),extra=process.argv[2];
if(extra&&!/^A-[a-z0-9-]+$/i.test(extra))throw Error('explicit asset batch folder required');
const out=equipmentOutput(process.env.DOT_EQUIPMENT_RUN,extra?new URL(extra+'/preview/',root):new URL('./preview/',import.meta.url));
const manifest=JSON.parse(readFileSync(new URL('equipment-visual-quality.json',out)));
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {bindHero}=await load('src/assets/index.ts'),{sampleActorRig,drawSkin,sampleHeroAttack}=await load('src/animation/index.ts'),{WEAPON_BY_ID,weaponStage}=await load('src/data/index.ts');
const hero=await loadImage('public/assets/web/dawn-hero.webp'),production=await loadImage('public/assets/actors/production.webp');
const documentBefore=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};
let skin;try{skin=bindHero(hero)}finally{if(documentBefore===undefined)delete globalThis.document;else globalThis.document=documentBefore;}
const sheets={hero,skill:hero,skins:[skin],production},def=WEAPON_BY_ID.iron_sword;
const sprites=new Map();
for(const r of manifest.items){const folder=new URL(r.folder+'/',root),m=JSON.parse(readFileSync(new URL('asset-manifest.json',folder))).items.find(a=>a.id===r.id);for(const d of r.densities)
 sprites.set(r.id+'/'+d,await loadImage(readFileSync(new URL(m.art?.[String(d)]??m.files[d+'x'],folder))));}
const combos=manifest.pairs.map(p=>{
 const d=p.density,c=createCanvas(64*d,64*d),ctx=c.getContext('2d');ctx.drawImage(sprites.get(p.lower+'/'+d),0,0);ctx.drawImage(sprites.get(p.top+'/'+d),0,0);return {...p,canvas:c};
});
const dirs=['down','se','right','ne','up','nw','left','sw'],times=[.1,.4,.75],W=192,H=192,origin={x:96,y:160};
const frame=createCanvas(W,H),ctx=frame.getContext('2d'),single=createCanvas(W,H),sc=single.getContext('2d');
const preview=createCanvas(W*8,H*2),pc=preview.getContext('2d');pc.fillStyle='#20304a';pc.fillRect(0,0,preview.width,preview.height);pc.fillStyle='white';pc.font='12px sans-serif';
const newIds=new Set(manifest.items.filter(r=>r.folder===extra).map(r=>r.id));
const newCombos=combos.filter(p=>p.density===4&&newIds.has(p.top)&&newIds.has(p.lower));
const newBoard=newCombos.length?createCanvas(8*W,newCombos.length*H):null,nc=newBoard?.getContext('2d');if(nc){nc.fillStyle='#20304a';nc.fillRect(0,0,newBoard.width,newBoard.height);nc.fillStyle='white';nc.font='12px sans-serif';}
const results=[],negatives=[],started=performance.now();
const body=l=>l.layers.filter(x=>!x.name.includes('blade')).map(x=>[x.name,x.x,x.y,x.rotation,x.scaleX,x.scaleY,x.alpha]);
function pixelGrip(rig,layer){
 sc.clearRect(0,0,W,H);drawSkin(sc,{...rig,layers:[layer],trail:0,flash:0,echoes:[]});
 const x=rig.nearHand.x,y=rig.nearHand.y;
 if(x<3||y<3||x>W-3||y>H-3)return null;
 const left=Math.floor(x)-4,top=Math.floor(y)-4,d=sc.getImageData(left,top,9,9).data;let min=Infinity;
 for(let j=0;j<9;j++)for(let i=0;i<9;i++)if(d[(j*9+i)*4+3]>=60)min=Math.min(min,Math.hypot(left+i+.5-x,top+j+.5-y));
 return Number.isFinite(min)?min:null;
}
for(const fam of ['sword','staff']){
 const actions=fam==='sword'?['idle','walk','cut0','cut1','cut2','guard']:['fire','ice'],set=combos.filter(p=>p.family===fam);
 const groups=new Map(set.map(p=>[[p.top,p.lower,p.density].join('/'),{top:p.top,lower:p.lower,density:p.density,frames:0,nonEmpty:0,pixelGripObserved:0,pixelGripMissing:0,maxGrip:0,maxTip:0,maxPixelGrip:0,maxBodyDrift:0,mzIssues:0}]));
 for(let k=0;k<8;k++)for(const action of actions)for(const t of times){
  const stage=fam==='sword'&&action.startsWith('cut')?Number(action.at(-1)):null,split=stage!==null?weaponStage(def,stage):null,duration=split?split.dur/def.speed:action==='walk'?.8:1.2;
  const pose=fam==='sword'?{dir:'down',aimAngle:(2-k)*Math.PI/4,weapon:'iron_sword',phase:0,moving:action==='walk',stride:t,time:t*duration,...(split?{stage,...sampleHeroAttack(t*split.dur,split.hitAt,split.dur)}:{}),...(action==='guard'?{defense:{kind:'guard',progress:t}}:{})}:{dir:'down',aimAngle:(2-k)*Math.PI/4,starStaff:action,cast:t,time:t,phase:0,stride:0,moving:false};
  const base=sampleActorRig(sheets,0,pose,origin,2.6).live;assert(base);
  const ix=base.layers.findIndex(l=>l.name==='near-blade');assert(ix>=0,'native art layer unavailable');
  const bbody=JSON.stringify(body(base));
  for(const [i,p] of set.entries()){
   const d=p.density,part={x:0,y:0,width:64*d,height:64*d,pivotX:32*d,pivotY:(fam==='sword'?38:40)*d,tipLength:(fam==='sword'?28:30)*d,u:0,v:0};
   let rig,layer;
   if(fam==='sword'){rig=sampleActorRig(sheets,0,{...pose,heldArt:{source:p.canvas,density:d,part}},origin,2.6).live;layer=rig.layers.find(l=>l.name==='near-blade');}
   else {const l=base.layers[ix];layer={...l,source:p.canvas,part:{...l.part,...part},scaleX:l.scaleX/d,scaleY:l.scaleY/d};const layers=base.layers.slice();layers[ix]=layer;rig={...base,layers};}
   assert.equal(layer?.source,p.canvas,'actual candidate sprite did not reach native layer');
   const grip=Math.hypot(layer.x-rig.nearHand.x,layer.y-rig.nearHand.y),len=layer.part.tipLength*layer.scaleY,tipPoint=[layer.x+Math.sin(layer.rotation)*len,layer.y-Math.cos(layer.rotation)*len],tip=Math.hypot(tipPoint[0]-rig.tip.x,tipPoint[1]-rig.tip.y);
   const Captured={bones:{hand:[rig.nearHand.x,rig.nearHand.y,0],end:[rig.tip.x,rig.tip.y,0]},points:{grip:[layer.x,layer.y],visualTip:tipPoint},layers:[]},project={chains:[],bones:{},parts:[],clips:{[action]:{}}},rules={sockets:{grip:'hand',visualTip:'end'},tolerance:1e-5};
   const issues=inspectMotion(project,action,t*1000,Captured,rules);
   const actual=groups.get([p.top,p.lower,d].join('/'));
   actual.frames++;actual.maxGrip=Math.max(actual.maxGrip,grip);actual.maxTip=Math.max(actual.maxTip,tip);actual.mzIssues+=issues.length;
   assert.equal(JSON.stringify(body(rig)),bbody,'non-held-art geometry changed');
   ctx.clearRect(0,0,W,H);drawSkin(ctx,rig);
   // Check a real raster sample confirms the candidate art can render and the
   // sprite alpha reaches the authored hand on its own layer, even if the body's
   // hand correctly occludes it in the assembled image.
   const pg=pixelGrip(rig,layer);if(pg===null)actual.pixelGripMissing++;else{actual.pixelGripObserved++;actual.maxPixelGrip=Math.max(actual.maxPixelGrip,pg);}
   if(ctx.getImageData(0,0,W,H).data.some((v,i)=>i%4===3&&v>0))actual.nonEmpty++;
   if(i===0&&action===actions[0]&&t===.4){pc.drawImage(frame,k*W,fam==='sword'?0:H);pc.fillText(fam+' '+dirs[k],k*W+5,(fam==='sword'?0:H)+14);}
   if(nc&&action===actions[0]&&t===.4){const at=newCombos.indexOf(p);if(at>=0){nc.drawImage(frame,k*W,at*H);nc.fillText(p.top+'/'+p.lower,k*W+4,at*H+13);}}
   if(i===0&&k===0&&action===actions[0]&&t===.4){
    const wrong={...Captured,points:{...Captured.points,grip:[layer.x+4,layer.y]}},wrongIssues=inspectMotion(project,action,t*1000,wrong,rules);
    assert(wrongIssues.some(e=>e.code==='attachment'&&e.part==='grip'),'MZ socket negative not detected');
    negatives.push({family:fam,actualExternalPose:true,offsetPx:4,issues:wrongIssues});
   }
  }
 }
 results.push({family:fam,actions,dirs,groups:[...groups.values()]});
}
// Real pixel-only defect: preserve the exact native pivot and MZ external
// attachment geometry, but erase the visible candidate sprite near its hand.
const control=combos.find(p=>p.top==='astral-glass'&&p.lower==='lily-crescent'&&p.density===4);
assert(control);const bad=createCanvas(256,256),bc=bad.getContext('2d');bc.drawImage(control.canvas,0,0);bc.save();bc.globalCompositeOperation='destination-out';bc.beginPath();bc.arc(32*4,38*4,3.5*4,0,Math.PI*2);bc.fill();bc.restore();
const heldPart={x:0,y:0,width:256,height:256,pivotX:128,pivotY:152,tipLength:112,u:0,v:0};
const flat={dir:'down',aimAngle:Math.PI/2,weapon:'iron_sword',phase:0,moving:false,stride:.4,time:.48};
const gripControl=sampleActorRig(sheets,0,{...flat,heldArt:{source:control.canvas,density:4,part:heldPart}},origin,2.6).live,
badRig=sampleActorRig(sheets,0,{...flat,heldArt:{source:bad,density:4,part:heldPart}},origin,2.6).live;
const originalLayer=gripControl.layers.find(l=>l.name==='near-blade'),badLayer=badRig.layers.find(l=>l.name==='near-blade');
assert(badLayer.source===bad);
const goodPixel=pixelGrip(gripControl,originalLayer),badPixel=pixelGrip(badRig,badLayer),badGeometry=Math.hypot(badLayer.x-badRig.nearHand.x,badLayer.y-badRig.nearHand.y);
assert(goodPixel!==null&&goodPixel<=1.5&&(badPixel===null||badPixel>1.5)&&badGeometry<1e-5,'actual alpha gap escaped native pixel grip');
const pixelOnlyNegative={kind:'erase fictional sprite alpha around unchanged hand pivot',goodPixel,badPixel,badGeometry,detected:true};
const measuredMs=performance.now()-started,all=results.flatMap(r=>r.groups);
const summary={scope:'Actual current game native candidate draw with cross-paired original pixels. Sword uses existing heldArt; staff candidate art-only layer swap uses existing native pose. External captured socket/tip facts audited through current MZ inspectMotion; no gameplay integration or official runtime switch.',frames:all.reduce((n,r)=>n+r.frames,0),pairs:all.length,allNativeNonEmpty:all.every(r=>r.nonEmpty===r.frames),mzIssues:all.reduce((n,r)=>n+r.mzIssues,0),maxGrip:Math.max(...all.map(r=>r.maxGrip)),maxTip:Math.max(...all.map(r=>r.maxTip)),pixelGripObserved:all.reduce((n,r)=>n+r.pixelGripObserved,0),pixelGripMissing:all.reduce((n,r)=>n+r.pixelGripMissing,0),maxPixelGrip:Math.max(...all.map(r=>r.maxPixelGrip)),nonHeldLayerStable:true,negative:negatives,pixelOnlyNegative,measuredMs,records:results};
assert(summary.allNativeNonEmpty&&summary.mzIssues===0&&summary.maxGrip<1e-5&&summary.maxTip<1e-5&&summary.pixelGripMissing===0&&summary.maxPixelGrip<=1.5);
writeFileSync(new URL('equipment-native-visual-motion.json',out),JSON.stringify(summary,null,2)+'\n');
writeFileSync(new URL('equipment-native-visual-motion.png',out),preview.toBuffer('image/png'));
if(newBoard)writeFileSync(new URL('equipment-native-new-combos.png',out),newBoard.toBuffer('image/png'));
console.log({...summary,records:undefined});
