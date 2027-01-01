import fs from'node:fs';import path from'node:path';import{fileURLToPath}from'node:url';import assert from'node:assert/strict';import{createHash}from'node:crypto';import{createCanvas,loadImage}from'@napi-rs/canvas';import{runnerImport}from'vite';
const r=path.dirname(fileURLToPath(import.meta.url));globalThis.document={createElement:()=>createCanvas(1,1)};const load=async p=>(await runnerImport(path.resolve(p),{configFile:false})).module;
const{bindHero}=await load('src/assets/index.ts'),{sampleActorRig,drawSkin}=await load('src/animation/index.ts'),{WEAPON_BY_ID}=await load('src/data/index.ts'),{weaponBranch}=await load('tools/workbench/live/weapon-branches.js'),{weaponForm}=await load('tools/workbench/live/weapon-moves.js'),{templateClips}=await load('tools/workbench/live/sword-templates.js');
const hero=await loadImage('public/assets/web/dawn-hero.webp'),production=await loadImage('public/assets/actors/production.webp'),sheets={hero,skill:hero,skins:[bindHero(hero)],production},def=WEAPON_BY_ID.iron_sword,clips=templateClips(weaponForm(def,weaponBranch(def.id).key,'base'),def.speed);
const dirs=['down','se','right','ne','up','nw','left','sw'],actions=['idle','walk','cut0','cut1','cut2','guard'],times=[.1,.4,.75],W=152,H=152,origin={x:76,y:128},m=JSON.parse(fs.readFileSync(r+'/asset-manifest.json'));
const newSheet=createCanvas(W*8,H*4),sc=newSheet.getContext('2d'),crossSheet=createCanvas(W*4,H*4),cc=crossSheet.getContext('2d');for(const [x,y] of [[sc,newSheet],[cc,crossSheet]]){x.fillStyle='#20313b';x.fillRect(0,0,y.width,y.height);}
let samples=0,maxGrip=0,maxTip=0,maxDrift=0;const groups=new Map();
for(const d of [1,4,8]){
 const src=await loadImage(r+'/combinations-'+d+'x.png'),n=d===8?2:4;
 for(let dir=0;dir<8;dir++)for(const action of actions)for(const t of times){
  const split=action.startsWith('cut')?clips[Number(action.at(-1))]:null,duration=split?split.duration:action==='walk'?.8:1.2,strike=split?.phase(t);
  const pose={dir:'down',aimAngle:((2-dir)*Math.PI)/4,weapon:'iron_sword',phase:0,moving:action==='walk',stride:t,time:t*duration,...(split?{stage:split.stage,strike,swordMotion:split.motion(dirs[dir],strike)}:{}),...(action==='guard'?{defense:{kind:'guard',progress:t}}:{})};
  const base=sampleActorRig(sheets,0,pose,origin,2.6).live;assert(base);
  for(let b=0;b<n;b++)for(let h=0;h<n;h++){
   const heldArt={source:src,density:d,part:{x:h*64*d,y:b*64*d,width:64*d,height:64*d,pivotX:32*d,pivotY:38*d,tipLength:28*d,u:0,v:0}};
   const rig=sampleActorRig(sheets,0,{...pose,heldArt},origin,2.6).live,layer=rig.layers.find(l=>l.name==='near-blade');assert.equal(layer.source,src);
   const grip=Math.hypot(layer.x-rig.nearHand.x,layer.y-rig.nearHand.y),len=layer.part.tipLength*layer.scaleY,expected={x:layer.x+Math.sin(layer.rotation)*len,y:layer.y-Math.cos(layer.rotation)*len},tip=Math.hypot(expected.x-rig.tip.x,expected.y-rig.tip.y);
   const before=base.layers.filter(l=>!l.name.includes('blade')),after=rig.layers.filter(l=>!l.name.includes('blade'));assert.equal(before.length,after.length);let drift=0;
   for(let i=0;i<before.length;i++)drift=Math.max(drift,Math.hypot(before[i].x-after[i].x,before[i].y-after[i].y),Math.abs(before[i].rotation-after[i].rotation));assert(grip<1e-5&&tip<1e-5&&drift<1e-5);maxGrip=Math.max(maxGrip,grip);maxTip=Math.max(maxTip,tip);maxDrift=Math.max(maxDrift,drift);
   const canvas=createCanvas(W,H),ctx=canvas.getContext('2d');drawSkin(ctx,rig);const hash=createHash('sha256').update(canvas.toBuffer('image/png')).digest('hex'),key=[d,dir,action,b,h].join('-');if(!groups.has(key))groups.set(key,new Set());groups.get(key).add(hash);samples++;
   if(d===4&&t===.4&&action==='idle'&&b<2&&h<2)sc.drawImage(canvas,dir*W,(b*2+h)*H);
   if(d===4&&t===.4&&dir===1&&action==='cut0')cc.drawImage(canvas,h*W,b*H);
  }
 }
}
assert([...groups.entries()].filter(([k])=>!k.includes('-idle-')).every(([,v])=>v.size>=2));
fs.writeFileSync(r+'/preview/native-eight.png',newSheet.toBuffer('image/png'));fs.writeFileSync(r+'/preview/native-cross.png',crossSheet.toBuffer('image/png'));
fs.writeFileSync(r+'/native-report.json',JSON.stringify({mode:'existing main sword skeletal art-only swap, no skill FX, no gameplay integration',groups:groups.size,samples,maxGrip,maxTip,maxBodyDrift:maxDrift},null,2)+'\n');console.log(samples,groups.size)
