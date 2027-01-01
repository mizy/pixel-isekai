import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {openingContract,evaluateOpening,filledOpening,openingCoverage} from '../../../.agents/skills/pixel-benchmark/scripts/atom-scene-semantic.mjs';
const here=new URL('./',import.meta.url),m=JSON.parse(readFileSync(new URL('asset-manifest.json',here))),item=m.items.find(x=>x.id==='dot-fl-broken-arch');
// Authored after directly inspecting actual aligned art, independent of the bbox score.
// Central open visual path through the arch, not a collision/navigation contract.
const roi=openingContract.roi;
async function load(n){const im=await loadImage(readFileSync(new URL(n,here))),c=createCanvas(im.width,im.height);c.getContext('2d').drawImage(im,0,0);return c;}
const images=await Promise.all([1,4].map(d=>load(item['art'+d+'x'])));
const receipt=evaluateOpening(item,images);assert.equal(openingCoverage(receipt),'OBSERVED');
const sheet=createCanvas(520,300),g=sheet.getContext('2d');
for(const [i,p] of [images[1],filledOpening(images[1],4,roi)].entries()){
 g.fillStyle='#8aa17a';g.fillRect(i*260,0,260,260);g.drawImage(p,i*260,0);g.strokeStyle='#f6c973';g.strokeRect(i*260+roi[0]*4,roi[1]*4,roi[2]*4,roi[3]*4);g.fillStyle='#1a2738';g.fillRect(i*260,260,260,40);g.fillStyle='white';g.font='16px sans-serif';g.fillText(i?'Filled negative':'Actual transparent corridor',i*260+8,284);
}
writeFileSync(new URL('preview/arch-opening.json',here),JSON.stringify(receipt,null,2)+'\n');writeFileSync(new URL('preview/arch-opening.png',here),sheet.toBuffer('image/png'));console.log(receipt);
