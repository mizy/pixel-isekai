import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {runnerImport} from 'vite';
// Invoke the game's real shared production pose sampler & skin painter.
// Independent preview only: replacing garment sources on the returned read-only pose clone.
const root=path.dirname(fileURLToPath(import.meta.url));
globalThis.document={createElement:()=>createCanvas(1,1)};
const {bindHero,actorProduction}=(await runnerImport(path.resolve('src/assets/index.ts'),{configFile:false})).module;
const {sampleActorRig,drawSkin,sampleHeroAttack}=(await runnerImport(path.resolve('src/animation/index.ts'),{configFile:false})).module;
const {weaponStage,WEAPON_BY_ID}=(await runnerImport(path.resolve('src/data/index.ts'),{configFile:false})).module;
const production=await loadImage('public/assets/actors/production.webp'),hero=await loadImage('public/assets/web/dawn-hero.webp');
const sheets={hero,skill:hero,skins:[bindHero(hero)],production};
const wardrobe={};
for(const slot of ['coat','trousers']){
 const id='dawnmist-ranger-'+slot,config=JSON.parse(fs.readFileSync(path.join(root,id+'.json')));
 const source=await loadImage(path.join(root,id+'.png'));
 for(const [k,rect] of Object.entries(config.parts)){
  if(actorProduction.parts[k]?.slot!==slot)throw Error('wrong slot '+k);
  const [x,y,width,height,pivotX,pivotY]=rect;
  if(x<0||y<0||x+width>source.width||y+height>source.height)throw Error('part outside source '+k);
  wardrobe[k]={source,rect:{x,y,width,height,pivotX,pivotY},slot};
 }
}
const lookup=new Map();
for(const [k,p] of Object.entries(actorProduction.parts))for(const a of p.variants)lookup.set(a.join(','),k);
const hash=b=>createHash('sha256').update(b).digest('hex');
const views=['down','se','right','ne','up','nw','left','sw'];
const fits={
 old:{coat:'silver',trousers:'silver',newCoat:false,newTrousers:false},
 oldCoatBase:{coat:'silver',newCoat:false,newTrousers:false},
 oldBasePants:{trousers:'silver',newCoat:false,newTrousers:false},
 oldCoatEmber:{coat:'silver',trousers:'ember',newCoat:false,newTrousers:false},
 oldEmberPants:{coat:'ember',trousers:'silver',newCoat:false,newTrousers:false},
 silver:{coat:'silver',trousers:'silver',newCoat:true,newTrousers:true},
 coatBase:{coat:'silver',newCoat:true,newTrousers:false},
 basePants:{trousers:'silver',newCoat:false,newTrousers:true},
 coatEmber:{coat:'silver',trousers:'ember',newCoat:true,newTrousers:false},
 emberPants:{coat:'ember',trousers:'silver',newCoat:false,newTrousers:true},
};
const actions=['run','idle','cut0','cast'];
const angles=views.map((dir,i)=>((2-i)*Math.PI)/4);
function poseFor(d,fit,action,t){
 let pose={dir:'down',aimAngle:angles[d],clothing:{coat:fit.coat,trousers:fit.trousers},time:t,phase:0,stride:t,moving:false};
 if(action==='run')Object.assign(pose,{moving:true,sprint:true,stride:t,time:t*.55});
 if(action==='idle')pose.time=t*1.6;
 if(action==='cast')Object.assign(pose,{cast:t,starStaff:true});
 if(action.startsWith('cut')){
  const stage=Number(action.at(-1));const def=WEAPON_BY_ID.iron_sword,cut=weaponStage(def,stage);
  Object.assign(pose,{weapon:'iron_sword',stage,time:cut.dur*t},sampleHeroAttack(cut.dur*t,cut.hitAt,cut.dur));
 }
 return pose;
}
const sourceKey=l=>[l.part.x,l.part.y,l.part.width,l.part.height].join(',');
const chosen=(w,fit)=>w && ((w.slot==='coat'&&fit.newCoat)||(w.slot==='trousers'&&fit.newTrousers));
function dressRig(rig,fit){
 let replaced=0;const touched=[];
 const layers=rig.layers.map(l=>{
  if(l.source!==production)return l;
  const id=lookup.get(sourceKey(l)),w=wardrobe[id];
  if(!chosen(w,fit))return l;
  replaced++;touched.push(id);
  return {...l,source:w.source,part:{...l.part,...w.rect}};
 });
 if((fit.newCoat||fit.newTrousers)&&!replaced)throw Error('no garment in frame');
 const result={...rig,layers};
 for(let i=0;i<layers.length;i++){
  const a=layers[i],b=rig.layers[i];
  for(const field of ['x','y','rotation','scaleX','scaleY','alpha'])if(a[field]!==b[field])throw Error('motion changed '+field);
 }
 return {result,replaced,touched};
}
function render(rig, size=[W,H]){
 const c=createCanvas(...size),ctx=c.getContext('2d');
 drawSkin(ctx,rig);
 return c;
}
const hd=process.argv.includes('--hd');
const W=hd?220:128,H=hd?240:140,origin={x:W/2,y:hd?213:124},scale=hd?3.6:2.1;
const mid={run:.42,idle:.25,cut0:.5,cut1:.5,cut2:.5,cast:.78};
const report={source:'src/animation/frames/directions.ts::sampleActorRig + src/animation/skeletal/layers.ts::drawSkin',sourceAtlas:'public/assets/actors/production.webp',parts:Object.keys(wardrobe).length,views,actions,tests:[],unionParts:[],visualType:'actual native shared pose/painter with independent wardrobe texture substitutions; no runtime change'};
const frames={},allTouched=new Set();
for(const [mode,fit] of Object.entries(fits).filter(([k])=>!k.startsWith('old')||k==='old')){
 frames[mode]={};
 for(const action of actions){
  frames[mode][action]={};
  for(let d=0;d<8;d++){
   let count=0;const distinct=new Set(),seen=new Set(),checkpoints=[];
   for(const t of [0,mid[action],.98].sort((a,b)=>a-b)){
    const pose=poseFor(d,fit,action,t),rig=sampleActorRig(sheets,0,pose,origin,scale)?.live;
    if(!rig||!rig.layers.length)throw Error('no native actor '+[mode,action,d,t]);
    const {result,replaced,touched}=dressRig(rig,fit);count+=replaced;for(const k of touched){seen.add(k);allTouched.add(k)}
    // Both native original and new layer positions and hand/weapon anchors stay exactly unchanged.
    if(result.nearHand!==rig.nearHand||result.farHand!==rig.farHand||result.tip!==rig.tip||result.joints!==rig.joints)throw Error('rig anchor changed');
    const c=render(result),png=c.toBuffer('image/png');
    distinct.add(hash(png));
    checkpoints.push({t,png:png.toString('base64')});
   }
   if(distinct.size<2)throw Error('static action '+[mode,action,views[d]]);
   frames[mode][action][views[d]]=checkpoints;
   report.tests.push({mode,action,dir:views[d],samples:3,unique:distinct.size,changedParts:count,ids:[...seen],anchorsPreserved:true});
  }
 }
}
report.unionParts=[...allTouched].sort((a,b)=>+a-+b);
report.totalFrames=report.tests.length*3;
if(report.unionParts.length!==38)throw Error('uncovered garment IDs '+report.unionParts);
const icons={};
for(const [slot,mode] of [['coat','coatBase'],['trousers','basePants']]){
 const fit=fits[mode],rig=sampleActorRig(sheets,0,poseFor(0,fit,'idle',0),origin,scale)?.live,{result}=dressRig(rig,fit);
 const visible=result.layers.filter(l=>l.source===wardrobe[Object.keys(wardrobe).find(k=>wardrobe[k].slot===slot)]?.source);
 const canvas=render({...result,layers:visible,echoes:[],trail:0,flash:false});
 const ctx=canvas.getContext('2d'),rgba=ctx.getImageData(0,0,W,H).data;
 let minX=W,maxX=-1,minY=H,maxY=-1;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(rgba[(y*W+x)*4+3]>20){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y)}
 if(maxX<0)throw Error('empty icon '+slot);
 const out=createCanvas(64,64),oc=out.getContext('2d');
 const w=maxX-minX+1,h=maxY-minY+1,s=Math.min(58/w,58/h);
 oc.imageSmoothingEnabled=false;oc.drawImage(canvas,minX,minY,w,h,(64-w*s)/2,(64-h*s)/2,w*s,h*s);
 const png=out.toBuffer('image/png');if(!hd)fs.writeFileSync(path.join(root,slot+'-icon.png'),png);icons[slot]=png.toString('base64');
}

const comp=createCanvas(W*8,H*4),ctx=comp.getContext('2d');
ctx.fillStyle='#1c2838';ctx.fillRect(0,0,comp.width,comp.height);
for(let ri=0;ri<actions.length;ri++){
  for(let i=0;i<8;i++){
    const png=await loadImage(Buffer.from(frames.silver[actions[ri]][views[i]][1].png,'base64'));
    ctx.drawImage(png,i*W,ri*H);
  }
}
fs.writeFileSync(path.join(root,hd?'native-eight-view-hd.png':'native-eight-view.png'),comp.toBuffer('image/png'));
const mix=createCanvas(W*5,H*2),mc=mix.getContext('2d');mc.fillStyle='#243246';mc.fillRect(0,0,mix.width,mix.height);
for(const [i,mode] of ['silver','coatBase','basePants','coatEmber','emberPants'].entries()){
 for(const [j,a] of ['idle','cut0'].entries()){
 const png=await loadImage(Buffer.from(frames[mode][a].se[1].png,'base64'));mc.drawImage(png,i*W,j*H);
 }
}
fs.writeFileSync(path.join(root,hd?'native-mix-hd.png':'native-mix.png'),mix.toBuffer('image/png'));
report.previewSize=[W,H];fs.writeFileSync(path.join(root,hd?'native-report-hd.json':'native-report.json'),JSON.stringify(report,null,2)+'\n');
if(hd) {
 const clips={}; const fit=fits.silver;
 for(const action of ['idle','run','cut0','cast']){
  clips[action]={};
  for(let d=0;d<8;d++){
   const vals=[];
   for(let i=0;i<20;i++){
    const t=i/20,rig=sampleActorRig(sheets,0,poseFor(d,fit,action,t),origin,scale)?.live;
    const {result}=dressRig(rig,fit);
    vals.push(render(result).toBuffer('image/png').toString('base64'));
   }
   clips[action][views[d]]=vals;
  }
 }
 fs.writeFileSync(root+'/.native-frames.json',JSON.stringify({frames,clips,size:[W,H]}));
}
console.log({frames:report.totalFrames,tests:report.tests.length,parts:report.unionParts.length});
