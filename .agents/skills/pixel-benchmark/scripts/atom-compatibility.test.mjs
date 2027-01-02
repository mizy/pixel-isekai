import test from 'node:test';
import assert from 'node:assert/strict';
import {pairMatrix,compositeCompatibility} from './atom-compatibility.mjs';
test('quick pairwise covers every member reciprocally, batch enumerates unique adjacent products',()=>{
 const catalog={face:{a:'',b:'',c:''},hair:{x:'',y:'',z:'',p:''},hat:{h:''}};
 const quick=pairMatrix(catalog);for(const [slot,table] of Object.entries(catalog))
  for(const id of Object.keys(table))assert(quick.some(p=>[p.left,p.right].some(x=>x.slot===slot&&x.id===id)),slot+'/'+id);
 assert.equal(pairMatrix(catalog,'batch').length,3*4+4*1);
 assert.equal(new Set(quick.map(p=>p.key)).size,quick.length);
});
test('existing detached ornament is control, only newly introduced pair separation loses score',()=>{
 const raw=()=>{const a=new Uint8Array(10*10*4);for(let y=2;y<6;y++)for(let x=2;x<6;x++)a[(y*10+x)*4+3]=255;return a;};
 const a=raw(),b=raw(),combo=raw();
 assert.equal(compositeCompatibility(combo,a,b,10,'test').measurement.score,100);
 combo[(8*10+8)*4+3]=255;
 assert.equal(compositeCompatibility(combo,a,b,10,'test').measurement.score,0);
 a[(8*10+8)*4+3]=255;
 assert.equal(compositeCompatibility(combo,a,b,10,'test').measurement.score,100);
 assert(compositeCompatibility(combo,new Uint8Array(400),b,10,'test').pending);
});
