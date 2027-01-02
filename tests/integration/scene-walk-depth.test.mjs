import test from'node:test';import assert from'node:assert/strict';import{readFileSync}from'node:fs';import{createHash}from'node:crypto';
import{resolveAssembly}from'../../tools/scenes/assembly-contract.mjs';import{walkProof,depthPhase}from'../../tools/scenes/assembly-walk-depth.mjs';
const root=new URL('../../art-source/scene-kit-v1/dot-shelter-assembly-v1/',import.meta.url),read=p=>JSON.parse(readFileSync(new URL(p,root))),m=read('recipe.json'),r=read('preview/shelter-quality.json'),a=resolveAssembly(m.recipe,m.parts,'static'),v=m.viewPolicy;
test('single static L2 uses only two necessary depth layers and unchanged canonical anchor',()=>{
 assert.equal(m.recipe.variants.length,1);assert.equal(a.nodes.length,2);assert.deepEqual(a.nodes.map(x=>x.phase),['behind','front']);assert(a.nodes.every(n=>!n.swap));
 assert.deepEqual(r.assemblyAnchor,[96,174]);assert.deepEqual(r.sortPoint,[96,168]);assert.equal(r.nativeStaticExact,true);
 const sha=b=>createHash('sha256').update(b).digest('hex');
 for(const s of read('source-manifest.json').rows){assert.equal(sha(readFileSync(s.source)),s.sourceSha256);assert.equal(sha(readFileSync(new URL('parts/shelter-front-'+s.density+'x.png',root))),s.frontSha256);assert.equal(sha(readFileSync(new URL('parts/shelter-back-'+s.density+'x.png',root))),s.backSha256);}
});
test('real candidate entry: continuous collision margin and rejection of pillar, bench and independent walkable violation',()=>{
 assert.deepEqual(walkProof(a,v.entryPath,v.walkRadius),r.path);assert.equal(r.path.continuousCollisionClear,true);
 for(const [i,p]of [[[4,10],[4,-5]],[[-8,10],[-8,-13]],[[10,10],[10,-5]]].entries()){const q=walkProof(a,p,v.walkRadius);assert.equal(q.status,'REVIEW');assert.deepEqual(q,Object.fromEntries(Object.entries(r.negativePaths[i]).filter(([k])=>k!=='name')));}
 assert.equal(r.negativePaths[2].collision,0);assert(r.negativePaths[2].undeclared>0);
});
test('real three foot depth states, six source order failures, three native prefab order failures',()=>{
 for(const d of r.variants){assert.equal(d.sourceStaticExact,true);for(const p of d.poses){assert.equal(depthPhase(p.point[1],v),p.phase);assert(p.solidOverlap>2&&p.wrongChanged>2&&p.unrelated===0);}}
 assert.equal(r.nativeContext.staticExact,true);assert(r.nativeContext.context.every(p=>p.validChanged>5&&p.wrongChanged>5&&p.outside===0));
});
