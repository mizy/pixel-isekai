import assert from 'node:assert/strict';
import {test} from 'node:test';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
import {load} from './load.mjs';
const {SOUTH_MEADOW_ENCOUNTER, WEST_MIXED_ENCOUNTER, SOUTH_ROAD_RESIDENTS, monsterBase, POIS, southRoadDialogue}=await load('data');
const {worldLayout}=(await runnerImport(resolve('src/world/generation/layout.ts'),{configFile:false})).module;
const point=n=>({x:n.tx*16+8,y:n.tz*16+8}),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
test('optional southwest meadow appends exactly three existing profiles far from original road and POIs',()=>{
  assert.deepEqual(SOUTH_MEADOW_ENCOUNTER.map(m=>[m.kind,!!m.elite]),[['spore_mushroom',false],['forest_wolf',true],['thorn_vine',false]]);
  for(const mode of ['base','streets','full']){
    const w=worldLayout(mode),q=w.query,after=q.monsterSpawns,group=SOUTH_MEADOW_ENCOUNTER,center=point({tx:139,tz:250}),retreat=point({tx:160,tz:245});
    assert.equal(after.length,46);assert.deepEqual(after.slice(-6,-3),WEST_MIXED_ENCOUNTER);assert.deepEqual(after.slice(-3),group);
    assert.ok(!q.circleBlocked(center.x,center.y,24));assert.ok(!q.circleBlocked(retreat.x,retreat.y,24));
    assert.ok(w.navigation.reachable(q.playerSpawn.x,q.playerSpawn.y,center.x,center.y));
    assert.ok(w.navigation.reachable(center.x,center.y,retreat.x,retreat.y));
    for(const m of group){
      const p=point(m); assert.equal(q.tileKindAt(m.tx,m.tz),'grass');
      assert.ok(!q.circleBlocked(p.x,p.y,24));assert.ok(dist(p,center)<monsterBase(m.kind).aggroR);
      assert.ok(dist(p,point(SOUTH_ROAD_RESIDENTS[0]))>400);
      assert.ok(dist(p,retreat)>monsterBase(m.kind).aggroR+100);
      assert.ok(POIS.every(o=>dist(p,point(o))>300));
      assert.ok(after.slice(0,-3).every(o=>dist(p,point(o))>300));
    }
  }
});
test('keeper offers optional meadow only when its existing spawn group is available',()=>{
  const f={chest:false,fishing:false,camp:false,side:'idle'};
  assert.match(southRoadDialogue('south_keeper',{...f,meadowEncounter:true}).join(''),/二十格.*风草狼.*菌帽行者.*荆棘藤.*不必挑战/);
  assert.doesNotMatch(southRoadDialogue('south_keeper',f).join(''),/风草狼/);
  assert.doesNotMatch(southRoadDialogue('river_netmender',{...f,meadowEncounter:true}).join(''),/风草狼/);
});
