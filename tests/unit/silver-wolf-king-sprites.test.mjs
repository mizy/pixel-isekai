import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { silverWolfKingFrame, silverWolfKingSheet, KING_FRAME } from '../../scripts/silver-wolf-king-sprites.mjs';
import { forestWolfFrame } from '../../scripts/forest-wolf-sprites.mjs';
import { writePng } from '../../scripts/pixel-buffer.mjs';
const hash = f => createHash('sha256').update(f.data).digest('hex');
const solid = (f,x,y) => f.data[(y*f.w+x)*4+3] !== 0;
function geometry(f) {
  let left=f.w,right=-1,top=f.h,bottom=-1,count=0,start;
  for(let y=0;y<f.h;y++)for(let x=0;x<f.w;x++)if(solid(f,x,y)){
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);count++;start??=[x,y];
  }
  const seen=new Set(),queue=start?[start]:[];
  for(let i=0;i<queue.length;i++){
    const [x,y]=queue[i],key=y*f.w+x;if(seen.has(key))continue;seen.add(key);
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      const a=x+dx,b=y+dy;if(a>=0&&a<f.w&&b>=0&&b<f.h&&solid(f,a,b)&&!seen.has(b*f.w+a))queue.push([a,b]);
    }
  }
  return {left,right,top,bottom,count,connected:seen.size};
}

test('the agreed wolf_king.png atlas is deterministic, transparent 1152×384 RGBA with four rows and sixteen cells',()=>{
  assert.deepEqual(KING_FRAME,{width:72,height:96,columns:16,rows:4,footY:84});
  const f=silverWolfKingSheet(),dir=mkdtempSync(join(tmpdir(),'wolf-king-'));
  try {
    assert.equal(f.w,1152);assert.equal(f.h,384);
    const png=join(dir,'wolf_king.png');writePng(png,f);
    assert.deepEqual(readFileSync(png),readFileSync('public/assets/monsters/wolf_king.png'));
  }finally{rmSync(dir,{recursive:true,force:true});}
});
test('all cells have an uninterrupted animal silhouette and a two-pixel gutter; cell 9 lands on the fixed paw baseline',()=>{
  for(let row=0;row<4;row++)for(let c=0;c<16;c++){
    const m=geometry(silverWolfKingFrame(row,c));
    assert.ok(m.count>900,`empty flight or pose ${row}/${c}`);
    assert.ok(m.left>=2&&m.right<70&&m.top>=2&&m.bottom<94,`clipped ${row}/${c}`);
    assert.equal(m.connected,m.count,`detached pixels ${row}/${c}`);
    assert.equal(m.bottom,c===7?76:c===8?74:84,`paw anchor ${row}/${c}`);
  }
});
test('direction rows mirror exactly; walk, idle, attack, charge and hit all have their own poses',()=>{
  for(let c=0;c<16;c++) {
    const l=silverWolfKingFrame(2,c),r=silverWolfKingFrame(3,c);
    for(let y=0;y<96;y++)for(let x=0;x<72;x++)for(let k=0;k<4;k++)
      assert.equal(l.data[(y*72+x)*4+k],r.data[(y*72+71-x)*4+k]);
    assert.notEqual(hash(silverWolfKingFrame(0,c)),hash(silverWolfKingFrame(1,c)));
  }
  for(let row=0;row<4;row++){
    const frames=Array.from({length:16},(_,c)=>silverWolfKingFrame(row,c));
    for(const [a,b] of [[0,4],[4,6],[6,10],[10,14],[14,16]])assert.equal(new Set(frames.slice(a,b).map(hash)).size,b-a);
    assert.ok(geometry(frames[12]).top>=geometry(frames[4]).top+6,'windup must compress at least six pixels');
    assert.ok(geometry(frames[8]).bottom<geometry(frames[9]).bottom,'airborne before the final landing');
    assert.notEqual(hash(frames[9]),hash(frames[12]));
  }
});
test('king has distinctly broader/denser silhouette and bright mane, not merely a recolored ordinary wolf',()=>{
  for(let row=0;row<4;row++){
    const king=silverWolfKingFrame(row,4),wolf=forestWolfFrame(row,4);
    const a=geometry(king),b=geometry(wolf);
    assert.ok(a.count>=1.2*b.count,`king silhouette too similar ${row}`);
    assert.ok(a.top<=b.top-4,`head and ruff should rise above ordinary wolf ${row}`);
    let changed=0,silver=0;
    for(let y=0;y<96;y++)for(let x=0;x<72;x++){
      if(solid(king,x,y)!==solid(wolf,x,y))changed++;
      const i=(y*72+x)*4;if(king.data[i+3]&&king.data[i]>=180&&king.data[i+1]>=190&&king.data[i+2]>=195)silver++;
    }
    assert.ok(changed>b.count*.22,`silhouette not visibly distinct ${row}`);
    assert.ok(silver>150,`missing readable silver mane ${row}`);
  }
  for(const [row,c] of [[-1,0],[4,0],[0,-1],[0,16],[1.2,4]])assert.throws(()=>silverWolfKingFrame(row,c),RangeError);
});

test('cyan eyes and silver mane survive nearest logical 24×32 pixels in every frame; back stays faceless',()=>{
  for(let row=0;row<4;row++)for(let c=0;c<16;c++){
    const f=silverWolfKingFrame(row,c);let eye=0,silver=0;
    for(let y=0;y<32;y++)for(let x=0;x<24;x++){
      const i=((y*3+1)*72+x*3+1)*4;
      if(!f.data[i+3])continue;
      if(f.data[i]===133&&f.data[i+1]===232&&f.data[i+2]===237)eye++;
      if(f.data[i]>=180&&f.data[i+1]>=190&&f.data[i+2]>=195)silver++;
    }
    if(row===1)assert.equal(eye,0,`back carries visible eyes ${c}`);
    else assert.ok(eye>=1,`native pixel eye disappears ${row}/${c}`);
    assert.ok(silver>=25,`native pixel mane not readable ${row}/${c}`);
  }
});
