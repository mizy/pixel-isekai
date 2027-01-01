import fs from 'node:fs';import path from'node:path';import{fileURLToPath}from'node:url';import assert from'node:assert/strict';import{createHash}from'node:crypto';import{createCanvas,loadImage}from'@napi-rs/canvas';import{runnerImport}from'vite';import{sample,draw}from'../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));globalThis.document={createElement:()=>createCanvas(1,1)};
const load=async p=>(await runnerImport(path.resolve(p),{configFile:false})).module;
const{bindHero}=await load('src/assets/index.ts'),{sampleActorRig,drawSkin,sampleHeroAttack}=await load('src/animation/index.ts'),{weaponStage,WEAPON_BY_ID}=await load('src/data/index.ts');
const hero=await loadImage('public/assets/web/dawn-hero.webp'),production=await loadImage('public/assets/actors/production.webp'),skin=bindHero(hero),sheets={hero,skill:hero,skins:[skin],production};
const directions=['down','se','right','ne','up','nw','left','sw'],expected=['face','frontAngle','side','backAngle','reverse','backAngle','side','frontAngle'];
const variants=['iron-buckler','oath-kite','prism-ward','sun-pavise'],actions=['idle','run','guard','cut0','cut1','cut2'];
const sources={};for(const id of variants){sources[id]={};for(const density of [1,4]){const base=path.join(root,id,'shield-'+density+'x');sources[id][density]={image:await loadImage(base+'.png'),parts:JSON.parse(fs.readFileSync(base+'.json'))}}}
const viewFor=l=>Object.entries(skin.shield).find(([,p])=>p.x===l.part.x&&p.y===l.part.y)?.[0];
function originRig(dir,act,t,scale,origin){
 const pose={dir:'down',aimAngle:(2-dir)*Math.PI/4,weapon:'iron_sword',offhand:'wood_shield',time:t,stride:t,phase:0,moving:false};
 if(act==='run')Object.assign(pose,{moving:true,sprint:true,time:t*.55});
 if(act==='guard')pose.defense={kind:'guard',progress:t};
 if(act.startsWith('cut')){const stage=+act.at(-1),d=weaponStage(WEAPON_BY_ID.iron_sword,stage);Object.assign(pose,{stage,time:d.dur*t},sampleHeroAttack(d.dur*t,d.hitAt,d.dur))}
 const rig=sampleActorRig(sheets,0,pose,origin,scale).live;assert(rig?.layers.length);
 const idx=rig.layers.findIndex(l=>l.name==='offhand-shield');assert(idx>=0,[dir,act,t]);const l=rig.layers[idx],view=viewFor(l);assert.equal(view,expected[dir]);
 assert(Math.hypot(l.x-rig.farHand.x,l.y-rig.farHand.y)<1e-9);
 return{rig,idx,l,view};
}
function replace(o,id,density){const s=sources[id][density],part=s.parts[o.view];assert.equal(part.pivotX,32*density);assert.equal(part.pivotY,32*density);
 const l={...o.l,source:s.image,part:{...o.l.part,...part},scaleX:o.l.scaleX/density,scaleY:o.l.scaleY/density};
 const layers=o.rig.layers.slice();layers[o.idx]=l;
 assert.equal(l.rotation,o.l.rotation);assert.equal(l.x,o.l.x);assert.equal(l.y,o.l.y);assert.equal(l.scaleX*density,o.l.scaleX);assert.equal(l.scaleY*density,o.l.scaleY);
 assert(layers.every((v,i)=>i===o.idx||v===o.rig.layers[i]));assert.equal(viewFor(o.l),o.view);
 return {...o.rig,layers};
}
const sha=b=>createHash('sha256').update(b).digest('hex');
function canvasOf(rig,W,H){const c=createCanvas(W,H);drawSkin(c.getContext('2d'),rig);return c}
const records=[],unique={},proof=new Map();
for(const density of [1,4]){const scale=density===1?2.1:3.6,W=density===1?128:220,H=density===1?140:240,origin={x:W/2,y:H-(density===1?16:27)};
 for(let dir=0;dir<8;dir++)for(const act of actions)for(const t of [.08,.45,.85]){
  const o=originRig(dir,act,t,scale,origin),old=canvasOf(o.rig,W,H);const oldPx=old.getContext('2d').getImageData(0,0,W,H).data;
  for(const id of variants){const rig=replace(o,id,density),c=canvasOf(rig,W,H),px=c.getContext('2d').getImageData(0,0,W,H).data;
   const b=c.toBuffer('image/png'),h=sha(b);let diff=0;for(let i=0;i<px.length;i+=4){if(px[i]!==oldPx[i]||px[i+1]!==oldPx[i+1]||px[i+2]!==oldPx[i+2]||px[i+3]!==oldPx[i+3])diff++}
   records.push({density,id,dir:directions[dir],view:o.view,act,t,gripError:0,changedPixels:diff,hash:h});
   const key=[density,id,dir,act].join('-');(unique[key]??=new Set()).add(h);
   if(t===.45)proof.set(key,b);
  }
 }
}
const groups={};for(const r of records){const k=[r.density,r.id,r.dir,r.act].join('-');(groups[k]??=[]).push(r.changedPixels)}
assert(Object.values(groups).every(a=>a.some(v=>v>1)),'every movement/view group must show candidate art; individual back-view occlusion is allowed');
assert(Object.values(unique).every(s=>s.size>=2));
for(const density of [1,4]){const W=density===1?128:220,H=density===1?140:240;const c=createCanvas(W*8,H*4),ctx=c.getContext('2d');ctx.fillStyle='#1c2838';ctx.fillRect(0,0,c.width,c.height);
 for(const [row,id]of variants.entries())for(let dir=0;dir<8;dir++)ctx.drawImage(await loadImage(proof.get([density,id,dir,'idle'].join('-'))),dir*W,row*H);
 fs.writeFileSync(path.join(root,'eight-views-'+density+'x.png'),c.toBuffer('image/png'));
 const actSheet=createCanvas(W*6,H*4),actCtx=actSheet.getContext('2d');actCtx.fillStyle='#243246';actCtx.fillRect(0,0,actSheet.width,actSheet.height);
 for(const [row,id]of variants.entries())for(const [col,a]of actions.entries())actCtx.drawImage(await loadImage(proof.get([density,id,1,a].join('-'))),col*W,row*H);
 fs.writeFileSync(path.join(root,'action-contact-'+density+'x.png'),actSheet.toBuffer('image/png'));
}
const animPreview={};
const effects=['veil-weaver','amethyst-orbit','twilight-breath','solar-feather','amber-prism','ember-crown'],rarityRoot=path.resolve(root,'..','A-rarity-vfx','projects'),effectsReport=[];
const W=220,H=240,all=createCanvas(W*4,H*6),ctx=all.getContext('2d');ctx.fillStyle='#1c2838';ctx.fillRect(0,0,all.width,all.height);
for(const [ri,id]of effects.entries()){const d=path.join(rarityRoot,id),p=JSON.parse(fs.readFileSync(path.join(d,'project.json'))),images=Object.fromEntries(await Promise.all(p.parts.map(async x=>[x.id,await loadImage(path.join(d,x.texture))]))),duration=p.clips.equipment_loop.duration;
 animPreview[id]={};
 for(const [ci,v]of variants.entries())for(let dir=0;dir<8;dir++){
  const o=originRig(dir,'guard',.45,3.6,{x:110,y:213}),r=replace(o,v,4),full=canvasOf(r,W,H),fx=createCanvas(128,128);
  draw(fx.getContext('2d'),p,images,sample(p,'equipment_loop',duration*.5));
  const c=createCanvas(W,H),cc=c.getContext('2d'),a=r.farHand,sz=128*3.6/2.1;cc.drawImage(fx,a.x-sz/2,a.y-sz/2,sz,sz);cc.drawImage(full,0,0);
  const old=full.getContext('2d').getImageData(0,0,W,H).data,px=cc.getImageData(0,0,W,H).data;
  let changedOpaque=0,extra=0;for(let i=0;i<px.length;i+=4){if(old[i+3]===255&&(px[i]!==old[i]||px[i+1]!==old[i+1]||px[i+2]!==old[i+2]))changedOpaque++;if(old[i+3]===0&&px[i+3]>10)extra++}
  assert.equal(changedOpaque,0);effectsReport.push({variant:v,effect:id,dir:directions[dir],anchor:'farHand',changedOpaque,extra});
  if(dir===1){
    ctx.drawImage(c,ci*W,ri*H);
    const frames=[];const unique=new Set();let maxGripError=0,maxOpaqueChanged=0;
    for(let tick=0;tick<duration;tick+=40){
      const progress=.15+.85*(1-Math.cos(2*Math.PI*tick/duration))/2;
      const q=originRig(1,'guard',progress,3.6,{x:110,y:213}),candidate=replace(q,v,4),render=canvasOf(candidate,W,H);
      const effect=createCanvas(128,128);draw(effect.getContext('2d'),p,images,sample(p,'equipment_loop',tick));
      const out=createCanvas(W,H),oc=out.getContext('2d'),hand=candidate.farHand;
      oc.drawImage(effect,hand.x-sz/2,hand.y-sz/2,sz,sz);oc.drawImage(render,0,0);
      const base=render.getContext('2d').getImageData(0,0,W,H).data,composite=oc.getImageData(0,0,W,H).data;
      for(let i=0;i<base.length;i+=4)if(base[i+3]===255&&(base[i]!==composite[i]||base[i+1]!==composite[i+1]||base[i+2]!==composite[i+2]))maxOpaqueChanged++;
      maxGripError=Math.max(maxGripError,Math.hypot(q.l.x-hand.x,q.l.y-hand.y));
      const b=out.toBuffer('image/png');unique.add(sha(b));frames.push(b.toString('base64'));
    }
    assert.equal(maxOpaqueChanged,0);assert(maxGripError<1e-9);assert(unique.size>=frames.length*.8);
    animPreview[id][v]={duration,fps:25,frames,unique:unique.size,maxGripError,maxOpaqueChanged};
  }
 }
}
fs.writeFileSync(path.join(root,'rarity-shield-contact.png'),all.toBuffer('image/png'));
fs.writeFileSync(path.join(root,'native-report.json'),JSON.stringify({base:'97669827547b375b4d0e5a655064c15e413ab7f4',mode:'asset-only substitutions on real shared shield rig; no gameplay registration',frames:records.length,groups:Object.keys(groups).length,records,effectsReport,entireGroupOcclusion:0,singleSampleOcclusion:records.filter(x=>x.changedPixels<=1).length,allGripErrorsZero:records.every(x=>x.gripError===0),effectsOpaqueUnchanged:effectsReport.every(x=>x.changedOpaque===0)},null,2)+'\n');
fs.writeFileSync(path.join(root,'.shield-frames.json'),JSON.stringify(animPreview));
console.log('shield frames',records.length,'groups',Object.keys(groups).length,'rarity attachment checks',effectsReport.length);
