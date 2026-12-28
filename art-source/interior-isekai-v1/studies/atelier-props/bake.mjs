// Original atelier art extension, isolated from the 93-item runtime library.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright-core';
const dir=path.dirname(fileURLToPath(import.meta.url)),sheet=path.join(dir,'atelier-atlas.png');
const source=fs.readFileSync(sheet),out=path.join(dir,'baked');
const plans=[['atelier_easel_blank',44],['atelier_easel_landscape',46],['atelier_supply_chest',52],['atelier_canvas_stack',44],['atelier_drawing_mannequins',50],['atelier_pigment_rack',50]];
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'}),headless:true});
try {
 const page=await browser.newPage();
 const rows=await page.evaluate(async({data,plans})=>{
  const make=(w,h)=>{const cv=document.createElement('canvas');cv.width=w;cv.height=h;return {cv,cx:cv.getContext('2d',{willReadFrequently:true})}};
  const img=new Image();img.src=data;await img.decode();
  if(img.width!==1536||img.height!==1024)throw Error('unexpected atelier atlas dimensions');
  const src=make(img.width,img.height);src.cx.drawImage(img,0,0);
  const px=src.cx.getImageData(0,0,img.width,img.height);
  for(let i=3;i<px.data.length;i+=4)if(px.data[i]<16)px.data[i]=0;
  src.cx.putImageData(px,0,0);
  return plans.map(([id,w],n)=>{
   const l=(n%3)*512,t=Math.floor(n/3)*512,r=l+512,b=t+512;let x0=r,y0=b,x1=-1,y1=-1,edge=0,opaque=0;
   for(let y=t;y<b;y++)for(let x=l;x<r;x++)if(px.data[(y*img.width+x)*4+3]>=16){
    x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);opaque++;if(x===l||y===t||x===r-1||y===b-1)edge++;
   }
   if(edge||opaque<1000)throw Error('cut or blank '+id);
   const bw=x1-x0+1,bh=y1-y0+1,h=Math.round(w*bh/bw),pad=2,dst=make((w+4)*3,(h+4)*3);
   dst.cx.imageSmoothingEnabled=true;dst.cx.imageSmoothingQuality='high';dst.cx.drawImage(src.cv,x0,y0,bw,bh,pad*3,pad*3,w*3,h*3);
   return {id,kind:'furniture',family:'forgotten-atelier',sourceBBox:[x0,y0,bw,bh],sourceOpaque:opaque,edgePixels:edge,logicalWidth:w+4,logicalHeight:h+4,pad,anchor:{x:Math.floor(w/2)+pad,y:h+pad},artWidth:w,artHeight:h,hdScale:3,collision:'not-defined',data:dst.cv.toDataURL()};
  })
 },{data:'data:image/png;base64,'+source.toString('base64'),plans});
 const assets=rows.map(({data,...a})=>{const file=a.id+'.png';fs.writeFileSync(path.join(out,file),Buffer.from(data.split(',')[1],'base64'));return {...a,file}});
 fs.writeFileSync(path.join(out,'interior-art-extension.json'),JSON.stringify({schema:'pixel-isekai.atelier-study-assets.v1',scope:'standalone-art-only',logicalTileSize:16,hdScale:3,source:{file:'../atelier-atlas.png',sha256:createHash('sha256').update(source).digest('hex')},assets},null,2)+'\n');
 console.log(assets.map(a=>[a.id,a.artWidth,a.artHeight,a.sourceBBox,a.edgePixels]));
} finally { await browser.close(); }
