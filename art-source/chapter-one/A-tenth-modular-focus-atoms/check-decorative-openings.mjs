import assert from 'node:assert/strict';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync} from 'node:fs';
const here=new URL('./',import.meta.url),m=JSON.parse(readFileSync(new URL('asset-manifest.json',here))),item=m.items.find(a=>a.id==='emerald-astrolabe');
// Four independently visible one-logical-pixel decorative apertures sampled
// after inspecting the actual 16x source-derived texture. Not gameplay or a universal rule.
const rois=[[33,13,1,1],[30,14,1,1],[34,14,1,1],[29,17,1,1]];
const rows=[],sheet=createCanvas(560,320),g=sheet.getContext('2d');
for(const d of [1,4,8,16]){
 const image=await loadImage(readFileSync(new URL(item.art[String(d)],here))),c=createCanvas(image.width,image.height),ctx=c.getContext('2d');ctx.drawImage(image,0,0);
 const n=createCanvas(c.width,c.height),ng=n.getContext('2d');ng.drawImage(c,0,0);ng.fillStyle='#35353a';for(const roi of rois)ng.fillRect(...roi.map(v=>v*d));
 const facts=canvas=>{const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;return rois.map(([x,y,w,h])=>{let clear=0,total=0;for(let j=y*d;j<(y+h)*d;j++)for(let i=x*d;i<(x+w)*d;i++){total++;if(data[(j*canvas.width+i)*4+3]<8)clear++;}return {roi:[x,y,w,h],clear,total,coverage:clear/total};});};
 const real=facts(c),filled=facts(n),threshold=d===1?null:d===4?.85:.95,status=threshold===null?'LOW_DENSITY_DIAGNOSTIC':real.every(r=>r.coverage>=threshold)&&filled.every(r=>r.coverage===0)?'OBSERVED':'REVIEW';
 rows.push({density:d,threshold,status,real,filled});
 if(d===16){for(const [i,canvas] of [c,n].entries()){g.fillStyle='#526578';g.fillRect(i*280,0,280,280);g.drawImage(canvas,24*d,8*d,16*d,16*d,i*280+12,12,256,256);g.strokeStyle='#ffd18f';for(const [x,y,w,h] of rois)g.strokeRect(i*280+12+(x-24)*16,12+(y-8)*16,w*16,h*16);g.fillStyle='#263440';g.fillRect(i*280,280,280,40);g.fillStyle='white';g.font='14px sans-serif';g.fillText(i?'Opaque negative':'Actual high-density openings',i*280+8,303);}}
}
assert(rows.slice(1).every(x=>x.status==='OBSERVED'));
writeFileSync(new URL('preview/decorative-openings.json',here),JSON.stringify({scope:'independent high-density ornamental aperture visibility; 1x cannot always resolve this detail; no formal score or gameplay',rows},null,2)+'\n');writeFileSync(new URL('preview/decorative-openings.png',here),sheet.toBuffer('image/png'));
console.log(rows.map(x=>({d:x.density,status:x.status,min:Math.min(...x.real.map(r=>r.coverage)),filled:Math.max(...x.filled.map(r=>r.coverage))})));
