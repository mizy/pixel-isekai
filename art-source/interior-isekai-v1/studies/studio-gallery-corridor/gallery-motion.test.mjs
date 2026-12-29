import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';import {createHash} from 'node:crypto';
import {paintGallerySprite} from './gallery-motion.mjs';
const here=new URL('./',import.meta.url),manifest=JSON.parse(fs.readFileSync(new URL('baked/manifest.json',here),'utf8'));
const layout=JSON.parse(fs.readFileSync(new URL('layout.json',here),'utf8'));
const sha=b=>createHash('sha256').update(b).digest('hex');
const asset=id=>({...manifest.assets.find(m=>m.id===id),img:id});
function frame(id,t){
 const a=asset(id),draw=[],fills=[],c={save(){},restore(){},drawImage(...p){draw.push(p);},fillRect(...p){fills.push([this.fillStyle,...p]);}};
 paintGallerySprite(c,a,id,100,60,t);return {draw,fills};
}
test('six new alpha-gutter raster sources retain exact provenance and foot anchors; no runtime room',()=>{
 assert.equal(manifest.assets.length,6);assert.equal(layout.scope,'offline-art-study-only');
 assert.equal(sha(fs.readFileSync(new URL('original-atlas.png',here))),manifest.originalSha256);
 for(const a of manifest.assets){
  const b=fs.readFileSync(new URL('baked/'+a.file,here));assert.equal(sha(b),a.sourceSha256);
  assert.equal(b.readUInt32BE(16),a.logicalWidth*3);assert.equal(b.readUInt32BE(20),a.logicalHeight*3);
  assert.equal(a.anchor.y,a.artHeight+2);assert.equal(a.collision,'not-defined');
 }
 for(const [id,x,y] of layout.props){
  const a=asset(id),r={x:x-a.anchor.x,y:y-a.anchor.y,w:a.logicalWidth,h:a.logicalHeight};
  for(const [x,y,w,h] of layout.clearRouteRects)assert.ok(!(r.x<x+w&&r.x+r.w>x&&r.y<y+h&&r.y+r.h>y),id);
 }
});
test('only localized fabric/paper ends move, not source pins or furniture',()=>{
 for(const id of ['gallery_hook_strip','gallery_torn_sheet']){
  const a=frame(id,0),b=frame(id,1.3);assert.deepEqual(a.draw[0],b.draw[0]);assert.notDeepEqual(a.draw,b.draw);
  assert.equal(a.fills.length,0);assert.equal(b.fills.length,0);
 }
 const a=frame('gallery_velvet_stand',0),b=frame('gallery_velvet_stand',.7);
 assert.deepEqual(a.draw,b.draw);assert.notDeepEqual(a.fills,b.fills);
 for(const id of ['gallery_rail_end','gallery_puppet_plinth','gallery_sealed_basket'])assert.deepEqual(frame(id,0),frame(id,1.3));
});
