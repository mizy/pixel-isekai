import assert from 'node:assert/strict';
import test from 'node:test';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
const {module:{regalia}}=await runnerImport(resolve('src/world/dungeons/regalia.ts'),{configFile:false});
function bake(){
 const a=new Uint8ClampedArray(512*320*3);
 const p=(x,y,w,h,color)=>{
  const [r,g,b,alpha=255]=color.slice(1).match(/../g).map(s=>parseInt(s,16));
  for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
   if(i<0||i>=512||j<0||j>=320)continue;const k=(j*512+i)*3;
   a[k]+=(r-a[k])*alpha/255;a[k+1]+=(g-a[k+1])*alpha/255;a[k+2]+=(b-a[k+2])*alpha/255;
  }
 };
 regalia(p,454,168);return a;
}
test('quiet native throttle retains visible purple art in original seal but markedly reduces bright static interference',()=>{
 const a=bake();let violet=0,centralBright=0,lum=0;
 for(let y=130;y<206;y++)for(let x=412;x<496;x++){
  const k=(y*512+x)*3,r=a[k],g=a[k+1],b=a[k+2];
  if(b>200&&b>g+40&&r>g)violet++;
  lum+=.2126*r+.7152*g+.0722*b;
  if(x>=442&&x<466&&y>=153&&y<183&&Math.max(r,g,b)>150)centralBright++;
 }
 // Previous source had 608 violet pixels, mean luminance 52.39 in this
 // deterministic native paint isolation. Keep the existing visible-art
 // floor 150, while requiring real reduction and unchanged clear center.
 assert.ok(violet>150&&violet<350, violet);
 assert.ok(lum/(84*76)<47,lum/(84*76));assert.equal(centralBright,0);
});
