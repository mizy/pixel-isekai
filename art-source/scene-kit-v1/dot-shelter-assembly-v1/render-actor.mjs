import assert from'node:assert/strict';import{createCanvas,loadImage}from'@napi-rs/canvas';import{readFileSync,writeFileSync}from'node:fs';import{createHash}from'node:crypto';import{load}from'../../../tools/workbench/frames.mjs';
const {loadAssembly,bindHero,bindResidentLibrary}=await load('assets'),{sampleActorRig,drawSkin}=await load('animation');
const image=p=>loadImage('public/assets/'+p),json=p=>JSON.parse(readFileSync('public/assets/'+p)),hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,json);
const previous=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};let skin;try{skin=bindHero(hero)}finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous}const skins=bindResidentLibrary(skin);skins[0]=skin;const sheets={hero,skill:hero,production:await image('actors/production.webp'),assembly:lib,skins};
const root=new URL('./',import.meta.url),sha=b=>createHash('sha256').update(b).digest('hex'),c=createCanvas(320,640),g=c.getContext('2d');
const cell=0,base=lib.cells[cell];assert(base);await lib.prepare(base.slots);
const rig=sampleActorRig(sheets,cell,{dir:'down',aimAngle:Math.PI/2,phase:0},{x:160,y:600},12).live;assert(rig);
drawSkin(g,{...rig,trail:0,flash:0,echoes:[]});const d=g.getImageData(0,0,c.width,c.height).data;
let x0=320,y0=640,x1=0,y1=0;for(let y=0;y<640;y++)for(let x=0;x<320;x++)if(d[(y*320+x)*4+3]>=8){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
assert(x1>x0&&y1>y0&&y1<640);
const out=createCanvas(x1-x0+1,y1-y0+1);out.getContext('2d').drawImage(c,x0,y0,out.width,out.height,0,0,out.width,out.height);
const p=out.toBuffer('image/png');writeFileSync(new URL('preview/native-actor.png',root),p);
const cast=sha(readFileSync('public/assets/actors/cast.json')),asset=sha(readFileSync('public/assets/web/dawn-hero.webp'));
writeFileSync(new URL('preview/native-actor.json',root),JSON.stringify({scope:'read-only existing native actor renderer, historical branch actor preview not new character reference approval',actor:base.id,cell,sourceCastSha256:cast,sourceHeroSha256:asset,sourceCrop:[x0,y0,x1+1,y1+1],nativeActorSha256:sha(p),size:[out.width,out.height]},null,2)+'\n');console.log(base.id,out.width,out.height);
