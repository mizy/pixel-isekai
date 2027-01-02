import assert from'node:assert/strict';import{createCanvas,loadImage}from'@napi-rs/canvas';import{readFileSync,writeFileSync}from'node:fs';import{createHash}from'node:crypto';
import{resolveAssembly,validatePrefab}from'../../../tools/scenes/assembly-contract.mjs';import{walkProof,depthPhase}from'../../../tools/scenes/assembly-walk-depth.mjs';
const root=new URL('./',import.meta.url),read=p=>readFileSync(new URL(p,root)),json=p=>JSON.parse(read(p)),sha=b=>createHash('sha256').update(b).digest('hex'),m=json('recipe.json'),a=resolveAssembly(m.recipe,m.parts,'static'),policy=m.viewPolicy,receipt=json('build-receipt.json'),source=json('source-manifest.json'),actor=json('preview/native-actor.json');
const native=new URL('../../../.verify/scene-v2/assets/'+receipt.batch+'/',root),index=JSON.parse(readFileSync(new URL('index.json',native))),pieces=new Map([...index.pieces,...index.assets].map(p=>[p.key??p.type,p]));
const pix=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data,eq=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]),np=k=>readFileSync(new URL(pieces.get(k).id+'.png',native)),image=b=>loadImage(b);
const path=walkProof(a,policy.entryPath,policy.walkRadius);assert.equal(path.status,'OBSERVED');assert(path.minClearance>0);
const paths=[['post',[[4,10],[4,-5]]],['bench',[[-8,10],[-8,-13]]],['undeclared',[[10,10],[10,-5]]]].map(([name,p])=>({name,...walkProof(a,p,policy.walkRadius)}));assert(paths.every(x=>x.status==='REVIEW'));assert(paths[2].collision===0&&paths[2].undeclared>0);
assert.equal(sha(read('preview/native-actor.png')),actor.nativeActorSha256);assert.equal(sha(readFileSync('public/assets/actors/cast.json')),actor.sourceCastSha256);
const actorImage=await image(read('preview/native-actor.png')),variants=[];
for(const row of source.rows){
 const d=row.density,n=64*d,b=readFileSync(row.source),front=await image(read('parts/shelter-front-'+d+'x.png')),back=await image(read('parts/shelter-back-'+d+'x.png')),old=await image(b);assert.equal(sha(b),row.sourceSha256);
 const c=createCanvas(n,n),g=c.getContext('2d');g.drawImage(old,0,0);const original=pix(c);g.clearRect(0,0,n,n);g.drawImage(back,0,0);g.drawImage(front,0,0);assert(eq(original,pix(c)));
 const size=96*d,ctx=createCanvas(size,size),gg=ctx.getContext('2d'),ofs=16*d,ground=await image(readFileSync('art-source/scene-kit-v1/dot-seamless-terrain-20270101/materials/meadow-4x.png'));
 const sh=json('../dot-travel-structures-v2/asset-manifest.json').shadow['dot-ts-wayfarer-shelter'],shadows=[];for(const k of ['cast','contact'])shadows.push({im:await image(readFileSync('art-source/scene-kit-v1/dot-travel-structures-v2/'+sh[k]['art'+d+'x'])),box:sh[k].rect.map(v=>v*d)});
 const heroHeight=24*d,heroWidth=Math.round(actorImage.width/actorImage.height*heroHeight);
 function drawObject(im){gg.drawImage(im,ofs,ofs);}
 function drawActor(point){const x=ofs+(32+point[0])*d-heroWidth/2,y=ofs+(58+point[1])*d-heroHeight;gg.drawImage(actorImage,x,y,heroWidth,heroHeight);}
 const render=(point,phase,withGround=true)=>{gg.clearRect(0,0,size,size);if(withGround){gg.drawImage(ground,0,0,size,size);for(const x of shadows)gg.drawImage(x.im,ofs+x.box[0],ofs+x.box[1],x.box[2],x.box[3]);}
 if(phase==='behind')drawActor(point);drawObject(back);if(phase==='inside')drawActor(point);drawObject(front);if(phase==='front')drawActor(point);return{data:pix(ctx),png:ctx.toBuffer('image/png')};};
 const poses=[['front',[-2,10]],['inside',[-2,-4]],['behind',[-2,-24]]];const numbers=[];
 for(const [phase,point]of poses){
  assert.equal(depthPhase(point[1],policy),phase);
  gg.clearRect(0,0,size,size);drawActor(point);const actorMask=pix(ctx);gg.clearRect(0,0,size,size);drawObject(front);if(phase==='behind')drawObject(back);const fmask=pix(ctx); // any solid covering foreground
  const correct=render(point,phase),wrong=render(point,phase==='front'?'inside':'front');
  let solidOverlap=0,wrongChanged=0,unrelated=0;
  for(let i=0;i<actorMask.length;i+=4){if(actorMask[i+3]>=128&&fmask[i+3]===255)solidOverlap++;if(!eq(correct.data.subarray(i,i+4),wrong.data.subarray(i,i+4))){wrongChanged++;if(actorMask[i+3]===0)unrelated++;}}
  assert(solidOverlap>2&&wrongChanged>2&&unrelated===0,'visual order needs real observable overlap '+d+phase);
  numbers.push({phase,point,solidOverlap,wrongChanged,unrelated,hash:sha(correct.png)});
  writeFileSync(new URL('preview/'+phase+'-'+d+'x.png',root),correct.png);writeFileSync(new URL('preview/'+phase+'-wrong-'+d+'x.png',root),wrong.png);
 }
 const sequence=[];for(const point of policy.entryPath){const phase=depthPhase(point[1],policy),p=render(point,phase);sequence.push({point,phase,sha256:sha(p.png)});}
 variants.push({density:d,sourceStaticExact:true,poses:numbers,sequence});
}
const p=pieces.get('pilot-shelter-object'),l3=pieces.get('pilot-shelter-yard');
assert.deepEqual(p.anchor,[96,174]);assert.deepEqual(p.sortPoint,[96,168]);assert.equal(p.layers.length,2);assert.deepEqual(p.layers.map(x=>x.phase),['behind','front']);assert.equal(p.layers.filter(x=>x.swap).length,0);
const old=await image(readFileSync('art-source/scene-kit-v1/dot-travel-structures-v2/wayfarer-shelter-4x.png')),c=createCanvas(192,192),g=c.getContext('2d');g.drawImage(old,0,0,192,192);const oldScaled=pix(c);g.clearRect(0,0,192,192);g.drawImage(await image(np('pilot-shelter-object')),0,0);assert(eq(oldScaled,pix(c)));
const groundLayer=l3.layers.find(x=>x.ref==='pilot-shelter-object'),inst=m.prefab.assembly.instances[0];assert.deepEqual([groundLayer.box[0]+96,groundLayer.box[1]+174],inst.origin.map(v=>v*3));
// Use actual published native prefab layers and insert the same real actor at
// the candidate foot origin. Static rebuild must equal published native prefab.
const worldCanvas=createCanvas(...l3.pixels),wg=worldCanvas.getContext('2d'),worldBackground=[];
for(const layer of l3.layers){if(layer.ref!=='pilot-shelter-object')worldBackground.push({layer,img:await image(np(layer.ref))});}
const bNative=await image(np('pilot-shelter-back')),fNative=await image(np('pilot-shelter-front')),height=72,width=Math.round(actorImage.width/actorImage.height*height);
function worldRender(point,phase){
 wg.clearRect(0,0,worldCanvas.width,worldCanvas.height);
 for(const {layer,img}of worldBackground)wg.drawImage(img,...layer.box);
 const drawActor=()=>{if(point)wg.drawImage(actorImage,(inst.origin[0]+point[0])*3-width/2,(inst.origin[1]+point[1])*3-height,width,height);};
 if(phase==='behind')drawActor();wg.drawImage(bNative,...groundLayer.box);if(phase==='inside')drawActor();wg.drawImage(fNative,...groundLayer.box);if(phase==='front')drawActor();
 return{data:pix(worldCanvas),png:worldCanvas.toBuffer('image/png')};
}
const baseline=worldRender(null,'static');wg.clearRect(0,0,worldCanvas.width,worldCanvas.height);wg.drawImage(await image(np('pilot-shelter-yard')),0,0);assert(eq(baseline.data,pix(worldCanvas)));
const context=[];for(const phase of ['front','inside','behind']){
 const point=phase==='front'?[-2,10]:phase==='inside'?[-2,-4]:[-2,-24],actual=worldRender(point,phase),wrong=worldRender(point,phase==='front'?'inside':'front');
 let validChanged=0,wrongChanged=0,outside=0;
 const x0=(inst.origin[0]+point[0])*3-width/2,y0=(inst.origin[1]+point[1])*3-height;
 for(let i=0;i<actual.data.length;i+=4){
  const changed=!eq(actual.data.subarray(i,i+4),baseline.data.subarray(i,i+4));
  if(changed){validChanged++;const x=i/4%worldCanvas.width,y=Math.floor(i/4/worldCanvas.width);if(x<Math.floor(x0)||x>Math.ceil(x0+width)||y<Math.floor(y0)||y>Math.ceil(y0+height))outside++;}
  if(!eq(actual.data.subarray(i,i+4),wrong.data.subarray(i,i+4)))wrongChanged++;
 }
 assert(validChanged>5&&wrongChanged>5&&outside===0);writeFileSync(new URL('preview/yard-'+phase+'.png',root),actual.png);context.push({phase,point,validChanged,wrongChanged,outside,hash:sha(actual.png)});
}
assert(eq(worldRender(null,'static').data,baseline.data));
writeFileSync(new URL('preview/shelter-native.png',root),np('pilot-shelter-object'));writeFileSync(new URL('preview/yard-native.png',root),np('pilot-shelter-yard'));
const result={schema:'scene-shelter-pilot-v1',sourcePreserved:true,nativeStaticExact:true,scope:'true pixels and candidate local route, not formal physics, navigation or runtime',batch:receipt.batch,sourceActor:actor,variants,path,negativePaths:paths,assemblyAnchor:p.anchor,sortPoint:p.sortPoint,worldInstances:m.prefab.assembly.instances,nativeContext:{staticExact:true,context}};
writeFileSync(new URL('preview/shelter-quality.json',root),JSON.stringify(result,null,2)+'\n');console.log({path,paths,variants:variants.map(x=>[x.density,x.poses])});
