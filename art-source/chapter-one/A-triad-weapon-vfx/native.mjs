import fs from'node:fs';import path from'node:path';import{fileURLToPath}from'node:url';import assert from'node:assert/strict';import{createCanvas,loadImage}from'@napi-rs/canvas';import{runnerImport}from'vite';import{sample,draw}from'../../../../mz-animate/sdk/index.mjs';import{createHash}from'node:crypto';
const root=path.dirname(fileURLToPath(import.meta.url));globalThis.document={createElement:()=>createCanvas(1,1)};const load=async p=>(await runnerImport(path.resolve(p),{configFile:false})).module;
const{bindHero}=await load('src/assets/index.ts'),{sampleActorRig,drawSkin,sampleHeroAttack}=await load('src/animation/index.ts'),{weaponStage,WEAPON_BY_ID}=await load('src/data/index.ts'),{weaponBranch}=await load('tools/workbench/live/weapon-branches.js'),{weaponForm}=await load('tools/workbench/live/weapon-moves.js'),{templateClips}=await load('tools/workbench/live/sword-templates.js');
const hero=await loadImage('public/assets/web/dawn-hero.webp'),production=await loadImage('public/assets/actors/production.webp'),sheets={hero,skill:hero,skins:[bindHero(hero)],production};
const defs=JSON.parse(fs.readFileSync(root+'/animation-report.json')),dirs=['down','se','right','ne','up','nw','left','sw'],W=200,H=200,origin={x:100,y:146},scale=3.4;
const contact=createCanvas(W*8,H*6),cc=contact.getContext('2d');cc.fillStyle='#202a39';cc.fillRect(0,0,contact.width,contact.height);
const records=[],anim={};const hash=b=>createHash('sha256').update(b).digest('hex');
const weapons={sword:['iron_sword','apprentice_sword'],bow:['hunting_bow','reed_shortbow'],staff:['fire','ice']};
function actor(family,weapon,d,t){
 const pose={dir:'down',aimAngle:(2-d)*Math.PI/4,time:t,phase:0,stride:0,moving:false};
 if(family==='sword'){let stage=0,def=weaponStage(WEAPON_BY_ID[weapon],stage);Object.assign(pose,{weapon,stage,time:def.dur*t},sampleHeroAttack(def.dur*t,def.hitAt,def.dur))}
 if(family==='bow'){const def=WEAPON_BY_ID[weapon],c=templateClips(weaponForm(def,weaponBranch(weapon).key,'base'),def.speed)[0],phase=2*t-1;Object.assign(pose,{weapon,stage:0,strike:phase,swordMotion:c.motion(dirs[d],phase)})}
 if(family==='staff')Object.assign(pose,{starStaff:weapon,cast:t});
 return sampleActorRig(sheets,0,pose,origin,scale).live;
}
for(const [row,[id,m]]of Object.entries(defs).entries()){
 const dir=path.join(root,'projects',id),p=JSON.parse(fs.readFileSync(path.join(dir,'project.json'))),imgs=Object.fromEntries(await Promise.all(p.parts.map(async q=>[q.id,await loadImage(path.join(dir,q.texture))])));
 anim[id]={fps:25,frames:[]};
 for(const [wi,weapon]of weapons[m.family].entries())for(let d=0;d<8;d++){
  const hashes=new Set(),times=[.22,.45,.72],sizes=[];
  for(const t of times){
   const rig=actor(m.family,weapon,d,t);assert(rig?.layers.length);
   const anchor=m.anchor==='tip'?rig.tip:rig.nearHand;assert(anchor&&Number.isFinite(anchor.x)&&Number.isFinite(anchor.y));
   const base=createCanvas(W,H);drawSkin(base.getContext('2d'),rig);
   const fx=createCanvas(128,128);draw(fx.getContext('2d'),p,imgs,sample(p,'action_effect',Math.min(m.duration-1,Math.round(m.duration*t))));
   const out=createCanvas(W,H),oc=out.getContext('2d');oc.save();oc.translate(anchor.x,anchor.y);oc.rotate((2-d)*Math.PI/4);oc.drawImage(fx,-72,-72,144,144);oc.restore();oc.drawImage(base,0,0);
   let opaque=0,extra=0;const a=base.getContext('2d').getImageData(0,0,W,H).data,b=oc.getImageData(0,0,W,H).data;for(let i=0;i<a.length;i+=4){if(a[i+3]===255&&(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]))opaque++;if(a[i+3]===0&&b[i+3]>20)extra++}
   assert.equal(opaque,0);sizes.push(extra);hashes.add(hash(out.toBuffer('image/png')));
   if(wi===0&&t===.45)cc.drawImage(out,W*d,H*row);
  }
  assert(hashes.size>=2&&sizes.some(x=>x>0));records.push({id,family:m.family,weapon,direction:dirs[d],anchor:m.anchor,unique:hashes.size,extra:sizes,opaqueChanged:0});
 }
 // Production preview of one eight-direction action per effect, real rig sampled at each timestamp.
 for(let tick=0;tick<=m.duration;tick+=40){
  const t=tick/m.duration,d=1,rig=actor(m.family,weapons[m.family][0],d,t),a=m.anchor==='tip'?rig.tip:rig.nearHand;
  const base=createCanvas(W,H);drawSkin(base.getContext('2d'),rig);const fx=createCanvas(128,128);draw(fx.getContext('2d'),p,imgs,sample(p,'action_effect',Math.min(m.duration-1,tick)));
  const c=createCanvas(W,H),ctx=c.getContext('2d');ctx.save();ctx.translate(a.x,a.y);ctx.rotate(Math.PI/4);ctx.drawImage(fx,-72,-72,144,144);ctx.restore();ctx.drawImage(base,0,0);
  anim[id].frames.push(c.toBuffer('image/png').toString('base64'));
 }
}
fs.writeFileSync(root+'/native-contact.png',contact.toBuffer('image/png'));fs.writeFileSync(root+'/native-report.json',JSON.stringify({mode:'existing game real skeleton plus isolated visual layer, no game registration',records},null,2)+'\n');fs.writeFileSync(root+'/.native-frames.json',JSON.stringify(anim));console.log('real groups',records.length);
