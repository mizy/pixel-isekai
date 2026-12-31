import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {resolve} from 'node:path';import {createHash} from 'node:crypto';import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {T}=await load('src/world/generation/tiles.ts'),{farmVegetablePatches,createFarmVegetablePainter}=await load('src/world/generation/farm-vegetable-ground.ts');
const plots=[[194,148],[224,148],[194,164],[224,164],[194,178],[224,178],[194,192],[224,192]];
const getG=(x,z)=>{for(const [a,b] of plots)if(x>a&&x<a+24&&z>b&&z<b+8)return (z-b)%2?T.HERB_SOIL:T.CROP;return T.DIRT_DARK;};
const input={getG,query:{circleBlocked:()=>false}};
const key=k=>'farm-vegetable-'+k+'-v1',asset=k=>({img:{id:k,naturalWidth:192,naturalHeight:48}});
const fake=()=>{const calls=[],c={save(){},restore(){},beginPath(){},rect(...v){calls.push(['clip',...v])},clip(){},drawImage(...v){calls.push(['draw',...v])}};return {c,calls};};
test('each of 8 plots has four distinct native 4×1 vegetable patches; original wheat, borders and town garden excluded',()=>{
 const p=farmVegetablePatches(input);assert.equal(p.length,32);assert.equal(p.filter(q=>q.kind==='mature').length,16);assert.equal(p.filter(q=>q.kind==='young').length,16);
 const ids=p.flatMap(q=>q.cells.map(x=>x+','+q.z));assert.equal(ids.length,new Set(ids).size);for(const q of p)for(const x of q.cells)assert.equal(getG(x,q.z),T.HERB_SOIL);
 assert.equal(farmVegetablePatches({...input,query:{circleBlocked:(x,y)=>x===p[0].x*16+8&&y===p[0].z*16+8}}).length,31);
 const env={hdScale:3,props:{[key('mature')]:[asset('mature')],[key('young')]:[asset('young')]}},draw=createFarmVegetablePainter(input,env);
 for(const q of p)for(const x of q.cells){const {c,calls}=fake();draw(c,x,q.z,T.HERB_SOIL);assert.deepEqual(calls[0],['clip',x*16,q.z*16,16,16]);assert.deepEqual(calls[1],['draw',env.props[key(q.kind)][0].img,q.x*16,q.z*16,64,16]);}
 for(const [x,z,t] of [[146,190,T.HERB_SOIL],[200,150,T.CROP],[194,149,T.DIRT_DARK]]){const {c,calls}=fake();draw(c,x,z,t);assert.deepEqual(calls,[]);}
});
test('both authored textures optional and exact source hash; missing or bad size draws nothing over original soil',()=>{
 const source=JSON.parse(fs.readFileSync('art-source/farm-vegetable-rows-v1/source.json'));const hash=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');assert.equal(hash('art-source/farm-vegetable-rows-v1/original-atlas.png'),source.original.sha256);
 const m=JSON.parse(fs.readFileSync('public/assets/ai/env/env.json'));for(const p of source.assets){assert.deepEqual([m.props[p.id][0].ox,m.props[p.id][0].oy],[-32,-8]);assert.equal(hash(p.file),p.sha256);}
 for(const props of [{},{[key('young')]:[{img:{naturalWidth:191,naturalHeight:48}}]}]){const p=farmVegetablePatches(input)[0],{c,calls}=fake();createFarmVegetablePainter(input,{hdScale:3,props})(c,p.x,p.z,T.HERB_SOIL);assert.deepEqual(calls,[]);}
});

test('all three ORIGINAL world layouts retain 32 legal patches, existing tile ids and interactables',async()=>{
 const {worldLayout}=await load('src/world/generation/layout.ts');
 for(const kind of ['base','streets','full']){
  const w=worldLayout(kind),before=JSON.stringify(w.ground),interactions=JSON.stringify(w.query.objectInteractables);
  const p=farmVegetablePatches(w);assert.equal(p.length,32);assert.equal(p.filter(q=>q.kind==='mature').length,16);
  for(const q of p)for(const x of q.cells){assert.equal(w.getG(x,q.z),T.HERB_SOIL);assert.equal(w.query.circleBlocked(x*16+8,q.z*16+8,6),false);}
  assert.equal(JSON.stringify(w.ground),before);assert.equal(JSON.stringify(w.query.objectInteractables),interactions);
 }
});
