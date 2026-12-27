import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './load.mjs';
const { createWorldQuery } = await load('world');
const { TILE, POIS } = await load('data');
const world=createWorldQuery();
const center=t=>(t+.5)*TILE;
const free=(x,z)=>!world.circleBlocked(center(x),center(z),6);
const route=[
  [159,124],[160,124],[161,124],[162,124],[163,124],[164,124],[164,123],[164,122],
  [165,122],[166,122],[167,122],[168,122],[168,121],[168,120],[168,119],[168,118],
  [167,118],[166,118],[165,118],[165,117],[165,116],[165,115],[164,115],[163,115],
  [162,115],[161,115],[160,115],[159,115],
];

test('north-road wayfarer loop is continuous dry visible terrain with two exits to the original road',()=>{
  for(let i=0;i<route.length;i++){
    const [x,z]=route[i];
    assert.ok(free(x,z),`blocked trail cell ${x},${z}`);
    assert.ok(['dirt','ruin','cobble'].includes(world.tileKindAt(x,z)),`no visible trail ${x},${z}`);
    if(i)assert.equal(Math.abs(x-route[i-1][0])+Math.abs(z-route[i-1][1]),1);
  }
  for(let z=112;z<=132;z++)assert.ok(free(159,z),`main road blocked at ${z}`);
  assert.equal(world.tileKindAt(166,122),'ruin');
});

test('the north-road stele, camp and fishing spot retain their original interaction IDs/locations',()=>{
  for(const [id,x,z] of [['stele_north',166,122],['camp_north',171,99],['fishing_lake',202,66]]){
    const matches=POIS.filter(p=>p.id===id);
    assert.equal(matches.length,1);assert.equal(matches[0].tx,x);assert.equal(matches[0].tz,z);
    const objects=world.objectInteractables.filter(p=>p.id===`poi_${id}`);
    assert.equal(objects.length,1);assert.equal(objects[0].x,center(x));assert.equal(objects[0].y,center(z));
    assert.ok([-1,0,1].some(dx=>[-1,0,1].some(dz=>free(x+dx,z+dz))), 'no interactable approach');
  }
  // The new decorative loop must not carve through the actual town wall or lake.
  assert.ok(!free(156,130));
  assert.ok(!free(192,56));assert.equal(world.tileKindAt(192,56),'water');
});
