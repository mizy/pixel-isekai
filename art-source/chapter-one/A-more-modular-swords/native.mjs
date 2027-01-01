import fs from'node:fs';import path from'node:path';import{fileURLToPath}from'node:url';import assert from'node:assert/strict';import{createHash}from'node:crypto';import{createCanvas,loadImage}from'@napi-rs/canvas';import{runnerImport}from'vite';
const root=path.dirname(fileURLToPath(import.meta.url));globalThis.document={createElement:()=>createCanvas(1,1)};const load=async p=>(await runnerImport(path.resolve(p),{configFile:false})).module;
const{bindHero}=await load('src/assets/index.ts'),{sampleActorRig,drawSkin}=await load('src/animation/index.ts'),{WEAPON_BY_ID}=await load('src/data/index.ts'),{weaponBranch}=await load('tools/workbench/live/weapon-branches.js'),{weaponForm}=await load('tools/workbench/live/weapon-moves.js'),{templateClips}=await load('tools/workbench/live/sword-templates.js');
const hero=await loadImage('public/assets/web/dawn-hero.webp'),production=await loadImage('public/assets/actors/production.webp'),sheets={hero,skill:hero,skins:[bindHero(hero)],production};
const def=WEAPON_BY_ID.iron_sword,clips=templateClips(weaponForm(def,weaponBranch(def.id).key,'base'),def.speed);
const dirs=['down','se','right','ne','up','nw','left','sw'],ids=['verdant-oath','celestial-ruin'],actions=['idle','walk','cut0','cut1','cut2','guard'],times=[.10,.40,.75],W=160,H=160,origin={x:80,y:135};
const report=[],groups=new Map(),sheet=createCanvas(W*8,H*4),sc=sheet.getContext('2d');sc.fillStyle='#223244';sc.fillRect(0,0,sheet.width,sheet.height);const actionSheet=createCanvas(W*6,H*4),ac=actionSheet.getContext('2d');ac.fillStyle='#223244';ac.fillRect(0,0,actionSheet.width,actionSheet.height);
for(const d of [1,4]){
 const source=await loadImage(root+'/combinations-'+d+'x.png');
 for(const [dir,name] of dirs.entries())for(const action of actions)for(const t of times){
  const split=action.startsWith('cut')?clips[Number(action.at(-1))]:null,duration=split?split.duration:action==='walk'?.8:1.2,strike=split?.phase(t);
  const pose={dir:'down',aimAngle:((2-dir)*Math.PI)/4,weapon:'iron_sword',phase:0,moving:action==='walk',stride:t,time:t*duration,...(split?{stage:split.stage,strike,swordMotion:split.motion(name,strike)}:{}),...(action==='guard'?{defense:{kind:'guard',progress:t}}:{})};
  const base=sampleActorRig(sheets,0,pose,origin,2.6).live;assert(base);
  for(let b=0;b<2;b++)for(let h=0;h<2;h++){
   const heldArt={source,density:d,part:{x:h*64*d,y:b*64*d,width:64*d,height:64*d,pivotX:32*d,pivotY:38*d,tipLength:28*d,u:0,v:0}};
   const rig=sampleActorRig(sheets,0,{...pose,heldArt},origin,2.6).live,layer=rig.layers.find(l=>l.name==='near-blade');assert.equal(layer.source,source);
   const grip=Math.hypot(layer.x-rig.nearHand.x,layer.y-rig.nearHand.y),len=layer.part.tipLength*layer.scaleY,expected={x:layer.x+Math.sin(layer.rotation)*len,y:layer.y-Math.cos(layer.rotation)*len},tip=Math.hypot(expected.x-rig.tip.x,expected.y-rig.tip.y);
   const old=base.layers.filter(l=>!l.name.includes('blade')),next=rig.layers.filter(l=>!l.name.includes('blade'));assert.equal(old.length,next.length);let drift=0;for(let i=0;i<old.length;i++)drift=Math.max(drift,Math.hypot(old[i].x-next[i].x,old[i].y-next[i].y),Math.abs(old[i].rotation-next[i].rotation));
   assert(grip<1e-5&&tip<1e-5&&drift<1e-5,JSON.stringify({d,dir,action,t,grip,tip,drift}));
   const canvas=createCanvas(W,H),ctx=canvas.getContext('2d');drawSkin(ctx,rig);
   const sha=createHash('sha256').update(canvas.toBuffer('image/png')).digest('hex'),key=[d,dir,action,b,h].join('-');if(!groups.has(key))groups.set(key,new Set());groups.get(key).add(sha);
   report.push({density:d,direction:name,action,t,blade:ids[b],hilt:ids[h],grip,tip,drift});
   if(d===4&&t===.40){if(action==='idle')sc.drawImage(canvas,dir*W,(b*2+h)*H);if(dir===1)ac.drawImage(canvas,actions.indexOf(action)*W,(b*2+h)*H)}
  }
 }
}
assert([...groups.entries()].filter(([k])=>!k.includes('-idle-')).every(([,v])=>v.size>=2));
fs.writeFileSync(root+'/native-eight.png',sheet.toBuffer('image/png'));fs.writeFileSync(root+'/native-actions.png',actionSheet.toBuffer('image/png'));fs.writeFileSync(root+'/native-report.json',JSON.stringify({mode:'asset-only existing iron_sword rig; no runtime registration',groups:groups.size,samples:report.length,maxGrip:Math.max(...report.map(x=>x.grip)),maxTip:Math.max(...report.map(x=>x.tip)),maxBodyDrift:Math.max(...report.map(x=>x.drift)),records:report},null,2)+'\n');console.log(groups.size,report.length)
const {sample,draw}=await import('../../../../mz-animate/sdk/index.mjs');
const newFx=['frost-moon-cut','solar-silk-cut'],loops=['amethyst-orbit','solar-feather'],mix=image=>image.getContext('2d');
const source=await loadImage(root+'/combinations-4x.png'),fxSheet=createCanvas(W*4,H*4),fc=fxSheet.getContext('2d');fc.fillStyle='#223244';fc.fillRect(0,0,fxSheet.width,fxSheet.height);const effectChecks=[];
for(const [row,id] of [...newFx,...loops].entries()){
 const isLoop=row>=2,clip=isLoop?'equipment_loop':'action_effect',dir=path.join(root,'..',isLoop?'A-rarity-vfx':'A-triad-weapon-vfx','projects',id),p=JSON.parse(fs.readFileSync(path.join(dir,'project.json'))),imgs=Object.fromEntries(await Promise.all(p.parts.map(async q=>[q.id,await loadImage(path.join(dir,q.texture))]))),duration=p.clips[clip].duration;
 for(let b=0;b<2;b++)for(let h=0;h<2;h++)for(let k=0;k<8;k++){
  const hashes=new Set(),arts=[];
  for(const t of [.22,.45,.72]){
   const c=clips[1],strike=c.phase(t),pose={dir:'down',aimAngle:(2-k)*Math.PI/4,weapon:'iron_sword',phase:0,moving:false,stride:t,time:t*c.duration,stage:c.stage,strike,swordMotion:c.motion(dirs[k],strike),heldArt:{source,density:4,part:{x:h*256,y:b*256,width:256,height:256,pivotX:128,pivotY:152,tipLength:112,u:0,v:0}}};
   const rig=sampleActorRig(sheets,0,pose,origin,2.6).live,base=createCanvas(W,H);drawSkin(mix(base),rig);
   const fx=createCanvas(128,128);draw(mix(fx),p,imgs,sample(p,clip,Math.round(duration*t)));
   const out=createCanvas(W,H),oc=mix(out),a=rig.nearHand;oc.save();oc.translate(a.x,a.y);oc.rotate((2-k)*Math.PI/4);oc.drawImage(fx,-64,-64,128,128);oc.restore();oc.drawImage(base,0,0);
   const bp=mix(base).getImageData(0,0,W,H).data,cp=oc.getImageData(0,0,W,H).data;let opaque=0,extra=0;
   for(let i=0;i<bp.length;i+=4){if(bp[i+3]===255&&(bp[i]!==cp[i]||bp[i+1]!==cp[i+1]||bp[i+2]!==cp[i+2]))opaque++;if(bp[i+3]===0&&cp[i+3]>20)extra++}
   assert.equal(opaque,0);arts.push(extra);hashes.add(createHash('sha256').update(out.toBuffer('image/png')).digest('hex'));
   if(k===1&&t===.45)fc.drawImage(out,(b*2+h)*W,row*H);
  }
  assert(hashes.size>=2&&arts.some(x=>x>0));effectChecks.push({id,clip,blade:ids[b],hilt:ids[h],dir:dirs[k],opaqueChanged:0,unique:hashes.size,extra:arts});
 }
}
fs.writeFileSync(root+'/rarity-contact.png',fxSheet.toBuffer('image/png'));fs.writeFileSync(root+'/rarity-report.json',JSON.stringify({count:effectChecks.length,checks:effectChecks},null,2)+'\n');console.log('rarity groups',effectChecks.length);
