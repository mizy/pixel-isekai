import assert from'node:assert/strict';import{createCanvas,loadImage}from'@napi-rs/canvas';import{readFileSync,writeFileSync}from'node:fs';import{createHash}from'node:crypto';import{resolveAssembly,validatePrefab}from'../../../tools/scenes/assembly-contract.mjs';import{walkProof}from'../../../tools/scenes/assembly-walk-depth.mjs';import{projection}from'../../../.agents/skills/pixel-benchmark/scripts/scene-metrics.mjs';import{operate}from'./chest-state.mjs';
const root=new URL('./',import.meta.url),read=p=>readFileSync(new URL(p,root)),json=p=>JSON.parse(read(p)),sha=b=>createHash('sha256').update(b).digest('hex'),m=json('recipe.json'),receipt=json('build-receipt.json'),sh=json('shadow-manifest.json'),manifest=json('source-manifest.json');
assert.equal(sha(read('source/chest-parts.png')),manifest.sourceSha256);
for(const [id,x]of Object.entries(manifest.rows)){assert.equal(sha(read('parts/'+id+'-4x.png')),x.sha4x);assert.equal(sha(read('parts/'+id+'-1x.png')),x.sha1x);}
const a=resolveAssembly(m.recipe,m.parts,'open'),b=resolveAssembly(m.recipe,m.parts,'closed');
assert.deepEqual(a.anchor,b.anchor);assert.deepEqual(a.footprint,b.footprint);assert.deepEqual(a.collision,b.collision);assert.deepEqual(a.nodes.find(n=>n.mount==='body'),b.nodes.find(n=>n.mount==='body'));assert.deepEqual(a.nodes.find(n=>n.mount==='lid-open').point,b.nodes.find(n=>n.mount==='lid-closed').point);
assert.equal(a.nodes.length,2);assert.equal(b.nodes.length,2);
const op=operate(m,'closed',[0,6]),cl=operate(m,op.state,[0,6]);assert.deepEqual([op,cl],[{ok:true,state:'open',verb:'open'},{ok:true,state:'closed',verb:'close'}]);const invalid=[operate(m,'closed',[0,0]),operate(m,'closed',[10,6]),operate(m,'unknown',[0,6])];assert(invalid.every(v=>!v.ok));
for(const x of [a,b])assert(walkProof(x,[[0,8],[0,-20]],1.5).collision>0);
const projectionReport=projection(Array.from({length:4},()=>[0,0,1,0]),[[41,141,215,141],[42,224,211,224],[41,144,215,144],[40,80,216,80]]);assert(projectionReport.ok);
assert(!projection([[0,0,1,0]],[[40,80,216,96]]).ok);
const native=new URL('../../../.verify/scene-v2/assets/'+receipt.batch+'/',root),index=JSON.parse(readFileSync(new URL('index.json',native))),pieces=new Map([...index.pieces,...index.assets].map(p=>[p.key??p.type,p])),np=k=>readFileSync(new URL(pieces.get(k).id+'.png',native)),img=b=>loadImage(b),rgba=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
const eq=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]),diff=(a,b)=>{let pixels=0,max=0;for(let k=0;k<a.length;k+=4){if(!eq(a.subarray(k,k+4),b.subarray(k,k+4)))pixels++;for(let j=0;j<4;j++)max=Math.max(max,Math.abs(a[k+j]-b[k+j]));}return{pixels,max};};
const res=[];
for(const d of [1,3,4]){
 const n=64*d,c=createCanvas(n,n),g=c.getContext('2d'),p={};for(const k of ['body','lid-open','lid-closed'])p[k]=await img(read('parts/'+k+'-'+d+'x.png'));
 const render=s=>{g.clearRect(0,0,n,n);for(const k of s==='open'?['lid-open','body']:['body','lid-closed'])g.drawImage(p[k],0,0);return rgba(c);};
 const o=render('open'),z=render('closed');g.clearRect(0,0,n,n);g.drawImage(p.body,0,0);const body=rgba(c);let mouth=0,covered=0,fixed=0,staticPixels=0,extra=0;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const k=(y*n+x)*4;
  if(y>=42*d&&body[k+3]===255){fixed++;if(eq(o.subarray(k,k+4),z.subarray(k,k+4))&&eq(z.subarray(k,k+4),body.subarray(k,k+4)))staticPixels++;}
  if(x>=15*d&&x<49*d&&y>=22*d&&y<34*d&&body[k+3]>=128){mouth++;if(!eq(o.subarray(k,k+4),z.subarray(k,k+4)))covered++;}
  if(y>=42*d&&!eq(o.subarray(k,k+4),z.subarray(k,k+4)))extra++;
 }
 assert(fixed>100&&staticPixels===fixed&&extra===0,'lower box must stay fixed');
 assert(mouth>100&&covered/mouth>.98,'closed lid must cover visible cavity');
 if(d===3)for(const state of ['open','closed']){
  const obj=pieces.get('pilot-chest-'+state+'-object'),room=pieces.get('pilot-chest-'+state+'-room');assert.deepEqual(obj.anchor,[96,174]);assert.deepEqual(obj.sortPoint,[96,168]);assert.equal(obj.layers.length,2);assert.equal(obj.layers.filter(x=>x.swap).length,0);
  g.clearRect(0,0,n,n);g.drawImage(await img(np('pilot-chest-'+state+'-object')),0,0);assert(eq(rgba(c),state==='open'?o:z));
  const w=createCanvas(...room.pixels),wg=w.getContext('2d');for(const layer of room.layers)wg.drawImage(await img(np(layer.ref)),...layer.box);const actual=rgba(w);wg.clearRect(0,0,w.width,w.height);wg.drawImage(await img(np('pilot-chest-'+state+'-room')),0,0);assert(eq(actual,rgba(w)));
  writeFileSync(new URL('preview/'+state+'-native.png',root),np('pilot-chest-'+state+'-object'));writeFileSync(new URL('preview/'+state+'-room.png',root),np('pilot-chest-'+state+'-room'));
 }
 if(d!==3){
  const sc=createCanvas(96*d,96*d),sg=sc.getContext('2d'),s=[];for(const state of ['open','closed']){const f=sh[state];sg.clearRect(0,0,sc.width,sc.height);sg.drawImage(await img(read(f['art'+d+'x'])),(f.rect[0]+16)*d,(f.rect[1]+16)*d,f.rect[2]*d,f.rect[3]*d);s.push(rgba(sc));}
  const shadowDiff=diff(...s);assert(shadowDiff.pixels>0);res.push({density:d,fixedOpaquePixels:fixed,fixedChanged:fixed-staticPixels,closedMouthCoverage:covered/mouth,mouthPixels:mouth,stateDiff:diff(o,z),castDiff:shadowDiff});
 }else res.push({density:d,fixedOpaquePixels:fixed,fixedChanged:fixed-staticPixels,closedMouthCoverage:covered/mouth,mouthPixels:mouth,stateDiff:diff(o,z),nativeExact:true});
}
const out={scope:'candidate two physical end states and stand position; no continuous lid animation, collision/loot/inventory runtime not registered',batch:receipt.batch,projection:projectionReport,interaction:{operateOpen:op,operateClose:cl,invalid},hinge:m.hinge,nativeAnchor:[96,174],sharedContact:sh.contact,stateResults:res};writeFileSync(new URL('preview/chest-quality.json',root),JSON.stringify(out,null,2)+'\n');console.log(out);
