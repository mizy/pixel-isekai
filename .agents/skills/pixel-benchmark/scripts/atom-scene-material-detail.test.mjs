import test from'node:test';import assert from'node:assert/strict';import{auditMaterialDetail,perturbMaterialDetail,auditDetailSet,materialDetailStatus,dungeonMaterialDetails}from'./atom-scene-material-detail.mjs';
const c=dungeonMaterialDetails['dot-df-jade-chest'];
function fixture(d){const width=64*d,height=64*d,data=new Uint8ClampedArray(width*height*4);for(let y=0;y<height;y++)for(let x=0;x<width;x++){let col=[120,90,60,255];if(x>=22*d&&x<26*d&&y>=36*d&&y<45*d)col=[50,110,90,255];data.set(col,(y*width+x)*4);}return{width,height,data};}
test('spatial and luma gate rejects preserved teal counts and alpha while allowing valid lights',()=>{
 const l=fixture(1),h=fixture(4),r=auditDetailSet('dot-df-jade-chest',l,h);assert.equal(materialDetailStatus(r),'OBSERVED');
 for(const [mode,field]of [['stripe','verticalSpan'],['near-black','brightness']]){
  const z=perturbMaterialDetail(h,4,c,mode),old=auditMaterialDetail(h,4,c),a=auditMaterialDetail(z,4,c);assert.equal(a.presence.status,'OBSERVED');assert.equal(a.matched,old.matched);assert.equal(a.fields[field],false);assert(h.data.every((v,i)=>i%4!==3||v===z.data[i]));}
 const bad=structuredClone(r);bad.samples[0].displayLuma.q25=0;assert.equal(materialDetailStatus(bad),'PENDING');const wrong=structuredClone(r);wrong.contract.detail.minLumaQ25=0;assert.equal(materialDetailStatus(wrong),'PENDING');
});
