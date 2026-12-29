import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {createValleyQuery}=await load('src/world/generation/valley.ts');
const {T}=await load('src/world/generation/tiles.ts');
const {valleyApproachCells,createValleyApproachPainter}=await load('src/world/generation/valley-d1-approach.ts');
const raw={grass:T.GRASS,dirt:T.DIRT,cobble:T.COBBLE,stone:T.STONE,sand:T.SAND,ruin:T.RUIN_FLOOR,water:T.WATER,bridge:T.BRIDGE,void:T.VOID_A,forest:T.FOREST};
const input=open=>{const query=createValleyQuery(open);return {query,getG:(x,z)=>raw[query.tileKindAt(x,z)]};};
const draw=(paint,x,z,tile)=>{const rows=[];paint({fillStyle:'',fillRect(...r){rows.push([this.fillStyle,...r]);}},x,z,tile);return rows;};
test('east court paper fibers only on original dry, reachable grass in both bridge states',()=>{
  const plans=[false,true].map(open=>{
    const q=input(open),cells=valleyApproachCells(q);
    assert.equal(cells.length,10);
    for(const m of cells){
      assert.equal(q.query.tileKindAt(m.x,m.z),'grass');
      assert.equal(q.query.circleBlocked(m.x*16+8,m.z*16+8,6),false);
      assert.equal(q.query.reachable(q.query.destination.x,q.query.destination.y,m.x*16+8,m.z*16+8),true);
    }
    return cells;
  });
  assert.deepEqual(plans[0],plans[1]);
});
test('matte ground detail remains clipped, deterministic and sparse; refuses changed or blocked ground',()=>{
  const q=input(false),p=createValleyApproachPainter(q);
  for(const m of valleyApproachCells(q)){
    const a=draw(p,m.x,m.z,m.tile);assert.deepEqual(a,draw(p,m.x,m.z,m.tile));
    assert.ok(a.length>=3&&a.length<=7);
    for(const [,x,y,w,h] of a)assert.ok(x>=m.x*16&&y>=m.z*16&&x+w<=(m.x+1)*16&&y+h<=(m.z+1)*16);
    for(const t of [T.WATER,T.BRIDGE,T.DIRT,T.VOID_A])assert.deepEqual(draw(p,m.x,m.z,t),[]);
  }
  const invalid={getG:(x,z)=>x===71&&z===48?T.WATER:q.getG(x,z),query:{circleBlocked:(x,y,r)=>x===72*16+8&&y===48*16+8||q.query.circleBlocked(x,y,r)}};
  assert.ok(!valleyApproachCells(invalid).some(m=>m.x===71&&m.z===48||m.x===72&&m.z===48));
});
const {paintValleyCourtBreeze}=await load('src/scenes/overworld/valleyPainting.ts');
test('court breeze stays anchored in grass at every phase and is invisible from the ferry view',()=>{
  const q=input(false);
  for(const [tx,tz] of [[69,48],[75,47]])assert.equal(q.query.tileKindAt(tx,tz),'grass');
  const frame=(time,cam={x:68*16,y:46*16},view={x:160,y:90})=>{
    const records=[];paintValleyCourtBreeze({fillStyle:'',fillRect(...r){records.push([this.fillStyle,...r]);}},cam,view,time);return records;
  };
  const a=frame(0),b=frame(.5);assert.equal(a.length,12);assert.equal(b.length,12);
  assert.notDeepEqual(a,b);
  for(let i=0;i<2;i++)assert.deepEqual(a[i*6],b[i*6]);
  for(const [,x,y,w,h] of [...a,...b])assert.ok(x>=0&&y>=0&&x+w<=160&&y+h<=90);
  assert.deepEqual(frame(1,{x:78*16-120,y:33*16-90},{x:240,y:180}),[]);
});
