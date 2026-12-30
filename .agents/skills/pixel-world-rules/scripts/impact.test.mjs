import assert from 'node:assert/strict';
import test from 'node:test';
import {world,data} from '../../../../scripts/simulation/rules.mjs';

const transfer={stone:1,wood:.6,metal:1.15,flesh:1,clay:.75};
for(const [material,k] of Object.entries(transfer)){
  test('法向冲击与横向击退 · '+material+' · 240 组边界和单调性',()=>{
    assert.equal(data.MATERIALS[material].transfer,k);
    for(const mass of [.25,1,2,4]){
      for(const part of ['head','body','surface']){
        for(const normal of [{x:1,y:0,z:0},{x:0,y:-1,z:0},{x:0,y:0,z:1},{x:.6,y:0,z:.8}]){
          let last={damage:0,kb:0};
          for(const v of [0,45,90,180,720]){
            const point={x:0,y:0,z:10};
            const velocity={x:normal.x*v,y:normal.y*v,z:normal.z*v};
            const fact={material,mass,part,normalSpeed:v,normal,point,velocity};
            const result=world.physicalImpact(fact);
            const raw=mass*k*(part==='head'?12:8)*(v/180)**2;
            const horizontal=Math.sqrt(1-normal.z**2);
            const desc=JSON.stringify(fact);
            assert.equal(result.damage,Math.min(32,Math.round(raw)),desc);
            assert.ok(Math.abs(result.kb-horizontal*Math.min(14,7*mass*k*v/180))<1e-9,desc);
            assert.ok(result.damage>=last.damage&&result.kb>=last.kb,desc);
            last=result;
          }
        }
      }
    }
  });
}
