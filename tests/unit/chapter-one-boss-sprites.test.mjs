import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { chapterOneBossFrame, chapterOneBossSheet, BOSS_ATLAS, CHAPTER_ONE_BOSSES } from '../../scripts/chapter-one-boss-sprites.mjs';
import { writePng } from '../../scripts/pixel-buffer.mjs';
const alpha=(f,x,y)=>f.data[(y*f.w+x)*4+3]!==0;
const sha=f=>createHash('sha256').update(f.data).digest('hex');
function geometry(f){
  let left=f.w,right=-1,top=f.h,bottom=-1,count=0,start;
  for(let y=0;y<f.h;y++)for(let x=0;x<f.w;x++)if(alpha(f,x,y)){
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);count++;start??=[x,y];
  }
  const seen=new Set(),q=start?[start]:[];
  for(let i=0;i<q.length;i++){const [x,y]=q[i],id=y*f.w+x;if(seen.has(id))continue;seen.add(id);
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      const a=x+dx,b=y+dy;if(a>=0&&a<f.w&&b>=0&&b<f.h&&alpha(f,a,b)&&!seen.has(b*f.w+a))q.push([a,b]);
    }}
  return {left,right,top,bottom,count,connected:seen.size};
}
for(const kind of CHAPTER_ONE_BOSSES){
  test(`${kind}: deterministic 1152×384 transparent atlas`,()=>{
    assert.deepEqual(BOSS_ATLAS,{width:72,height:96,columns:16,rows:4,footY:84});
    const f=chapterOneBossSheet(kind),dir=mkdtempSync(join(tmpdir(),kind));
    try{assert.equal(f.w,1152);assert.equal(f.h,384);const file=join(dir,kind+'.png');writePng(file,f);assert.deepEqual(readFileSync(file),readFileSync('public/assets/monsters/'+kind+'.png'));}finally{rmSync(dir,{recursive:true,force:true});}
  });
  test(`${kind}: 64 connected cells, transparent gutter, ninth column contact at y84`,()=>{
    for(let row=0;row<4;row++)for(let col=0;col<16;col++){
      const f=chapterOneBossFrame(kind,row,col),m=geometry(f);
      assert.ok(m.count>1000,`${row}/${col}: empty silhouette`);
      assert.equal(m.connected,m.count,`${row}/${col}: disconnected pixels`);
      assert.ok(m.left>=2&&m.right<70&&m.top>=2&&m.bottom<94,`${row}/${col}: clipped`);
      assert.equal(m.bottom,kind==='slime_king'&&col===7?76:kind==='slime_king'&&col===8?74:84,`${row}/${col}: contact anchor`);
    }
  });
  test(`${kind}: four directions, all five motion phases distinct, mirrored sides`,()=>{
    for(let c=0;c<16;c++){
      const l=chapterOneBossFrame(kind,2,c),r=chapterOneBossFrame(kind,3,c);
      for(let y=0;y<96;y++)for(let x=0;x<72;x++)for(let channel=0;channel<4;channel++)assert.equal(l.data[(y*72+x)*4+channel],r.data[(y*72+71-x)*4+channel]);
      assert.notEqual(sha(chapterOneBossFrame(kind,0,c)),sha(chapterOneBossFrame(kind,1,c)));
    }
    for(let row=0;row<4;row++){
      const f=Array.from({length:16},(_,c)=>chapterOneBossFrame(kind,row,c));
      for(const [a,b] of [[0,4],[4,6],[6,10],[10,14],[14,16]])assert.equal(new Set(f.slice(a,b).map(sha)).size,b-a);
      assert.notEqual(sha(f[4]),sha(f[12]));assert.notEqual(sha(f[7]),sha(f[9]));
    }
  });
  test(`${kind}: front/side eye illumination persists in actual 24×32 logical sampling, back has no face`,()=>{
    const rgb=kind==='slime_king'?[255,243,186]:[255,240,177];
    for(let row=0;row<4;row++)for(let c=0;c<16;c++){
      const f=chapterOneBossFrame(kind,row,c);let n=0;
      for(let y=0;y<32;y++)for(let x=0;x<24;x++){
        const i=((y*3+1)*72+x*3+1)*4;
        if(f.data[i+3]&&rgb.every((v,j)=>f.data[i+j]===v))n++;
      }
      if(row===1)assert.equal(n,0,`rear eye ${c}`);else assert.ok(n>0,`eye lost ${row}/${c}`);
    }
  });
}
test('the bosses have different silhouette and motion signatures, not one texture recolored',()=>{
  for(let r=0;r<4;r++){
    const slime=chapterOneBossFrame('slime_king',r,4),stone=chapterOneBossFrame('stone_guardian',r,4);
    let diff=0;for(let y=0;y<96;y++)for(let x=0;x<72;x++)if(alpha(slime,x,y)!==alpha(stone,x,y))diff++;
    assert.ok(diff>500,'boss silhouette similarity');
    assert.ok(geometry(chapterOneBossFrame('slime_king',r,12)).top-geometry(slime).top>6,'jelly visibly squashes during windup');
    assert.ok(geometry(stone).top<=15,'golem is towering');
    assert.ok(geometry(chapterOneBossFrame('slime_king',r,8)).bottom<84,'slime airborne');
    assert.equal(geometry(chapterOneBossFrame('stone_guardian',r,8)).bottom,84,'stone stays grounded');
  }
  for(const [k,r,c] of [['invalid',0,0],['slime_king',-1,0],['stone_guardian',4,0],['slime_king',0,16]])assert.throws(()=>chapterOneBossFrame(k,r,c),RangeError);
});
