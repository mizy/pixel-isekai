import test from'node:test';import assert from'node:assert/strict';
import{readFileSync}from'node:fs';import{createHash}from'node:crypto';
import{resolveAssembly,pixelAnchor,validatePrefab,verifyLegacySwap}from'../../tools/scenes/assembly-contract.mjs';
const path=new URL('../../art-source/scene-kit-v1/dot-assembly-pilot-v1/',import.meta.url),read=f=>JSON.parse(readFileSync(new URL(f,path))),m=read('recipe.json');
test('canonical L2 anchors scale to output and stable ground metadata across 4 cargo states',()=>{
 assert.deepEqual(pixelAnchor(m.recipe,[192,192]).anchor,[96,174]);assert.deepEqual(pixelAnchor(m.recipe,[256,256]).anchor,[128,232]);
 const variants=m.recipe.variants.map(v=>resolveAssembly(m.recipe,m.parts,v.id));assert.equal(variants.length,4);assert.equal(variants[3].nodes.length,4);
 for(const a of variants){assert.deepEqual(a.footprint,variants[0].footprint);assert.deepEqual(a.collision,variants[0].collision);assert(a.nodes.every(n=>n.point.every((v,i)=>n.box[i]+n.plug[i]===v)));}
});
test('compatibility cannot be relaxed by same slot or family',()=>{
 const a=m.parts.find(p=>p.id==='pilot-cart-ore'),b=m.parts.find(p=>p.id==='pilot-cart-crystal');assert.doesNotThrow(()=>verifyLegacySwap({assembly:a},{assembly:b}));
 for(const patch of [{facing:'back'},{support:'wall'},{footprint:[31,14]},{plug:[17,25]},{logicalSize:[35,25]}])assert.throws(()=>verifyLegacySwap({assembly:a},{assembly:{...b,...patch}}));
 assert.throws(()=>resolveAssembly(m.recipe,m.parts,'ore',{cargo:'pilot-cart-wheel'}));assert.throws(()=>resolveAssembly(m.recipe,m.parts,'ore',{'wheel-right':null}));
 const r=structuredClone(m.recipe);r.mounts.find(x=>x.id==='cargo').surface='nonsense';assert.throws(()=>resolveAssembly(r,m.parts,'ore'));
});
test('actual initial load station at prefab edge fails; corrected arrangement fits',()=>{
 const ore=resolveAssembly(m.recipe,m.parts,'ore'),empty=resolveAssembly(m.recipe,m.parts,'empty'),inst=[{id:'one',facing:'front-right',origin:[44,66],assembly:ore},{id:'two',facing:'front-right',origin:[116,96],assembly:empty}];
 assert.equal(validatePrefab(inst,[0,0,160,112]).length,2);
 assert.throws(()=>validatePrefab([inst[0],{...inst[1],origin:[116,98]}],[0,0,160,112]),/interaction outside/);
 assert.throws(()=>validatePrefab([inst[0],{...inst[1],origin:[50,65]}],[0,0,160,112]),/overlap/);
 // Touching footprints with second object covering first load point, but no physical overlap.
 assert.throws(()=>validatePrefab([inst[0],{...inst[1],origin:[44,86]}],[0,0,160,112]),/interaction blocked/);
});
test('all 48 legacy independent sources and manifests unchanged at recorded hashes',()=>{
 const index=read('legacy-v2-index.json');assert.equal(index.count,48);
 const sha=b=>createHash('sha256').update(b).digest('hex');
 for(const r of index.items){const p=new URL('../'+r.batch+'/',path);assert.equal(sha(readFileSync(new URL('asset-manifest.json',p))),r.manifestSha256);assert.equal(sha(readFileSync(new URL(r.art4x,p))),r.art4xSha256);assert.equal(sha(readFileSync(new URL(r.art1x,p))),r.art1xSha256);}
});
