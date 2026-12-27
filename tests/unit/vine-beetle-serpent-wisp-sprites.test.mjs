import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { secondWildFrame, secondWildSheet, WILD_ATLAS, WILD_TYPES, WILD_EYES, WILD_CHARGE } from '../../scripts/vine-beetle-serpent-wisp-sprites.mjs';
import { writePng } from '../../scripts/pixel-buffer.mjs';
const alpha=(f,x,y)=>f.data[(y*f.w+x)*4+3]!==0;
const sha=f=>createHash('sha256').update(f.data).digest('hex');
const eyeColors=WILD_EYES;
function geom(f){let left=f.w,right=-1,top=f.h,bottom=-1,count=0,start;for(let y=0;y<f.h;y++)for(let x=0;x<f.w;x++)if(alpha(f,x,y)){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);count++;start??=[x,y];}const seen=new Set(),q=start?[start]:[];for(let j=0;j<q.length;j++){const [x,y]=q[j],key=y*f.w+x;if(seen.has(key))continue;seen.add(key);for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const a=x+dx,b=y+dy;if(a>=0&&a<f.w&&b>=0&&b<f.h&&alpha(f,a,b)&&!seen.has(b*f.w+a))q.push([a,b]);}}return {left,right,top,bottom,count,connected:seen.size}}
for(const kind of WILD_TYPES){
 test(`${kind}: 64 deterministic native atlas cells`,()=>{assert.deepEqual(WILD_ATLAS,{width:72,height:96,columns:16,rows:4,footY:84});const f=secondWildSheet(kind),dir=mkdtempSync(join(tmpdir(),kind));try{assert.equal(f.w,1152);assert.equal(f.h,384);const file=join(dir,kind+'.png');writePng(file,f);assert.deepEqual(readFileSync(file),readFileSync('public/assets/monsters/'+kind+'.png'));}finally{rmSync(dir,{recursive:true,force:true});}});
 test(`${kind}: all frames have intact silhouette and safe gutter; grounded or explicitly hovering`,()=>{for(let row=0;row<4;row++)for(let c=0;c<16;c++){const f=secondWildFrame(kind,row,c),m=geom(f);assert.ok(m.count>450,`${row}/${c}`);assert.equal(m.connected,m.count);assert.ok(m.left>=2&&m.right<70&&m.top>=2&&m.bottom<94,JSON.stringify({kind,row,c,m}));if(kind==='lantern_wisp')assert.ok(m.bottom>=61&&m.bottom<84,'deliberate hovering above ground projection');else assert.equal(m.bottom,84,'anchored ground contact');}});
 test(`${kind}: distinct frames for five motion phases and direction; mirrored sides`,()=>{for(let c=0;c<16;c++){const l=secondWildFrame(kind,2,c),r=secondWildFrame(kind,3,c);for(let y=0;y<96;y++)for(let x=0;x<72;x++)for(let k=0;k<4;k++)assert.equal(l.data[(y*72+x)*4+k],r.data[(y*72+71-x)*4+k]);assert.notEqual(sha(secondWildFrame(kind,0,c)),sha(secondWildFrame(kind,1,c)));}for(let row=0;row<4;row++){const frames=Array.from({length:16},(_,c)=>secondWildFrame(kind,row,c));for(const[a,b]of [[0,4],[4,6],[6,10],[10,14],[14,16]])assert.equal(new Set(frames.slice(a,b).map(sha)).size,b-a);assert.notEqual(sha(frames[4]),sha(frames[12]));}});
 test(`${kind}: face remains recognizable at native 24×32, rear has no face eyes`,()=>{for(let row=0;row<4;row++)for(let c=0;c<16;c++){const f=secondWildFrame(kind,row,c);let n=0;for(let y=0;y<32;y++)for(let x=0;x<24;x++){const i=((y*3+1)*72+x*3+1)*4;if(f.data[i+3]&&eyeColors[kind].every((v,k)=>f.data[i+k]===v))n++;}if(row===1)assert.equal(n,0);else assert.ok(n>=1,`${kind}/${row}/${c}`);}});
}
test('four different silhouettes and action vocabularies, not skin swaps',()=>{for(let row=0;row<4;row++)for(let a=0;a<4;a++)for(let b=a+1;b<4;b++){const f=secondWildFrame(WILD_TYPES[a],row,4),g=secondWildFrame(WILD_TYPES[b],row,4);let n=0;for(let y=0;y<96;y++)for(let x=0;x<72;x++)if(alpha(f,x,y)!==alpha(g,x,y))n++;assert.ok(n>350,`${a}/${b}/${row} ${n}`);}assert.throws(()=>secondWildFrame('invalid',0,0),RangeError);});

test('animation owner-confirmed 10–13 charge time and attack end are metadata only',()=>assert.deepEqual(WILD_CHARGE,{thorn_vine:.7,shell_beetle:.6,reed_serpent:.5,lantern_wisp:.85}));

const pigment=(f,rgb)=>{let n=0;for(let k=0;k<f.data.length;k+=4)if(f.data[k+3]&&rgb.every((value,j)=>value===f.data[k+j]))n++;return n;};
test('shell exposes underside only on final slam frame; wisp retains light until release',()=>{
  for(let r=0;r<4;r++) {
    for(const c of [4,6,7,8,10,11,12,13])assert.equal(pigment(secondWildFrame('shell_beetle',r,c),[216,155,107]),0);
    assert.ok(pigment(secondWildFrame('shell_beetle',r,9),[216,155,107])>200);
    for(const c of [10,11,12,13,6,7,8])assert.ok(pigment(secondWildFrame('lantern_wisp',r,c),[255,228,163])>=60);
    assert.equal(pigment(secondWildFrame('lantern_wisp',r,9),[255,228,163]),0);
  }
});
test('serpent tail does not move with head windup or strike',()=>{
 for(let r=0;r<4;r++)for(let c=0;c<16;c++)assert.ok(alpha(secondWildFrame('reed_serpent',r,c),r===2?57:14,84));
});
