import fs from 'node:fs';import path from'node:path';import {fileURLToPath} from'node:url';import assert from'node:assert/strict';import {createHash}from'node:crypto';import{createCanvas,loadImage}from'@napi-rs/canvas';import {runnerImport}from'vite';import{sample,draw}from'../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));globalThis.document={createElement:()=>createCanvas(1,1)};
const load=async p=>(await runnerImport(path.resolve(p),{configFile:false})).module;
const {bindHero,actorProduction}=await load('src/assets/index.ts');
const {sampleActorRig,drawSkin,sampleHeroAttack}=await load('src/animation/index.ts');
const {weaponStage,WEAPON_BY_ID}=await load('src/data/index.ts');
const production=await loadImage('public/assets/actors/production.webp'),hero=await loadImage('public/assets/web/dawn-hero.webp'),sheets={hero,skill:hero,skins:[bindHero(hero)],production};
const report=JSON.parse(fs.readFileSync(path.join(root,'animation-report.json')));
const wardrobe={},gear=['frost-iron','alchemist','dune','sanctuary'];
const lookup=new Map();for(const [k,p]of Object.entries(actorProduction.parts))for(const a of p.variants)lookup.set(a.join(','),k);
for(const n of gear){wardrobe[n]={};for(const slot of ['coat','trousers']){
 const base=path.resolve(root,'..','A-more-'+n,n+'-'+slot),config=JSON.parse(fs.readFileSync(base+'.json')),source=await loadImage(base+'.png');
 for(const [k,rect]of Object.entries(config.parts)){assert.equal(actorProduction.parts[k].slot,slot);const[x,y,width,height,pivotX,pivotY]=rect;wardrobe[n][k]={source,rect:{x,y,width,height,pivotX,pivotY}}}
}}
function native(n,i,action,t,scale,origin){
 const a=((2-i)*Math.PI)/4;let input={dir:'down',aimAngle:a,clothing:{coat:'silver',trousers:'silver'},time:t,stride:t,moving:false};
 if(action==='run')Object.assign(input,{moving:true,sprint:true,time:t*.55});
 if(action==='cut'){let d=weaponStage(WEAPON_BY_ID.iron_sword,1);Object.assign(input,{weapon:'iron_sword',stage:1,time:d.dur*t},sampleHeroAttack(d.dur*t,d.hitAt,d.dur))}
 const rig=sampleActorRig(sheets,0,input,origin,scale).live;assert(rig&&rig.layers.length);
 let replacements=0;
 const layers=rig.layers.map(l=>{if(l.source!==production)return l;const p=l.part,k=lookup.get([p.x,p.y,p.width,p.height].join(',')),w=wardrobe[n][k];if(!w)return l;replacements++;return{...l,source:w.source,part:{...p,...w.rect}}});
 assert(replacements>0);
 return {...rig,layers};
}
const effects={};
for(const [id,p]of Object.entries(report)){const d=path.join(root,'projects',id),project=JSON.parse(fs.readFileSync(path.join(d,'project.json')));const images=Object.fromEntries(await Promise.all(project.parts.map(async a=>[a.id,await loadImage(path.join(d,a.texture))])));effects[id]={project,images,duration:p.duration};}
function effect(id,t){const o=effects[id],c=createCanvas(128,128);draw(c.getContext('2d'),o.project,o.images,sample(o.project,'equipment_loop',t%o.duration));return c}
function paint(n,id,i,a,u,scale,W,H,attach='chest',time=0){
 const origin={x:W/2,y:H-16*scale/2.1},rig=native(n,i,a,u,scale,origin),anchor=rig.joints[attach];assert(Number.isFinite(anchor?.x)&&Number.isFinite(anchor?.y));
 const base=createCanvas(W,H),bc=base.getContext('2d');drawSkin(bc,rig);
 const c=createCanvas(W,H),ctx=c.getContext('2d'),fx=effect(id,time);
 const sz=128*scale/2.1;ctx.drawImage(fx,anchor.x-sz/2,anchor.y-sz/2,sz,sz);ctx.drawImage(base,0,0);
 const basePixels=bc.getImageData(0,0,W,H).data,px=ctx.getImageData(0,0,W,H).data;
 let opaque=0,changedOpaque=0,outside=0;
 for(let j=0;j<px.length;j+=4){
   if(basePixels[j+3]===255){opaque++;if(px[j]!==basePixels[j]||px[j+1]!==basePixels[j+1]||px[j+2]!==basePixels[j+2])changedOpaque++}
   if(basePixels[j+3]===0&&px[j+3]>10)outside++;
 }
 assert(opaque>100&&changedOpaque===0,'equipment glow must not wash out opaque actor pixels');
 return{canvas:c,opaque,changedOpaque,outside,anchor};
}
const records=[];let num=0;
for(const id of Object.keys(effects))for(const attach of ['chest','hips','nearHand'])for(let d=0;d<8;d++)for(const a of ['idle','run','cut'])for(const u of [.1,.45,.8]){
 const n=gear[(num++)%gear.length],o=paint(n,id,d,a,u,2.1,128,140,attach,u*effects[id].duration);
 records.push({id,attach,dir:d,action:a,u,gear:n,opaque:o.opaque,changedOpaque:o.changedOpaque,outside:o.outside});
}
const visibility={};for(const r of records){const key=[r.id,r.attach,r.dir,r.action].join('/');(visibility[key]??=[]).push(r.outside)}
const entirelyHidden=Object.entries(visibility).filter(([,v])=>v.every(n=>n<=1));
assert.equal(entirelyHidden.length,0,JSON.stringify(entirelyHidden));
const W=220,H=240,ids=Object.keys(effects),sheet=createCanvas(W*4,H*6),cx=sheet.getContext('2d');cx.fillStyle='#1c2838';cx.fillRect(0,0,sheet.width,sheet.height);
const sampleFrames={};
for(const [ri,id]of ids.entries()){
 sampleFrames[id]={};
 for(const [ci,n]of gear.entries()){
  const dur=effects[id].duration,frames=[];let unique=new Set();
  for(let t=0;t<dur;t+=40){
   const u=t/dur,res=paint(n,id,1,'idle',u,3.6,W,H,'chest',t),b=res.canvas.toBuffer('image/png');
   frames.push(b.toString('base64'));unique.add(createHash('sha256').update(b).digest('hex'));
   if(t===Math.floor(dur*.5/40)*40)cx.drawImage(res.canvas,ci*W,ri*H);
  }
  sampleFrames[id][n]={duration:dur,fps:25,frames,unique:unique.size};
 }
}
fs.writeFileSync(path.join(root,'wearable-contact-sheet.png'),sheet.toBuffer('image/png'));
fs.writeFileSync(path.join(root,'attachment-review.json'),JSON.stringify({base:'d1eba7ac2e3eb36b85f6bebb68c3b21a806fc32f',actualActorPose:true,records,checked:records.length,opaqueActorPixelsUnchanged:records.every(x=>x.changedOpaque===0),visibleEverySampleGroup:Object.values(visibility).every(v=>v.some(n=>n>1)),intentionallyOccludedSamples:records.filter(r=>r.outside<=1).length,note:'Independent preview. Real sampler, known joints, effect draw under actor, no gameplay registration or random rule.'},null,2)+'\n');
fs.writeFileSync(path.join(root,'.wearable-frames.json'),JSON.stringify(sampleFrames));console.log('attachment checks',records.length,'combinations',ids.length*gear.length);
