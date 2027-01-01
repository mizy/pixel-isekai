import test from 'node:test';
import assert from 'node:assert/strict';
import {createCanvas} from '@napi-rs/canvas';
import {listAssets} from '../../art-source/weapons/swords/two-handed.mjs';
import {paintAngle} from '../../tools/workbench/live/two-handed/angles.mjs';

for(const asset of listAssets())test(asset.name+' eight rolls retain length and both grip contacts',()=>{
  const widths=[];
  for(let i=0;i<8;i++){
    const ctx=createCanvas(80,200).getContext('2d');
    const y=200*(1-asset.gripRatio);
    ctx.translate(40,y);
    ctx.scale(200/asset.totalLength,200/asset.totalLength);
    paintAngle(ctx,asset,i*Math.PI/4);
    const data=ctx.getImageData(0,0,80,200).data;
    const alpha=(x,row)=>data[(row*80+x)*4+3];
    const width=row=>Array.from({length:80},(_,x)=>alpha(x,row)).filter(Boolean).length;
    assert.ok(width(0)&&width(199));
    widths.push(width(95));
    for(const point of [asset.anchors.mainGrip,asset.anchors.offGrip]){
      assert.ok(alpha(40,Math.round(y+200*point.y/asset.totalLength)));
    }
  }
  assert.ok(widths[0]>widths[2]&&widths[4]>widths[6]);
});
