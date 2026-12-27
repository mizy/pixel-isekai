import assert from 'node:assert/strict';
import test from 'node:test';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
import {load} from './load.mjs';
const loadLocal=async f=>(await runnerImport(resolve('src/world/generation/'+f+'.ts'),{configFile:false})).module;
const {createValleyQuery}=await load('world');
const {VALLEY,TILE}=await load('data');
const {T}=await loadLocal('tiles');
const {valleyGroundMark,paintValleyGround}=await loadLocal('valley-ground-art');
const tiles={grass:T.GRASS,forest:T.FOREST,dirt:T.DIRT,cobble:T.COBBLE,stone:T.STONE,sand:T.SAND,ruin:T.RUIN_FLOOR,water:T.WATER,void:T.VOID_A,bridge:T.BRIDGE};
const center=n=>n*TILE+TILE/2;

test('all four faded-valley landmarks use the original dry cells; movement geometry, actors and bridges excluded',()=>{
  for(const restored of [false,true]){
    const q=createValleyQuery(restored),marks=new Map();
    for(let z=0;z<96;z++)for(let x=0;x<96;x++){
      const original=q.tileKindAt(x,z),t=tiles[original];assert.notEqual(t,undefined,original);
      const m=valleyGroundMark(x,z,t);
      if(m){
        assert.ok(!q.circleBlocked(center(x),center(z),6),`mark on blocked cell ${x},${z}`);
        assert.ok(!['void','water','bridge'].includes(original));
        marks.set(m,(marks.get(m)||0)+1);
      }
      for(const field of ['entry','exit','clue','guard','destination','lamp','memory']){
        const p=VALLEY[field];if(p.tx===x&&p.tz===z)assert.equal(m,null,`story site ${field} decorated`);
      }
    }
    assert.equal(marks.size,9);assert.ok([...marks.values()].reduce((a,b)=>a+b,0)>=85);
    assert.ok(marks.get('quay-deck')>=10&&marks.get('terrace-border')>=25&&marks.get('bridge-remnant')>=14&&marks.get('ridge-edge')>=15);
  }
});
test('every visual mark and mist wash is deterministic, stays inside its own tile and never paints the water, void or a bridge',()=>{
  const capture=(x,z,t)=>{const records=[];let style;
    const c={set fillStyle(v){style=v},fillRect(u,v,w,h){assert.ok(w>0&&h>0&&u>=x*TILE&&v>=z*TILE&&u+w<=(x+1)*TILE&&v+h<=(z+1)*TILE,`spill at ${x},${z}`);records.push([style,u,v,w,h])}};
    paintValleyGround(c,x,z,t);return records;
  };
  for(let z=0;z<96;z++)for(let x=0;x<96;x++){
    for(const t of [T.WATER,T.WATER_DEEP,T.VOID_A,T.VOID_B,T.VOID_EDGE,T.BRIDGE]){
      assert.equal(valleyGroundMark(x,z,t),null);assert.deepEqual(capture(x,z,t),[]);
    }
    const q=create;const t=tiles[q.tileKindAt(x,z)];assert.deepEqual(capture(x,z,t),capture(x,z,t));
  }
});
const create=createValleyQuery(false);
