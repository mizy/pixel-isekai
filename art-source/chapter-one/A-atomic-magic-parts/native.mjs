import fs from'node:fs';import path from'node:path';import{fileURLToPath}from'node:url';import assert from'node:assert/strict';import{createHash}from'node:crypto';import{createCanvas,loadImage}from'@napi-rs/canvas';import{runnerImport}from'vite';
const root=path.dirname(fileURLToPath(import.meta.url));globalThis.document={createElement:()=>createCanvas(1,1)};const load=async f=>(await runnerImport(path.resolve(f),{configFile:false})).module;
const{bindHero}=await load('src/assets/index.ts'),{sampleActorRig,drawSkin}=await load('src/animation/index.ts');
const hero=await loadImage('public/assets/web/dawn-hero.webp'),production=await loadImage('public/assets/actors/production.webp'),sheets={hero,skill:hero,skins:[bindHero(hero)],production};
const cross=JSON.parse(fs.readFileSync(root+'/cross-report.json')),dirs=['down','se','right','ne','up','nw','left','sw'],comb=[];
for(let i=0;i<4;i++)for(let j=0;j<4;j++)comb.push([i,j]);for(let i=0;i<4;i++){comb.push([i,i+4]);comb.push([i+4,i])}
const W=180,H=190,origin={x:90,y:166},records=[],groups=new Map(),proof=new Map();
const draw=rig=>{const c=createCanvas(W,H);drawSkin(c.getContext('2d'),rig);return c};
for(const d of [1,4]){
 const source=await loadImage(root+'/cross-combinations-'+d+'x.png');
 for(let k=0;k<8;k++)for(const spell of ['fire','ice'])for(const t of [.20,.48,.83]){
  const pose={dir:'down',aimAngle:(2-k)*Math.PI/4,starStaff:spell,cast:t,time:t,phase:0,stride:0,moving:false};
  const rig=sampleActorRig(sheets,0,pose,origin,2.8).live,index=rig.layers.findIndex(l=>l.name==='near-blade');assert(index>=0);const l=rig.layers[index],grip=Math.hypot(l.x-rig.nearHand.x,l.y-rig.nearHand.y);assert(grip<1e-8);
  for(const [row,col]of comb){
   const part={...l.part,x:col*64*d,y:row*64*d,width:64*d,height:64*d,pivotX:32*d,pivotY:40*d,tipLength:30*d},layer={...l,source,part,scaleX:l.scaleX/d,scaleY:l.scaleY/d};
   const tip=Math.hypot(layer.x+Math.sin(layer.rotation)*layer.scaleY*part.tipLength-rig.tip.x,layer.y-Math.cos(layer.rotation)*layer.scaleY*part.tipLength-rig.tip.y);assert(tip<1e-7);
   const layers=rig.layers.slice();layers[index]=layer;assert(layers.every((a,i)=>i===index||a===rig.layers[i]));
   const c=draw({...rig,layers}),b=c.toBuffer('image/png'),key=[d,k,spell,row,col].join('-');if(!groups.has(key))groups.set(key,new Set());groups.get(key).add(createHash('sha256').update(b).digest('hex'));
   records.push({density:d,dir:dirs[k],spell,t,crown:cross.crowns[row],shaft:cross.shafts[col],grip,tip});if(d===4&&k===1&&t===.48&&spell==='fire')proof.set(row+'-'+col,b);
  }
 }
}
assert([...groups.values()].every(a=>a.size>=2));
const sheet=createCanvas(W*4,H*4),ctx=sheet.getContext('2d');ctx.fillStyle='#243244';ctx.fillRect(0,0,sheet.width,sheet.height);
for(let r=0;r<4;r++)for(let s=0;s<4;s++)ctx.drawImage(await loadImage(proof.get(r+'-'+s)),s*W,r*H);fs.writeFileSync(root+'/native-new.png',sheet.toBuffer('image/png'));
const reuse=createCanvas(W*4,H*2),cx=reuse.getContext('2d');cx.fillStyle='#243244';cx.fillRect(0,0,reuse.width,reuse.height);for(let i=0;i<4;i++){cx.drawImage(await loadImage(proof.get(i+'-'+(i+4))),i*W,0);cx.drawImage(await loadImage(proof.get((i+4)+'-'+i)),i*W,H)}fs.writeFileSync(root+'/native-cross.png',reuse.toBuffer('image/png'));
fs.writeFileSync(root+'/native-report.json',JSON.stringify({mode:'real shared starStaff sampler + cosmetic source only; no runtime registration',count:records.length,groups:groups.size,maxGrip:Math.max(...records.map(r=>r.grip)),maxTip:Math.max(...records.map(r=>r.tip)),records},null,2)+'\n');console.log('actual native',records.length,groups.size);
