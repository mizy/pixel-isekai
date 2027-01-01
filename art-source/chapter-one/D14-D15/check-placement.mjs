import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';import {runnerImport} from 'vite';
const root=path.dirname(fileURLToPath(import.meta.url));
const {createWorldQuery}=(await runnerImport(path.resolve('src/world/generation/layout.ts'),{configFile:false})).module;
const {farmVegetablePatches}=(await runnerImport(path.resolve('src/world/generation/farm-vegetable-ground.ts'),{configFile:false})).module;
const {T}= (await runnerImport(path.resolve('src/world/generation/tiles.ts'),{configFile:false})).module;
const {TILE,PLACES}=(await runnerImport(path.resolve('src/data/index.ts'),{configFile:false})).module;
const world=createWorldQuery('full'),cfg=JSON.parse(fs.readFileSync(path.join(root,'identities.json'))),center=t=>(t+.5)*TILE;
const can=([x,z])=>!world.circleBlocked(center(x),center(z),5),route=[];
for(const id of cfg.identities){
 assert(!world.npcSpawns.some(n=>n.id===id.id),'identity already exists; do not duplicate');
 assert(can(id.spawnTile));
 const cells=[];
 for(let j=1;j<id.activityTiles.length;j++){
  const [x,z]=id.activityTiles[j-1],[X,Z]=id.activityTiles[j];assert(x===X||z===Z);const step=[Math.sign(X-x),Math.sign(Z-z)],len=Math.max(Math.abs(X-x),Math.abs(Z-z));
  for(let k=0;k<=len;k++){const p=[x+step[0]*k,z+step[1]*k];assert(can(p),'blocked '+id.id+' '+p);const g=world.surfaceAt(...p);assert(g!==T.CROP,'avoid wheat walking');cells.push({tile:p,terrain:g})}
 }
 if(id.id==='farmer'){
  assert.equal(world.surfaceAt(...id.hoeSoilTile),T.HERB_SOIL);
  assert.equal(world.surfaceAt(...id.harvestTile),T.HERB_SOIL);
  const patch=farmVegetablePatches({getG:world.surfaceAt,query:{circleBlocked:world.circleBlocked}}).find(p=>p.z===id.harvestTile[1]&&p.cells.includes(id.harvestTile[0]));assert(patch?.kind==='mature');
  id.proofCropPatch=patch;
 }
 route.push({id:id.id,spawn:id.spawnTile,route:cells,crop:id.proofCropPatch??null});
}
fs.writeFileSync(path.join(root,'placement-report.json'),JSON.stringify({base:'47da8f0c1a74f5155777cb5a20b508cdb3e2a98d',collisionRadius:5,TILE,plaza:PLACES.plaza,farm:PLACES.farm,route,ownership:'actual current world collision and original crop patch check; these new actors are not yet registered, no changes to navigation or quests'},null,2)+'\n');
console.log('actual world candidate routes',route.map(r=>[r.id,r.route.length,r.crop?.kind]));
