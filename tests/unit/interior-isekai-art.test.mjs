import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
const root='art-source/interior-isekai-v1',dir=root+'/baked',m=JSON.parse(readFileSync(dir+'/interior-art.json','utf8'));
test('reusable Isekai interior assets have independent logical sizes and verified original sources',()=>{
 assert.equal(m.scope,'standalone-art-only');assert.equal(m.logicalTileSize,16);assert.equal(m.hdScale,3);
 assert.equal(m.assets.length,32);assert.equal(m.assets.filter(a=>a.kind==='architecture').length,14);assert.equal(m.assets.filter(a=>a.kind==='furniture').length,13);assert.equal(m.assets.filter(a=>a.kind==='floor-pattern').length,5);
 assert.equal(new Set(m.assets.map(a=>a.id)).size,32);assert.deepEqual(readdirSync(dir).sort(),['interior-art.json',...m.assets.map(a=>a.file)].sort());
 for(const s of m.sources)assert.equal(createHash('sha256').update(readFileSync(root+'/'+s.file)).digest('hex'),s.sha256);
 for(const a of m.assets){const b=readFileSync(dir+'/'+a.file);assert.deepEqual([b.readUInt32BE(16),b.readUInt32BE(20)],[a.logicalWidth*3,a.logicalHeight*3]);assert.equal(a.collision,'not-defined');assert.equal(a.hdScale,3);assert.ok(a.anchor.x>=0&&a.anchor.x<=a.logicalWidth&&a.anchor.y>=0&&a.anchor.y<=a.logicalHeight);if(a.kind==='floor-pattern'){assert.equal(a.repeat,true);assert.deepEqual([a.logicalWidth,a.logicalHeight],[48,32]);}else assert.deepEqual([a.logicalWidth-a.artWidth,a.logicalHeight-a.artHeight],[4,4]);}
});
test('sprite source rectangles are fully separated; floor pieces and stair art do not define gameplay state',()=>{
 for(const group of [0,1,3]){const items=m.assets.filter(a=>a.source===group);for(let i=0;i<items.length;i++){const [x,y,w,h]=items[i].sourceBBox;assert.ok(x>=0&&y>=0&&x+w<=1448&&y+h<=1086&&w>0&&h>0);for(const a of items.slice(i+1)){const [u,v,bw,bh]=a.sourceBBox;assert.ok(x+w<=u||u+bw<=x||y+h<=v||v+bh<=y);}}}
 for(const id of ['stair_up_north','stair_landing','wall_open_arch','rail_corner','high_arch_moon_deer'])assert.equal(m.assets.find(a=>a.id===id).kind,'architecture');
});

test('paired architectural stairs use the same 4x6 footprint but opposite floor mouths',()=>{const lo=m.assets.find(a=>a.id==='stair_link_lower'),hi=m.assets.find(a=>a.id==='stair_link_upper');assert.deepEqual([lo.artWidth,lo.artHeight],[64,96]);assert.deepEqual([lo.logicalWidth,lo.logicalHeight,lo.anchor],[hi.logicalWidth,hi.logicalHeight,hi.anchor]);assert.deepEqual(lo.profile.footprint,[4,6]);assert.deepEqual(hi.profile.footprint,[4,6]);assert.equal(lo.profile.entry,'south');assert.equal(hi.profile.entry,'north');assert.equal(lo.profile.pairedWith,hi.id);assert.equal(hi.profile.pairedWith,lo.id);assert.equal(hi.profile.guarded,'south')});
