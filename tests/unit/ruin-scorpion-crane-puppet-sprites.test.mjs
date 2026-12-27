import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { thirdWildFrame, thirdWildSheet, RUIN_ATLAS, RUIN_TYPES, RUIN_EYES, RUIN_CHARGE } from '../../scripts/ruin-scorpion-crane-puppet-sprites.mjs';
import { writePng } from '../../scripts/pixel-buffer.mjs';
const alpha=(f,x,y)=>f.data[(y*f.w+x)*4+3]!==0;
const sha=f=>createHash('sha256').update(f.data).digest('hex');
const eyeColors=RUIN_EYES;
function geom(f){let left=f.w,right=-1,top=f.h,bottom=-1,count=0,start;for(let y=0;y<f.h;y++)for(let x=0;x<f.w;x++)if(alpha(f,x,y)){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);count++;start??=[x,y];}const seen=new Set(),q=start?[start]:[];for(let j=0;j<q.length;j++){const [x,y]=q[j],key=y*f.w+x;if(seen.has(key))continue;seen.add(key);for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const a=x+dx,b=y+dy;if(a>=0&&a<f.w&&b>=0&&b<f.h&&alpha(f,a,b)&&!seen.has(b*f.w+a))q.push([a,b]);}}return {left,right,top,bottom,count,connected:seen.size}}
for(const kind of RUIN_TYPES){
 test(`${kind}: 64 deterministic native atlas cells`,()=>{assert.deepEqual(RUIN_ATLAS,{width:72,height:96,columns:16,rows:4,footY:84});const f=thirdWildSheet(kind),dir=mkdtempSync(join(tmpdir(),kind));try{assert.equal(f.w,1152);assert.equal(f.h,384);const file=join(dir,kind+'.png');writePng(file,f);assert.deepEqual(readFileSync(file),readFileSync('public/assets/monsters/'+kind+'.png'));}finally{rmSync(dir,{recursive:true,force:true});}});
 test(`${kind}: all frames have intact silhouette and safe gutter; grounded or explicitly hovering`,()=>{for(let row=0;row<4;row++)for(let c=0;c<16;c++){const f=thirdWildFrame(kind,row,c),m=geom(f);assert.ok(m.count>450,`${row}/${c}`);assert.equal(m.connected,m.count);assert.ok(m.left>=2&&m.right<70&&m.top>=2&&m.bottom<94,JSON.stringify({kind,row,c,m}));if(kind==='ruin_acolyte'||kind==='paper_crane')assert.ok(m.bottom>=60&&m.bottom<84,'deliberate hovering above ground projection');else assert.equal(m.bottom,84,'anchored ground contact');}});
 test(`${kind}: distinct frames for five motion phases and direction; mirrored sides`,()=>{for(let c=0;c<16;c++){const l=thirdWildFrame(kind,2,c),r=thirdWildFrame(kind,3,c);for(let y=0;y<96;y++)for(let x=0;x<72;x++)for(let k=0;k<4;k++)assert.equal(l.data[(y*72+x)*4+k],r.data[(y*72+71-x)*4+k]);assert.notEqual(sha(thirdWildFrame(kind,0,c)),sha(thirdWildFrame(kind,1,c)));}for(let row=0;row<4;row++){const frames=Array.from({length:16},(_,c)=>thirdWildFrame(kind,row,c));for(const[a,b]of [[0,4],[4,6],[6,10],[10,14],[14,16]])assert.equal(new Set(frames.slice(a,b).map(sha)).size,b-a);assert.notEqual(sha(frames[4]),sha(frames[12]));}});
 test(`${kind}: face remains recognizable at native 24×32, rear has no face eyes`,()=>{for(let row=0;row<4;row++)for(let c=0;c<16;c++){const f=thirdWildFrame(kind,row,c);let n=0;for(let y=0;y<32;y++)for(let x=0;x<24;x++){const i=((y*3+1)*72+x*3+1)*4;if(f.data[i+3]&&eyeColors[kind].every((v,k)=>f.data[i+k]===v))n++;}if(row===1)assert.equal(n,0);else assert.ok(n>=1,`${kind}/${row}/${c}`);}});
}
test('four different silhouettes and action vocabularies, not skin swaps',()=>{for(let row=0;row<4;row++)for(let a=0;a<4;a++)for(let b=a+1;b<4;b++){const f=thirdWildFrame(RUIN_TYPES[a],row,4),g=thirdWildFrame(RUIN_TYPES[b],row,4);let n=0;for(let y=0;y<96;y++)for(let x=0;x<72;x++)if(alpha(f,x,y)!==alpha(g,x,y))n++;assert.ok(n>350,`${a}/${b}/${row} ${n}`);}assert.throws(()=>thirdWildFrame('invalid',0,0),RangeError);});

test('animation owner-confirmed 10–13 charge time and attack end are metadata only',()=>assert.deepEqual(RUIN_CHARGE,{ruin_acolyte:.65,cave_scorpion:.55,paper_crane:.45,joint_puppet:.8}));

function measure(f,want){let n=0,xsum=0,ysum=0;for(let y=0;y<f.h;y++)for(let x=0;x<f.w;x++){
 const i=(y*f.w+x)*4;if(f.data[i+3]&&want(x,y,[...f.data.slice(i,i+3)])){n++;xsum+=x;ysum+=y;}
 }return {n,x:xsum/n,y:ysum/n};}
test('acolyte clusters spread away from the core as separate retained visual shapes',()=>{
 const wide=(c)=>measure(thirdWildFrame('ruin_acolyte',0,c),(x)=>x<17||x>54).n;
 assert.ok(wide(13)>wide(4)+150);assert.ok(wide(9)>wide(4)+150);
});
test('scorpion terminal stinger drops on strike resolution, not during charge',()=>{
 const tip=c=>measure(thirdWildFrame('cave_scorpion',3,c),(_x,_y,rgb)=>rgb[0]===221&&rgb[1]===203&&rgb[2]===163);
 assert.ok(tip(13).n>20&&tip(9).n>20);assert.ok(tip(9).y>tip(8).y+20&&tip(9).y>tip(13).y+30);
});
test('crane reveals one long wing and puppet extends its hand into rear side only on final frame',()=>{
 const wing=c=>measure(thirdWildFrame('paper_crane',3,c),(x,y)=>x>=58&&y>=34).n;
 assert.ok(wing(9)>wing(13)+50&&wing(9)>wing(8)+50);
 const reverse=c=>measure(thirdWildFrame('joint_puppet',3,c),(x,y)=>x<15&&y<65).n;
 assert.equal(reverse(13),0);assert.ok(reverse(9)>reverse(8)+80);
});
