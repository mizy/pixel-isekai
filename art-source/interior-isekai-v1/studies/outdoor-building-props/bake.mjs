import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';
const dir=path.dirname(fileURLToPath(import.meta.url)),repo=process.env.PIXEL_REPO??path.resolve(dir,'../../../..');
const {chromium}=await import(path.join(repo,'node_modules/playwright-core/index.mjs'));
const source=fs.readFileSync(path.join(dir,'outdoor-atlas.png'));
const plans=[{id:'wayside_inn_blue',w:100,tile:[163,218,6,4]},{id:'wayside_freight_shed',w:84,tile:[171,218,5,4]},{id:'herb_drying_shed',w:68,tile:[151,196,4,3]}];
const browser=await chromium.launch({...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'}),headless:true});
try{
 const page=await browser.newPage();
 const rows=await page.evaluate(async({urls,plans})=>{
  const make=(w,h)=>{const cv=document.createElement('canvas');cv.width=w;cv.height=h;return {cv,cx:cv.getContext('2d',{willReadFrequently:true})}};
  const img=new Image();img.src=urls;await img.decode();
  const src=make(img.width,img.height);src.cx.drawImage(img,0,0);const px=src.cx.getImageData(0,0,img.width,img.height);
  for(let i=3;i<px.data.length;i+=4)if(px.data[i]<16)px.data[i]=0;
  src.cx.putImageData(px,0,0);
  const boundaries=[0,Math.round(img.width*.362),Math.round(img.width*.69),img.width];
  return plans.map((p,n)=>{
   const l=boundaries[n],r=boundaries[n+1];let x0=r,y0=img.height,x1=-1,y1=-1,edge=0,opaque=0;
   for(let y=0;y<img.height;y++)for(let x=l;x<r;x++)if(px.data[(y*img.width+x)*4+3]>=16){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);opaque++;if(x===l||x===r-1||y===0||y===img.height-1)edge++;}
   if(edge||opaque<5000)throw Error('atlas cut/blank '+p.id+' '+edge);
   const bw=x1-x0+1,bh=y1-y0+1,w=p.w,h=Math.round(w*bh/bw),pad=2;
   const out=make((w+4)*3,(h+4)*3);out.cx.imageSmoothingEnabled=true;out.cx.imageSmoothingQuality='high';
   out.cx.drawImage(src.cv,x0,y0,bw,bh,6,6,w*3,h*3);
   const result=out.cx.getImageData(0,0,out.cv.width,out.cv.height);
   let gutter=0;for(let y=0;y<out.cv.height;y++)for(let x=0;x<out.cv.width;x++)if((x<5||y<5||x>=out.cv.width-5||y>=out.cv.height-5)&&result.data[(y*out.cv.width+x)*4+3]>0)gutter++;
   if(gutter)throw Error('nontransparent gutter '+p.id);
   return {...p,artWidth:w,artHeight:h,logicalWidth:w+4,logicalHeight:h+4,anchor:{x:Math.floor(w/2)+pad,y:h+pad},pad,hdScale:3,sourceBBox:[x0,y0,bw,bh],sourceOpaque:opaque,edgePixels:edge,gutterPixels:gutter,data:out.cv.toDataURL()};
  });
 },{urls:'data:image/png;base64,'+source.toString('base64'),plans});
 const assets=rows.map(({data,...m})=>{const file=m.id+'.png';fs.writeFileSync(path.join(dir,'baked',file),Buffer.from(data.split(',')[1],'base64'));return {...m,file}});
 fs.writeFileSync(path.join(dir,'baked','art.json'),JSON.stringify({scope:'offline-building-art-candidate',logicalTileSize:16,hdScale:3,sourceSha256:createHash('sha256').update(source).digest('hex'),assets},null,2)+'\n');console.log(assets);
}finally{await browser.close()}
