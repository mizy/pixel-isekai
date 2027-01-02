import test from 'node:test';
import assert from 'node:assert/strict';
import {measureSpeechPlacement as measure,inverseFaceTransform as inverse} from './atom-portrait-placement.mjs';
const size=200,neutral=new Uint8ClampedArray(size*size*4).fill(255);
const contract={allowed:[60,140,140,170],targets:{left:[75,150,85,156],center:[95,150,105,156],right:[115,150,125,156]},protected:{eye:[65,100,135,125],beard:[80,170,120,190]}};
function read(box,regions=contract){const talk=neutral.slice();for(let y=box[1];y<box[3];y++)for(let x=box[0];x<box[2];x++)talk[(y*size+x)*4]=10;return measure({neutral,talk,width:size,height:size,toLocal:(x,y)=>[x,y],contract:regions});}
test('broad source-authored smile qualifies observation without formal promotion',()=>{const r=read([75,150,125,156]);assert.equal(r.status,'OBSERVED');assert.equal(r.changed,300);assert.equal(r.leakage,0)});
test('too narrow patch and off-center patch cannot pass solely by large pixel count',()=>{const narrow=read([95,150,105,156]),shifted=read([100,150,150,156]);assert.ok(narrow.changed>3);assert.equal(narrow.status,'REVIEW');assert.ok(narrow.review.includes('missing-mouth-coverage:left'));assert.ok(shifted.review.includes('speech-changes-outside-mouth'))});
test('protected beard region is independent of patch width',()=>{const r=read([75,150,125,180]);assert.ok(r.review.includes('protected-region-changed:beard'))});
test('an independent narrow goatee contract permits an intentionally small speech patch',()=>{const r=read([95,150,105,156],{allowed:[90,145,110,165],targets:{center:[96,150,104,156]},protected:{beard:[80,170,120,190]}});assert.equal(r.status,'OBSERVED')});
test('unannotated regions are not covered; empty speech is review',()=>{assert.equal(read([95,150,105,156],{}).status,'NOT_COVERED');assert.equal(read([0,0,0,0]).status,'REVIEW')});
test('native inverse mapping supports oriented nonuniform scale and local pivot',()=>{const p=inverse({cx:200,cy:270,rotation:Math.PI/2,sx:2,sy:3,pivotX:10,pivotY:20,partWidth:100,partHeight:200});const [x,y]=p(140,230);assert.ok(Math.abs(x+20)<1e-10);assert.ok(Math.abs(y-40)<1e-10)});
