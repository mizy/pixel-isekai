import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { forestWolfFrame, forestWolfSheet, WOLF_FRAME } from '../../scripts/forest-wolf-sprites.mjs';
import { writePng } from '../../scripts/pixel-buffer.mjs';

const hashFrame=frame=>createHash('sha256').update(frame.data).digest('hex');
const alpha=(frame,x,y)=>frame.data[(y*frame.w+x)*4+3];
function measure(frame){
  let minX=frame.w,maxX=-1,minY=frame.h,maxY=-1,count=0;
  for(let y=0;y<frame.h;y++)for(let x=0;x<frame.w;x++) if(alpha(frame,x,y)){
    count++;minX=Math.min(minX,x);maxX=Math.max(maxX,x);
    minY=Math.min(minY,y);maxY=Math.max(maxY,y);
  }
  return { minX,maxX,minY,maxY,count };
}
function connectedPixels(frame) {
  const seen=new Set(), stack=[];
  for(let y=0;y<frame.h;y++)for(let x=0;x<frame.w;x++)
    if(!stack.length && alpha(frame,x,y)) stack.push([x,y]);
  while(stack.length){
    const [x,y]=stack.pop(),id=y*frame.w+x;
    if(seen.has(id))continue;seen.add(id);
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      const a=x+dx,b=y+dy,next=b*frame.w+a;
      if(a>=0&&a<frame.w&&b>=0&&b<frame.h&&!seen.has(next)&&alpha(frame,a,b))stack.push([a,b]);
    }
  }
  return seen.size;
}

test('forest wolf sheet matches the committed transparent 1152×384 PNG byte for byte',()=>{
  assert.deepEqual(WOLF_FRAME,{width:72,height:96,columns:16,rows:4,footY:84});
  const sheet=forestWolfSheet(), dir=mkdtempSync(join(tmpdir(),'forest-wolf-'));
  try{
    assert.equal(sheet.w,1152);assert.equal(sheet.h,384);
    const png=join(dir,'wolf.png');writePng(png,sheet);
    assert.deepEqual(readFileSync(png),readFileSync('public/assets/monsters/forest_wolf.png'));
  }finally{rmSync(dir,{recursive:true,force:true});}
});
test('all 64 wolf cells are connected opaque silhouettes with a two-pixel gutter and deliberate paw lift',()=>{
  for(let row=0;row<4;row++)for(let col=0;col<16;col++){
    const frame=forestWolfFrame(row,col), m=measure(frame);
    assert.ok(m.count>500,'empty or unexpectedly tiny frame');
    assert.ok(m.minX>=2&&m.maxX<70&&m.minY>=2&&m.maxY<94,`clipped row ${row} col ${col}`);
    assert.equal(connectedPixels(frame),m.count,`detached pixels row ${row} col ${col}`);
    assert.equal(m.maxY,col===7?76:col===8?74:84,`foot contact row ${row} col ${col}`);
  }
});
test('left and right rows are pixel-perfect mirrors; all motion phases have distinct frames',()=>{
  for(let col=0;col<16;col++){
    const left=forestWolfFrame(2,col),right=forestWolfFrame(3,col);
    for(let y=0;y<96;y++)for(let x=0;x<72;x++){
      const a=(y*72+x)*4,b=(y*72+71-x)*4;
      for(let k=0;k<4;k++)assert.equal(left.data[a+k],right.data[b+k]);
    }
  }
  for(let row=0;row<4;row++){
    const frames=Array.from({length:16},(_,col)=>forestWolfFrame(row,col));
    for(const [start,end] of [[0,4],[4,6],[6,10],[10,14],[14,16]])
      assert.equal(new Set(frames.slice(start,end).map(hashFrame)).size,end-start);
    assert.notEqual(hashFrame(frames[4]),hashFrame(frames[12]));
    assert.notEqual(hashFrame(frames[4]),hashFrame(frames[14]));
    assert.ok(measure(frames[12]).minY>measure(frames[4]).minY,'windup must visibly lower silhouette');
  }
});
test('invalid frame selection rejects instead of exposing another enemy or cell',()=>{
  for(const [r,c] of [[-1,0],[4,0],[0,16],[0,-1],[1.2,4]])
    assert.throws(()=>forestWolfFrame(r,c),RangeError);
});
