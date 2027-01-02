// Read the actual output of the existing scene factory, not a duplicate renderer.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,copyFileSync} from 'node:fs';
import {createCanvas,loadImage} from '@napi-rs/canvas';
const dir=new URL('./',import.meta.url),receipt=JSON.parse(readFileSync(new URL('build-receipt.json',dir))),batch=new URL('../../../.verify/scene-v2/assets/'+receipt.batch+'/',dir);
const index=JSON.parse(readFileSync(new URL('index.json',batch))),manifest=JSON.parse(readFileSync(new URL('asset-manifest.json',dir)));
assert.equal(index.id,receipt.batch);
const piece=key=>{const p=index.pieces.find(x=>x.key===key);assert(p,'missing '+key);return p;};
async function decode(base,f){const i=await loadImage(readFileSync(new URL(f,base))),c=createCanvas(i.width,i.height),g=c.getContext('2d');g.drawImage(i,0,0);return {c,g,pixels:g.getImageData(0,0,i.width,i.height).data};}
function exact(a,b){return a.length===b.length&&a.every((v,i)=>v===b[i]);}
const atoms=[];
for(const a of manifest.items){
 const p=piece(a.id),native=await decode(batch,p.id+'.png'),original=await decode(dir,a.art4x);
 assert(exact(native.pixels,original.pixels),'native atom differs '+a.id);
 atoms.push({id:a.id,pixels:p.pixels,nativeCoverage:p.coverage,nativePixelsExact:true,factoryCanvasAnchor:p.anchor,authoredSupportAnchor:a.anchor.map(n=>4*n)});
}
const layouts=[];
for(const name of ['grove','trail']){
 const off=piece('dot-mw-'+name+'-off'),on=piece('dot-mw-'+name+'-on'),filter=l=>l.ref.startsWith('dot-mw-');
 assert.deepEqual(off.layers.filter(filter).map(l=>[l.ref,l.box]),on.layers.filter(filter).map(l=>[l.ref,l.box]));
 assert.equal(on.layers.filter(l=>l.ref.startsWith('mw-sh-')).length,8);
 const a=await decode(batch,off.id+'.png'),b=await decode(batch,on.id+'.png'),mask=createCanvas(...off.pixels),g=mask.getContext('2d');
 for(const l of off.layers.filter(filter)){
  const p=piece(l.ref),im=await loadImage(readFileSync(new URL(p.id+'.png',batch)));g.drawImage(im,...l.box);
 }
 const m=g.getImageData(0,0,...off.pixels).data;let changed=0,darkened=0,opaqueObject=0,changedOpaqueObject=0;
 for(let i=0;i<m.length;i+=4){
  const d=a.pixels.slice(i,i+4),e=b.pixels.slice(i,i+4),same=exact(d,e);
  if(m[i+3]===255){opaqueObject++;if(!same)changedOpaqueObject++;}
  if(!same){changed++;if(e[0]+e[1]+e[2]<d[0]+d[1]+d[2])darkened++;}
 }
 assert(changed>1000&&darkened/changed>.99&&opaqueObject>300&&changedOpaqueObject===0,'unexpected shadow alteration '+name);
 for(const p of [off,on])copyFileSync(new URL(p.id+'.png',batch),new URL('preview/'+name+'-'+(p===off?'off':'on')+'.png',dir));
 layouts.push({name,dimensions:off.pixels,unchangedOpaqueObjectPixels:opaqueObject,changedOpaqueObjectPixels:changedOpaqueObject,changed,darkened,allPlacementsIdentical:true,independentShadowLayers:8});
}
const out={scope:'Existing native Scene Kit produced actual atom/module images; canvas box anchor vs authored ground support remains explicit. Not runtime placement or collision.',batch:receipt.batch,atoms,layouts};
writeFileSync(new URL('preview/native-scene-review.json',dir),JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out,null,2));
