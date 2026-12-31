import test from 'node:test';
import assert from 'node:assert/strict';
import {render,recipe,actions} from './model.mjs';
test('full eight-way iron sword sheet has room for blades and valid grips',()=>{
 for(const action of Object.keys(actions)) for(let d=0;d<8;d++) for(let i=0;i<12;i++){
 const {rgba,hand,tip}=render(recipe('主角'),action,i,d);
 assert.ok([...hand,...tip].every(x=>x>0&&x<192),[action,i,d,hand,tip].join());
 let n=0;
 for(let j=3;j<rgba.length;j+=4) if(rgba[j]){
 n++;const k=j>>2; assert.ok(k%192>0&&k%192<191&&k>=192&&k<191*192,[action,i,d].join())
 }
 assert.ok(n>900)
 }
});
test('unsupported names and missing actions fail explicitly',()=>{
 assert.throws(()=>recipe('飞龙'));assert.throws(()=>render(recipe('主角'),'unknown',0,0))
});
import {swatches} from './palette.mjs';
test('palette skips transparent and white backgrounds',()=>{
 assert.deepEqual(swatches(Uint8Array.from([255,255,255,255,18,20,250,255,12,12,12,0])),['#1214fa']);
});
test('hairstyle and style change independent renders',()=>{
 const draw=r=>render(r,'run',3,2).rgba;
 const plain=recipe('剑士');
 for(const variant of [{cut:'tail'},{style:'crisp'},{style:'soft'}])assert.notDeepEqual(draw(plain),draw({...plain,...variant}));
});
