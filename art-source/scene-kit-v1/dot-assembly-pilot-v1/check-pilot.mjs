import assert from'node:assert/strict';import{createCanvas,loadImage}from'@napi-rs/canvas';import{createHash}from'node:crypto';import{readFileSync,writeFileSync}from'node:fs';import{buildKit}from'../../../tools/scenes/kit.mjs';import{resolveAssembly,validatePrefab,pixelAnchor}from'../../../tools/scenes/assembly-contract.mjs';
const root=new URL('./',import.meta.url),read=p=>readFileSync(new URL(p,root)),json=p=>JSON.parse(read(p)),sha=b=>createHash('sha256').update(b).digest('hex'),m=json('recipe.json'),plan=json('kit.json'),receipt=json('build-receipt.json'),resolved=json('preview/resolved.json');
const native=new URL('../../../.verify/scene-v2/assets/'+receipt.batch+'/',root),index=JSON.parse(readFileSync(new URL('index.json',native))),map=new Map([...index.pieces,...index.assets].map(x=>[x.key??x.type,x]));
const eq=(a,b)=>a.length===b.length&&a.every((v,i)=>a[i]===b[i]),pixels=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
async function im(b){return loadImage(b);}
async function decoded(b){const a=await im(b),c=createCanvas(a.width,a.height);c.getContext('2d').drawImage(a,0,0);return{c,data:pixels(c)};}
const np=k=>readFileSync(new URL(map.get(k).id+'.png',native));
const variants=[],parts=new Map(m.parts.map(p=>[p.id,p])),densityResults=[];
for(const density of [1,4]){
 const size=64*density,c=createCanvas(size,size),g=c.getContext('2d'),sprites=new Map();
 for(const p of m.parts)sprites.set(p.id,await im(read('parts/'+p.art+'-'+density+'x.png')));
 // The front and back layers must reassemble the known empty body exactly.
 const front=await decoded(read('parts/body-front-'+density+'x.png')),back=await decoded(read('parts/body-back-'+density+'x.png')),body=await decoded(read('parts/body-'+density+'x.png'));
 const j=createCanvas(body.c.width,body.c.height),jg=j.getContext('2d');jg.drawImage(back.c,0,0);jg.drawImage(front.c,0,0);assert(eq(pixels(j),body.data));assert(front.data.every((v,i)=>i%4!==3||v===0||back.data[i]===0));
 const images={};for(const r of resolved){
  g.clearRect(0,0,size,size);for(const n of r.nodes)g.drawImage(sprites.get(n.ref),...n.box.map(v=>v*density));
  images[r.state]={data:pixels(c),png:c.toBuffer('image/png')};writeFileSync(new URL('preview/'+r.state+'-'+density+'x.png',root),images[r.state].png);
 }
 const er=resolved.find(r=>r.state==='empty'),frontNode=er.nodes.find(n=>n.id==='body-front'),canvas=createCanvas(size,size),fctx=canvas.getContext('2d');
 fctx.drawImage(sprites.get(frontNode.ref),...frontNode.box.map(v=>v*density));for(const n of er.nodes.filter(n=>n.id.startsWith('wheel-')))fctx.drawImage(sprites.get(n.ref),...n.box.map(v=>v*density));
 const occluder=pixels(canvas);const maskCount=occluder.filter((v,i)=>i%4===3&&v===255).length;
 let cases=[];for(const state of ['ore','wood','crystal']){
  const v=images[state].data,empty=images.empty.data;
  const cargo=resolved.find(r=>r.state===state).nodes.find(n=>n.id==='cargo'),q=createCanvas(size,size),qg=q.getContext('2d');qg.drawImage(sprites.get(cargo.ref),...cargo.box.map(v=>v*density));const mask=pixels(q);
  let changed=0,frontChanged=0,outside=0,occluded=0,visible=0;
  for(let k=0;k<v.length;k+=4){
   if(mask[k+3]>=128&&occluder[k+3]===255)occluded++;
   if(!eq(v.subarray(k,k+4),empty.subarray(k,k+4))){changed++;if(occluder[k+3]===255)frontChanged++;if(mask[k+3]===0)outside++;if(mask[k+3]>=128)visible++;}
  }
  assert(changed>15&&visible>15&&occluded>5&&frontChanged===0&&outside===0);
  const wrong=createCanvas(size,size),wg=wrong.getContext('2d');wg.drawImage(await im(images.empty.png),0,0);wg.drawImage(sprites.get(cargo.ref),...cargo.box.map(v=>v*density));const wrongPixels=pixels(wrong);
  let wrongFront=0;for(let k=0;k<wrongPixels.length;k+=4)if(occluder[k+3]===255&&!eq(wrongPixels.subarray(k,k+4),empty.subarray(k,k+4)))wrongFront++;
  assert(wrongFront>5);
  cases.push({state,changed,visible,occluded,frontChanged,outside,wrongFront,hash:sha(images[state].png)});
 }
 assert.equal(new Set(Object.values(images).map(x=>sha(x.png))).size,4);
 densityResults.push({density,bodySplitExact:true,opaqueFrontWheelPixels:maskCount,cases});
}
for(const r of resolved){
 const k='pilot-cart-'+r.state+'-object',p=map.get(k);assert.deepEqual(p.anchor,[96,174]);assert.deepEqual(p.sortPoint,[96,165]);assert.deepEqual(p.logicalAnchor,[32,58]);assert.deepEqual(p.assembly.footprint,r.footprint);assert.deepEqual(p.layers.map(l=>l.ref),r.nodes.map(n=>n.ref));
 const image=await decoded(np(k));writeFileSync(new URL('preview/'+r.state+'-native.png',root),np(k));variants.push({id:k,state:r.state,anchor:p.anchor,sortPoint:p.sortPoint,hash:sha(np(k)),layers:p.layers});
}
for(const p of m.parts){const n=map.get(p.id);assert.deepEqual(n.anchor,p.plug.map(v=>4*v));}
const yard=map.get('pilot-cart-yard');assert.equal(yard.level,'prefab');assert.equal(yard.layers.filter(x=>x.swap).length,2);assert.equal(yard.layers.filter(x=>x.ref.startsWith('pilot-cart-shadow')).length,4);
assert.deepEqual(yard.anchor,[240,336]);assert.deepEqual(yard.assembly.worldBounds,[0,0,160,112]);const inst=m.prefab.instances;const footprints=validatePrefab(inst.map(i=>({...i,assembly:resolved.find(r=>r.state===i.state)})),[0,0,160,112]);
for(const [i,layer] of yard.layers.filter(x=>x.swap).entries()){
 const expected=inst[i].origin.map(v=>3*v);assert.deepEqual([layer.box[0]+96,layer.box[1]+174],expected);
}
writeFileSync(new URL('preview/yard-native.png',root),np('pilot-cart-yard'));
let repl=structuredClone(plan.kit);const firstIndex=yard.layers.findIndex(l=>l.ref==='pilot-cart-ore-object'),lastIndex=yard.layers.findIndex(l=>l.ref==='pilot-cart-empty-object');repl.replace={'pilot-cart-ore-object/1':'pilot-cart-crystal',['pilot-cart-yard/'+lastIndex]:'pilot-cart-wood-object'};
const imgs=new Map(),assets=[],built=await buildKit(repl,imgs,assets);const oreKey='kit-pilot-cart-ore-object';
assert(eq((await decoded(imgs.get(oreKey))).data,(await decoded(np('pilot-cart-crystal-object'))).data));
const yardSwapped=assets.find(a=>a.key==='pilot-cart-yard');assert.equal(yardSwapped.layers[lastIndex].ref,'pilot-cart-wood-object');assert.equal(yardSwapped.layers[firstIndex].ref,'pilot-cart-ore-object');
writeFileSync(new URL('preview/yard-swapped.png',root),imgs.get('kit-pilot-cart-yard'));
const negative=[],expect=(label,fn)=>{assert.throws(fn);negative.push(label);};
expect('wrong wheel substituted for cargo',()=>resolveAssembly(m.recipe,m.parts,'ore',{cargo:'pilot-cart-wheel'}));
expect('empty mandatory wheel',()=>resolveAssembly(m.recipe,m.parts,'ore',{'wheel-left':null}));
expect('forbidden override of intact wheel',()=>resolveAssembly(m.recipe,m.parts,'ore',{'wheel-left':'pilot-cart-wheel'}));
for(const [label,patch]of [['wrong support',{support:'wall'}],['wrong facing',{facing:'back'}],['too large',{logicalSize:[50,25]}],['oversize footprint',{footprint:[31,14]}]]){
 const ps=structuredClone(m.parts);Object.assign(ps.find(x=>x.id==='pilot-cart-wood'),patch);expect(label,()=>resolveAssembly(m.recipe,ps,'ore',{cargo:'pilot-cart-wood'}));
}
expect('wrong physical support surface',()=>{const r=structuredClone(m.recipe);r.mounts[1].surface='missing';resolveAssembly(r,m.parts,'ore');});
expect('footprints overlap',()=>validatePrefab([{id:'a',origin:[40,60],facing:'front-right',assembly:resolved[0]},{id:'b',origin:[45,65],facing:'front-right',assembly:resolved[1]}],[0,0,160,112]));
expect('instance orientation mismatch',()=>validatePrefab([{id:'a',origin:[40,60],facing:'back',assembly:resolved[0]}],[0,0,160,112]));
expect('non-uniform anchor scale',()=>pixelAnchor({logicalSize:[64,64],anchor:[32,58]},[192,193]));
const noShadow=structuredClone(plan.kit);noShadow.prefabs[0].parts=noShadow.prefabs[0].parts.filter(x=>!x.ref.startsWith('pilot-cart-shadow'));const noImgs=new Map();await buildKit(noShadow,noImgs,[]);const on=await decoded(np('pilot-cart-yard')),off=await decoded(noImgs.get('kit-pilot-cart-yard'));const obj=createCanvas(on.c.width,on.c.height),og=obj.getContext('2d');for(const l of yard.layers.filter(x=>x.swap))og.drawImage(await im(np(l.ref)),...l.box);const objMask=pixels(obj);let shadowChanged=0,shadowDarkened=0,opaqueChanged=0;
for(let k=0;k<on.data.length;k+=4)if(!eq(on.data.subarray(k,k+4),off.data.subarray(k,k+4))){shadowChanged++;if(objMask[k+3]===255)opaqueChanged++;if(on.data[k]+on.data[k+1]+on.data[k+2]<off.data[k]+off.data[k+1]+off.data[k+2])shadowDarkened++;}
assert(shadowChanged>100&&shadowDarkened/shadowChanged>.98&&opaqueChanged===0);writeFileSync(new URL('preview/yard-shadow-off.png',root),noImgs.get('kit-pilot-cart-yard'));
const bad=structuredClone(plan.kit);bad.replace={'pilot-cart-ore-object/1':'pilot-cart-wood'};bad.sources.find(p=>p.id==='pilot-cart-wood').assembly.footprint=[31,14];await assert.rejects(buildKit(bad,new Map(),[]),/incompatible|footprint/);negative.push('actual Scene Kit same-slot but different footprint');
const bad2=structuredClone(plan.kit);bad2.modules.find(x=>x.id==='pilot-cart-ore-object').parts[1].box[0]+=.125;await assert.rejects(buildKit(bad2,new Map(),[]),/挂点/);negative.push('actual Scene Kit mount shifted');
const legacy=map.get('grass');assert.deepEqual(legacy.anchor,[Math.floor(legacy.pixels[0]/2),legacy.pixels[1]]);
const result={schema:'scene-assembly-pilot-v1',scope:'one new modular cart recipe, no runtime registration / formal map collision',batch:receipt.batch,variants,densityResults,footprints,actualSwaps:{cargoPixelExact:true,prefabReplacement:true},shadow:{shadowChanged,shadowDarkened,opaqueChanged},negative,legacyAnchorUnchanged:true};
writeFileSync(new URL('preview/pilot-quality.json',root),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({count:variants.length,densityResults,footprints,negative},null,2));
