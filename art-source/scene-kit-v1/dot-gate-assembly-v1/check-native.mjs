import assert from'node:assert/strict';import{createCanvas,loadImage}from'@napi-rs/canvas';import{readFileSync,writeFileSync}from'node:fs';import{createHash}from'node:crypto';import{resolveAssembly,validatePrefab}from'../../../tools/scenes/assembly-contract.mjs';import{walkProof}from'../../../tools/scenes/assembly-walk-depth.mjs';
const root=new URL('./',import.meta.url),read=p=>readFileSync(new URL(p,root)),json=p=>JSON.parse(read(p)),sha=b=>createHash('sha256').update(b).digest('hex'),m=json('recipe.json'),policy=m.viewPolicy,manifest=json('source-manifest.json'),receipt=json('build-receipt.json'),sh=json('shadow-manifest.json');
const native=new URL('../../../.verify/scene-v2/assets/'+receipt.batch+'/',root),index=JSON.parse(readFileSync(new URL('index.json',native))),pieces=new Map([...index.pieces,...index.assets].map(p=>[p.key??p.type,p])),np=k=>readFileSync(new URL(pieces.get(k).id+'.png',native)),load=b=>loadImage(b);
const open=resolveAssembly(m.recipe,m.parts,'open'),closed=resolveAssembly(m.recipe,m.parts,'closed'),good=walkProof(open,policy.entryPath,policy.walkRadius),blocked=walkProof(closed,policy.entryPath,policy.walkRadius),side=walkProof(open,[[9,8],[9,-15]],policy.walkRadius),wrong=walkProof(open,[[21,8],[21,-15]],policy.walkRadius);
assert.equal(good.status,'OBSERVED');assert(good.continuousCollisionClear);assert.equal(blocked.status,'REVIEW');assert(blocked.collision>0);assert(side.collision>0&&wrong.collision>0);
assert.deepEqual(open.anchor,closed.anchor);assert.deepEqual(open.footprint,closed.footprint);assert.deepEqual(open.nodes.find(n=>n.mount==='frame'),closed.nodes.find(n=>n.mount==='frame'));assert.throws(()=>resolveAssembly(m.recipe,m.parts,'open',{left:'pilot-gate-left-closed'}),/immutable/);assert.throws(()=>resolveAssembly(m.recipe,m.parts,'nonexistent'),/unknown variant/);
const rgba=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data,eq=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]),diff=(a,b)=>{let pixels=0,max=0;for(let i=0;i<a.length;i+=4){if(!eq(a.subarray(i,i+4),b.subarray(i,i+4)))pixels++;for(let j=0;j<4;j++)max=Math.max(max,Math.abs(a[i+j]-b[i+j]));}return{pixels,max};};
const results=[];
for(const row of manifest.rows){
 const d=row.density,n=64*d,c=createCanvas(n,n),g=c.getContext('2d'),source=readFileSync(row.source);assert.equal(sha(source),row.sourceSha256);
 const p={};for(const name of Object.keys(row.parts)){const b=read('parts/gate-'+name+'-'+d+'x.png');assert.equal(sha(b),row.parts[name]);p[name]=await load(b);}
 function render(state){g.clearRect(0,0,n,n);for(const name of ['left','right'])g.drawImage(p[name+(state==='closed'?'-closed':'')],0,0);g.drawImage(p.frame,0,0);return rgba(c);}
 g.drawImage(await load(source),0,0);const old=rgba(c),a=render('open'),b=render('closed');assert(eq(old,a));
 g.clearRect(0,0,n,n);g.drawImage(p.frame,0,0);const f=rgba(c);let fixed=0,frameChanged=0,gapInk=0,closedInk=0;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const k=(y*n+x)*4;if(f[k+3]===255){fixed++;if(!eq(a.subarray(k,k+4),b.subarray(k,k+4)))frameChanged++;}if(x>=29*d&&x<35*d&&y>=28*d&&y<55*d){if(a[k+3]>=128)gapInk++;if(b[k+3]>=128)closedInk++;}}
 assert(fixed>100&&frameChanged===0&&gapInk===0&&closedInk>5*d*d,'state visual gap/immutable masonry '+d);
 const shadows={};for(const key of ['cast','contact']){const q=createCanvas(96*d,96*d),qg=q.getContext('2d'),aa=[];for(const state of ['open','closed']){const z=sh[state][key],base=state==='open'?'../dot-travel-structures-v2/':'',im=await load(read(base+z['art'+d+'x']));qg.clearRect(0,0,q.width,q.height);qg.drawImage(im,(z.rect[0]+16)*d,(z.rect[1]+16)*d,z.rect[2]*d,z.rect[3]*d);aa.push(rgba(q));}shadows[key]=diff(...aa);assert(shadows[key].pixels>0,'changed relevant shadow '+key);}
 results.push({density:d,openSourceExact:true,fixedOpaquePixels:fixed,fixedChanged:frameChanged,openGapInk:gapInk,closedGapInk:closedInk,stateDiff:diff(a,b),shadows});
}
const c=createCanvas(192,192),g=c.getContext('2d'),orig=await load(readFileSync(manifest.rows[1].source));g.drawImage(orig,0,0,192,192);const original=rgba(c);
for(const [state,a] of Object.entries({open,closed})){
 const obj=pieces.get('pilot-gate-'+state+'-object'),yard=pieces.get('pilot-gate-'+state+'-yard');assert.deepEqual(obj.anchor,[96,174]);assert.deepEqual(obj.sortPoint,[96,168]);assert.equal(obj.layers.length,3);assert.equal(obj.layers.filter(x=>x.swap).length,0);
 g.clearRect(0,0,192,192);g.drawImage(await load(np('pilot-gate-'+state+'-object')),0,0);const actual=rgba(c);if(state==='open')assert(eq(original,actual),'native old open');
 const objLayer=yard.layers.find(x=>x.ref==='pilot-gate-'+state+'-object'),instance=m.prefabs.find(x=>x.id.endsWith(state+'-yard')).assembly.instances[0];assert.deepEqual([objLayer.box[0]+96,objLayer.box[1]+174],instance.origin.map(v=>v*3));assert.equal(instance.state,state);
 // Read actual native layers, rebuild whole prefab and compare actual output.
 const w=createCanvas(...yard.pixels),wg=w.getContext('2d');for(const layer of yard.layers)wg.drawImage(await load(np(layer.ref)),...layer.box);const rebuilt=rgba(w);wg.clearRect(0,0,w.width,w.height);wg.drawImage(await load(np('pilot-gate-'+state+'-yard')),0,0);assert(eq(rebuilt,rgba(w)));
 writeFileSync(new URL('preview/'+state+'-native.png',root),np('pilot-gate-'+state+'-object'));writeFileSync(new URL('preview/'+state+'-yard.png',root),np('pilot-gate-'+state+'-yard'));
}
const result={schema:'scene-gate-pilot-v1',scope:'candidate local plane and actual native state pixels; not formal simulation, closed art derived from original leaf projection',batch:receipt.batch,openSourceExact:true,nativeOpenExact:true,nativePrefabsExact:true,states:results,walk:{open:good,closed:blocked,openLeaf:side,post:wrong},logicalAnchor:open.anchor,nativeAnchor:[96,174],hinges:policy.hinges,explicitStates:true};
writeFileSync(new URL('preview/gate-quality.json',root),JSON.stringify(result,null,2)+'\n');console.log(result);
