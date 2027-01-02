import test from'node:test';import assert from'node:assert/strict';import{auditTabletopSupport,tabletopSupportStatus}from'./atom-scene-tabletop.mjs';
const im=(x,y,w,h)=>{const width=64,height=64,data=new Uint8ClampedArray(width*height*4);for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)data[(j*width+i)*4+3]=255;return{width,height,data};};
test('tabletop support rejects floating contact and a shadow over front edge with unchanged source structure',()=>{
 const b={id:'table-1',host:im(4,4,56,56),polygon:im(8,12,48,25),foot:im(25,27,10,4),cast:im(25,30,20,5),contact:im(23,28,15,5)};
 const r=auditTabletopSupport(b);assert.equal(r.status,'OBSERVED');assert.equal(auditTabletopSupport({...b,host:im(0,0,0,0)}).status,'FAIL');const n=auditTabletopSupport({...b,cast:im(25,36,20,5)});assert.equal(n.status,'FAIL');
 const hosts=['desk','sideboard'].map(name=>({name,...r,changed:123,opaqueObjects:130,changedOpaque:0,changedOutsideSurface:0,negative:n}));
 assert.equal(tabletopSupportStatus({status:'OBSERVED',hosts}),'OBSERVED');assert.equal(tabletopSupportStatus({status:'OBSERVED',hosts:[{...hosts[0],negative:r},hosts[1]]}),'PENDING');
});
