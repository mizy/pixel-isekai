import fs from'node:fs';import path from'node:path';import{fileURLToPath}from'node:url';import assert from'node:assert/strict';import{createHash}from'node:crypto';import{createCanvas,loadImage}from'@napi-rs/canvas';import{runnerImport}from'vite';
const root=path.dirname(fileURLToPath(import.meta.url));globalThis.document={createElement:()=>createCanvas(1,1)};
const load=async p=>(await runnerImport(path.resolve(p),{configFile:false})).module;
const{bindHero}=await load('src/assets/index.ts'),{sampleActorRig,drawSkin}=await load('src/animation/index.ts');
const hero=await loadImage('public/assets/web/dawn-hero.webp'),production=await loadImage('public/assets/actors/production.webp'),skin=bindHero(hero),sheets={hero,skill:hero,skins:[skin],production};
const dirs=['down','se','right','ne','up','nw','left','sw'],ids=['bloom-scepter','moon-focus','solar-lantern','amethyst-spiral'],times=[.1,.35,.62,.9];
const sha=b=>createHash('sha256').update(b).digest('hex');
const W=180,H=190,origin={x:90,y:166},scale=2.8;
const records=[],groups=new Map(),proof=new Map();
const imageFor={};
for(const d of [1,4])imageFor[d]=await loadImage(path.join(root,'combinations-'+d+'x.png'));
function draw(rig){const c=createCanvas(W,H);drawSkin(c.getContext('2d'),rig);return c}
for(const d of [1,4])for(let dir=0;dir<8;dir++)for(const spell of ['fire','ice'])for(const t of times){
 const p={dir:'down',aimAngle:(2-dir)*Math.PI/4,starStaff:spell,cast:t,time:t,phase:0,stride:0,moving:false};
 const originRig=sampleActorRig(sheets,0,p,origin,scale).live;
 assert(originRig?.layers.length);
 const index=originRig.layers.findIndex(l=>l.name==='near-blade');assert(index>=0);
 const original=originRig.layers[index],grip=Math.hypot(original.x-originRig.nearHand.x,original.y-originRig.nearHand.y);
 assert(grip<1e-8,JSON.stringify({dir,spell,t,grip}));
 const old=draw(originRig).getContext('2d').getImageData(0,0,W,H).data;
 for(let crown=0;crown<4;crown++)for(let shaft=0;shaft<4;shaft++){
  const part={...original.part,x:shaft*64*d,y:crown*64*d,width:64*d,height:64*d,pivotX:32*d,pivotY:40*d,tipLength:30*d};
  const l={...original,source:imageFor[d],part,scaleX:original.scaleX/d,scaleY:original.scaleY/d};
  const actualTip=Math.hypot(l.x+Math.sin(l.rotation)*l.scaleY*part.tipLength-originRig.tip.x,l.y-Math.cos(l.rotation)*l.scaleY*part.tipLength-originRig.tip.y);
  assert(actualTip<1e-7,JSON.stringify({dir,spell,t,actualTip,originalTip:original.part.tipLength}));
  const layers=originRig.layers.slice();layers[index]=l;assert(layers.every((v,i)=>i===index||v===originRig.layers[i]));
  const c=draw({...originRig,layers}),px=c.getContext('2d').getImageData(0,0,W,H).data,b=c.toBuffer('image/png');
  let diff=0;for(let i=0;i<px.length;i+=4)if(px[i]!==old[i]||px[i+1]!==old[i+1]||px[i+2]!==old[i+2]||px[i+3]!==old[i+3])diff++;
  const group=[d,dir,spell,crown,shaft].join('-');if(!groups.has(group))groups.set(group,new Set());groups.get(group).add(sha(b));
  records.push({density:d,dir:dirs[dir],spell,t,crown:ids[crown],shaft:ids[shaft],gripError:grip,tipError:actualTip,changedPixels:diff});
  if(d===4&&t===.62)proof.set([dir,spell,crown,shaft].join('-'),b);
 }
}
assert([...groups.values()].every(s=>s.size>=2));
const sheet=createCanvas(W*8,H*8),ctx=sheet.getContext('2d');ctx.fillStyle='#243143';ctx.fillRect(0,0,sheet.width,sheet.height);
for(let spell=0;spell<2;spell++)for(let i=0;i<4;i++)for(let d=0;d<8;d++)ctx.drawImage(await loadImage(proof.get([d,['fire','ice'][spell],i,i].join('-'))),d*W,(spell*4+i)*H);
fs.writeFileSync(path.join(root,'native-eight-directions.png'),sheet.toBuffer('image/png'));
const mix=createCanvas(W*4,H*4),mc=mix.getContext('2d');mc.fillStyle='#243143';mc.fillRect(0,0,mix.width,mix.height);
for(let r=0;r<4;r++)for(let col=0;col<4;col++)mc.drawImage(await loadImage(proof.get([1,'fire',r,col].join('-'))),col*W,r*H);
fs.writeFileSync(path.join(root,'native-mixed.png'),mix.toBuffer('image/png'));
fs.writeFileSync(path.join(root,'native-report.json'),JSON.stringify({mode:'asset-only on actual starStaff rig; no new runtime registration',groups:groups.size,frames:records.length,maxGripError:Math.max(...records.map(x=>x.gripError)),maxTipError:Math.max(...records.map(x=>x.tipError)),unchangedNonPropLayers:true,records},null,2)+'\n');
console.log('Native frames',records.length,'motion groups',groups.size);
const {sample,draw:drawEffect}=await import('../../../../mz-animate/sdk/index.mjs');
const effects=['veil-weaver','amethyst-orbit','twilight-breath','solar-feather','amber-prism','ember-crown'],rr=path.resolve(root,'../A-rarity-vfx/projects');
const fxSheet=createCanvas(W*4,H*6),fxCtx=fxSheet.getContext('2d');fxCtx.fillStyle='#243143';fxCtx.fillRect(0,0,fxSheet.width,fxSheet.height);const effectChecks=[];
for(const [row,id]of effects.entries()){
 const dir=path.join(rr,id),p=JSON.parse(fs.readFileSync(path.join(dir,'project.json'))),images=Object.fromEntries(await Promise.all(p.parts.map(async x=>[x.id,await loadImage(path.join(dir,x.texture))]))),duration=p.clips.equipment_loop.duration;
 for(let i=0;i<4;i++){
  const hashes=new Set();for(const tick of [0,duration*.25,duration*.5,duration*.75]){
   const rig=sampleActorRig(sheets,0,{dir:'down',aimAngle:Math.PI/4,starStaff:'fire',cast:.45,time:.45,phase:0,stride:0,moving:false},origin,scale).live;
   const j=rig.layers.findIndex(l=>l.name==='near-blade'),l=rig.layers[j];
   const layers=rig.layers.slice();layers[j]={...l,source:imageFor[4],part:{...l.part,x:i*256,y:i*256,width:256,height:256,pivotX:128,pivotY:160,tipLength:120},scaleX:l.scaleX/4,scaleY:l.scaleY/4};
   const base=draw({...rig,layers}),fx=createCanvas(128,128);drawEffect(fx.getContext('2d'),p,images,sample(p,'equipment_loop',tick));
   const out=createCanvas(W,H),cc=out.getContext('2d'),a=rig.nearHand,sz=128*scale/2.1;cc.drawImage(fx,a.x-sz/2,a.y-sz/2,sz,sz);cc.drawImage(base,0,0);
   const bp=base.getContext('2d').getImageData(0,0,W,H).data,cp=cc.getImageData(0,0,W,H).data;
   let changedOpaque=0;for(let k=0;k<bp.length;k+=4)if(bp[k+3]===255&&(bp[k]!==cp[k]||bp[k+1]!==cp[k+1]||bp[k+2]!==cp[k+2]))changedOpaque++;
   assert.equal(changedOpaque,0);hashes.add(sha(out.toBuffer('image/png')));if(tick===duration*.5)fxCtx.drawImage(out,i*W,row*H)
  }
  assert(hashes.size>=3);effectChecks.push({id,gear:ids[i],anchor:'nearHand',unique:hashes.size,changedOpaque:0});
 }
}
fs.writeFileSync(path.join(root,'rarity-contact.png'),fxSheet.toBuffer('image/png'));fs.writeFileSync(path.join(root,'rarity-report.json'),JSON.stringify({effectChecks},null,2)+'\n');
