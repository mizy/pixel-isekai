import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { finalWildFrame, finalWildSheet, FINAL_ATLAS, FINAL_TYPES, FINAL_EYES, FINAL_CHARGE } from '../../scripts/final-six-monster-sprites.mjs';
import { writePng } from '../../scripts/pixel-buffer.mjs';
const alpha=(f,x,y)=>f.data[(y*f.w+x)*4+3]!==0;
const sha=f=>createHash('sha256').update(f.data).digest('hex');
const eyeColors=FINAL_EYES;
function geom(f){let left=f.w,right=-1,top=f.h,bottom=-1,count=0,start;for(let y=0;y<f.h;y++)for(let x=0;x<f.w;x++)if(alpha(f,x,y)){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);count++;start??=[x,y];}const seen=new Set(),q=start?[start]:[];for(let j=0;j<q.length;j++){const [x,y]=q[j],key=y*f.w+x;if(seen.has(key))continue;seen.add(key);for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const a=x+dx,b=y+dy;if(a>=0&&a<f.w&&b>=0&&b<f.h&&alpha(f,a,b)&&!seen.has(b*f.w+a))q.push([a,b]);}}return {left,right,top,bottom,count,connected:seen.size}}
for(const kind of FINAL_TYPES){
 test(`${kind}: 64 deterministic native atlas cells`,()=>{assert.deepEqual(FINAL_ATLAS,{width:72,height:96,columns:16,rows:4,footY:84});const f=finalWildSheet(kind),dir=mkdtempSync(join(tmpdir(),kind));try{assert.equal(f.w,1152);assert.equal(f.h,384);const file=join(dir,kind+'.png');writePng(file,f);assert.deepEqual(readFileSync(file),readFileSync('public/assets/monsters/'+kind+'.png'));}finally{rmSync(dir,{recursive:true,force:true});}});
 test(`${kind}: all frames have intact silhouette and safe gutter; grounded or explicitly hovering`,()=>{for(let row=0;row<4;row++)for(let c=0;c<16;c++){const f=finalWildFrame(kind,row,c),m=geom(f);assert.ok(m.count>450,`${row}/${c}`);assert.equal(m.connected,m.count);assert.ok(m.left>=2&&m.right<70&&m.top>=2&&m.bottom<94,JSON.stringify({kind,row,c,m}));if(['ink_moth','broken_mask','hourglass'].includes(kind))assert.ok(m.bottom>=60&&m.bottom<84,'deliberate hovering above ground projection');else assert.equal(m.bottom,84,'anchored ground contact');}});
 test(`${kind}: distinct frames for five motion phases and direction; mirrored sides`,()=>{for(let c=0;c<16;c++){const l=finalWildFrame(kind,2,c),r=finalWildFrame(kind,3,c);for(let y=0;y<96;y++)for(let x=0;x<72;x++)for(let k=0;k<4;k++)assert.equal(l.data[(y*72+x)*4+k],r.data[(y*72+71-x)*4+k]);assert.notEqual(sha(finalWildFrame(kind,0,c)),sha(finalWildFrame(kind,1,c)));}for(let row=0;row<4;row++){const frames=Array.from({length:16},(_,c)=>finalWildFrame(kind,row,c));for(const[a,b]of [[0,4],[4,6],[6,10],[10,14],[14,16]])assert.equal(new Set(frames.slice(a,b).map(sha)).size,b-a);assert.notEqual(sha(frames[4]),sha(frames[12]));}});
 test(`${kind}: face remains recognizable at native 24×32, rear has no face eyes`,()=>{for(let row=0;row<4;row++)for(let c=0;c<16;c++){const f=finalWildFrame(kind,row,c);let n=0;for(let y=0;y<32;y++)for(let x=0;x<24;x++){const i=((y*3+1)*72+x*3+1)*4;if(f.data[i+3]&&eyeColors[kind].every((v,k)=>f.data[i+k]===v))n++;}if(row===1)assert.equal(n,0);else assert.ok(n>=1,`${kind}/${row}/${c}`);}});
}
test('six different silhouettes and action vocabularies, not skin swaps',()=>{for(let row=0;row<4;row++)for(let a=0;a<FINAL_TYPES.length;a++)for(let b=a+1;b<FINAL_TYPES.length;b++){const f=finalWildFrame(FINAL_TYPES[a],row,4),g=finalWildFrame(FINAL_TYPES[b],row,4);let n=0;for(let y=0;y<96;y++)for(let x=0;x<72;x++)if(alpha(f,x,y)!==alpha(g,x,y))n++;assert.ok(n>350,`${a}/${b}/${row} ${n}`);}assert.throws(()=>finalWildFrame('invalid',0,0),RangeError);});

test('animation owner-confirmed 10–13 charge time and attack end are metadata only',()=>assert.deepEqual(FINAL_CHARGE,{ink_moth:.6,brush_imp:.5,thread_soldier:.7,chroma_leech:.55,broken_mask:.75,hourglass:.9}));

function measure(f,want){let n=0,xsum=0,ysum=0;for(let y=0;y<f.h;y++)for(let x=0;x<f.w;x++){
 const i=(y*f.w+x)*4;if(f.data[i+3]&&want(x,y,[...f.data.slice(i,i+3)])){n++;xsum+=x;ysum+=y;}
 }return {n,x:xsum/n,y:ysum/n};}
const eq=(a,b)=>a.every((v,i)=>v===b[i]);
test('moth opens side wings and paint imp draws ink-loaded brush toward front only on final stroke',()=>{
 const wing=c=>measure(finalWildFrame('ink_moth',0,c),x=>x<16||x>=56).n;
 assert.equal(wing(13),0);assert.ok(wing(9)>wing(8)+400);
 const tip=c=>measure(finalWildFrame('brush_imp',3,c),(_x,_y,r)=>eq(r,[211,139,158]));
 assert.ok(tip(13).n>40&&tip(9).n>40&&tip(9).x>tip(13).x+30);
});
test('thread soldier pushes shield panels and leech extends sucker beyond windup; ground contact retained',()=>{
 const shield=c=>measure(finalWildFrame('thread_soldier',3,c),(x,_y,r)=>x>40&&eq(r,[174,184,173])).n;
 assert.ok(shield(9)>shield(13)+100);
 const sucker=c=>measure(finalWildFrame('chroma_leech',3,c),(_x,_y,r)=>eq(r,[116,90,117]));
 assert.ok(sucker(9).x>sucker(13).x+18);
 for(let c=0;c<16;c++)assert.ok(alpha(finalWildFrame('chroma_leech',3,c),14,84));
});
test('mask three pieces extend on release and hourglass visibly exchanges sand chambers',()=>{
 const edge=c=>measure(finalWildFrame('broken_mask',0,c),(x,_y,r)=>eq(r,[212,199,180])&&(x<21||x>=51)).n;
 assert.ok(edge(9)>edge(13)+50);
 const sand=c=>measure(finalWildFrame('hourglass',0,c),(_x,_y,r)=>eq(r,[223,181,120]));
 assert.ok(sand(4).y>sand(13).y+15&&sand(4).y>sand(9).y+15);
});
