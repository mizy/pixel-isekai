// Offline reusable interior art library; no runtime registration or floor mechanics.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
const root='art-source/interior-isekai-v1';
// Widths are logical pixels (16px / tile); keep the sprite aspect ratio.
const arch=[['wall_plain',64],['wall_window',64],['wall_open_arch',64],['column',18],['rail',64],['rail_corner',56],['stair_up_north',64],['stair_landing',64],['high_arch_moon_deer',72],['wood_door',32],['crystal_pendant',19],['wall_lantern',18]];
const furniture=[['round_table',40],['chair_front',22],['bench',48],['double_bed',55],['bookcase',47],['potion_cabinet',47],['bar_counter',96],['chest_drawer',40],['hearth',52],['chest_small',20],['chest_large',34],['flower_planter',23],['writing_desk',64]];
const sources=['architecture-atlas.png','furniture-atlas.png','style-reference.png','stair-link-atlas.png'];
const encode=f=>'data:image/png;base64,'+fs.readFileSync(f).toString('base64');
const sha=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex');
export async function bakeInterior(out=path.join(root,'baked'),source=root){
 fs.mkdirSync(out,{recursive:true});const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 const page=await browser.newPage();const rows=await page.evaluate(async({urls,arch,furniture})=>{
  const canvas=(w,h)=>{const cv=document.createElement('canvas');cv.width=w;cv.height=h;return {cv,cx:cv.getContext('2d',{willReadFrequently:true})}};
  async function load(src){const im=new Image();im.src=src;await im.decode();return im;}
  const a=await Promise.all(urls.map(load)),rows=[];
  const plans=[arch.map(([id,w],i)=>({id,w,box:[i%4*362,Math.floor(i/4)*362,(i%4+1)*362,(Math.floor(i/4)+1)*362],kind:'architecture'})),
    furniture.map(([id,w],i)=>{const row=i<4?0:i<8?1:2,k=i<4?i:i<8?i-4:i-8,sp=row===2?[0,355,505,718,1040,1448]:[0,359,718,1090,1448],z=[0,380,741,1086];return{id,w,box:[sp[k],z[row],sp[k+1],z[row+1]],kind:'furniture'}})];
  for(let n=0;n<2;n++){
   const im=a[n];if(im.width!==1448||im.height!==1086)throw Error('atlas changed');
   const src=canvas(im.width,im.height);src.cx.drawImage(im,0,0);const px=src.cx.getImageData(0,0,im.width,im.height);
   // Remove negligible alpha speckle in transparent gutters, not solid pixels.
   for(let i=3;i<px.data.length;i+=4)if(px.data[i]<16)px.data[i]=0;
   src.cx.putImageData(px,0,0);
   for(const {id,w,box:[l,t,r,b],kind} of plans[n]){
    let x0=r,y0=b,x1=-1,y1=-1,edge=0,opaque=0;
    for(let y=t;y<b;y++)for(let x=l;x<r;x++)if(px.data[(y*im.width+x)*4+3]>=16){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);opaque++;if(x===l||y===t||x===r-1||y===b-1)edge++;}
    if(edge||opaque<1000)throw Error(`cut/blank ${id}: ${edge}, ${opaque}`);
    const bw=x1-x0+1,bh=y1-y0+1,h=Math.round(w*bh/bw),pad=2;
    const out=canvas((w+2*pad)*3,(h+2*pad)*3);out.cx.imageSmoothingEnabled=true;out.cx.imageSmoothingQuality='high';out.cx.drawImage(src.cv,x0,y0,bw,bh,pad*3,pad*3,w*3,h*3);
    rows.push({id,kind,source:n,sourceBBox:[x0,y0,bw,bh],logicalWidth:w+4,logicalHeight:h+4,pad,anchor:{x:Math.floor(w/2)+pad,y:h+pad},artWidth:w,artHeight:h,data:out.cv.toDataURL()});
   }
  }
  // Flat reusable repeatable materials, no baked furniture, shadows or lighting.
  // Periodic 48x32 motifs: staggered seams are continuous across pattern edges.
  const mods=[['floor_honey_wood',['#c99061','#c18a5c','#c79364','#c69262'],'wood'],['floor_pale_wood',['#dbbb92','#d7b58a','#ddbf97','#d6b58e'],'wood'],['floor_gray_stone',['#a9a9ab','#9d9da6','#b4b1b2','#a3a5af'],'stone'],['floor_cream_tile',['#e4d4b7','#d7c3a3','#ded0b4','#e9d9be'],'stone'],['floor_teal_tile',['#659a99','#5d888b','#7aa5a1','#729e9b'],'stone']];
  for(const [id,colors,kind] of mods){
   const w=48,h=32,out=canvas(w*3,h*3);out.cx.scale(3,3);
   const B=(co,x,y,ww,hh)=>{out.cx.fillStyle=co;out.cx.fillRect(x,y,ww,hh)};
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    let row=Math.floor(y/(kind==='wood'?8:16)),shift=kind==='wood'?(row*19)%48:row%2*8,gx=(x+shift)%w,len=kind==='wood'?48:16,col=Math.floor(gx/len),localY=y%(kind==='wood'?8:16),localX=gx%len;
    let color=colors[(row+col)%colors.length];
    if(localX===0||localY===0)color=kind==='wood'?(id==='floor_honey_wood'?'#b27c56':'#c2a37e'):'#847e79';
    else if(localY===1)color=kind==='wood'?(id==='floor_honey_wood'?'#d49d6b':'#e4c59d'):'#ede0c8';
    else if(kind==='wood'&&localY===5&&localX>=9&&localX<21&&row%3===1)color=colors[(row+1)%colors.length];
    B(color,x,y,1,1);
   }
   rows.push({id,kind:'floor-pattern',source:null,logicalWidth:w,logicalHeight:h,pad:0,anchor:{x:0,y:0},artWidth:w,artHeight:h,data:out.cv.toDataURL()});
  }
  // A stair is a fixed architectural floor cutaway. The paired source was
  // generated together so silhouette, style and ascent/descent agree. Both
  // states preserve aspect ratio inside the same 4×6 tile art rectangle.
  const stair=a[2],sc=canvas(stair.width,stair.height);sc.cx.drawImage(stair,0,0);const p=sc.cx.getImageData(0,0,stair.width,stair.height);
  for(let i=3;i<p.data.length;i+=4)if(p.data[i]<16)p.data[i]=0;sc.cx.putImageData(p,0,0);
  for(let n=0;n<2;n++){
   const id=n?'stair_link_upper':'stair_link_lower',l=Math.floor(n*stair.width/2),r=Math.floor((n+1)*stair.width/2),w=64,h=96,pad=2;
   let x0=r,y0=stair.height,x1=-1,y1=-1,edge=0;
   for(let y=0;y<stair.height;y++)for(let x=l;x<r;x++)if(p.data[(y*stair.width+x)*4+3]>=16){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);if(x===l||x===r-1||y===0||y===stair.height-1)edge++;}
   if(edge||x1<=x0||y1<=y0)throw Error('cut stair module '+id);
   const bw=x1-x0+1,bh=y1-y0+1,fit=Math.min(w/bw,h/bh),dw=Math.round(bw*fit),dh=Math.round(bh*fit),dx=Math.floor((w-dw)/2),dy=h-dh;
   if(dh>h||dw>w)throw Error('stair aspect');
   const out=canvas((w+4)*3,(h+4)*3);out.cx.imageSmoothingEnabled=true;out.cx.imageSmoothingQuality='high';out.cx.drawImage(sc.cv,x0,y0,bw,bh,(pad+dx)*3,(pad+dy)*3,dw*3,dh*3);
   rows.push({id,kind:'architecture',source:3,sourceBBox:[x0,y0,bw,bh],logicalWidth:w+4,logicalHeight:h+4,pad,anchor:{x:w/2+pad,y:h+pad},artWidth:w,artHeight:h,profile:{footprint:[4,6],entry:n?'north':'south',guarded:n?'south':'sides',pairedWith:n?'stair_link_lower':'stair_link_upper',content:[dx,dy,dw,dh]},data:out.cv.toDataURL()});
  }
  return rows;
 },{urls:[sources[0],sources[1],sources[3]].map(f=>encode(path.join(source,f))),arch,furniture});
 const assets=rows.map(({data,...a})=>{const file=a.id+'.png';fs.writeFileSync(path.join(out,file),Buffer.from(data.split(',')[1],'base64'));return {...a,file,hdScale:3,collision:'not-defined',...(a.kind==='floor-pattern'?{repeat:true}:{})}});
 fs.writeFileSync(path.join(out,'interior-art.json'),JSON.stringify({schema:'pixel-isekai.interior-isekai-art-v1',scope:'standalone-art-only',logicalTileSize:16,hdScale:3,sources:sources.map(file=>({file,sha256:sha(path.join(source,file))})),assets},null,2)+'\n');
 return assets;
 }finally{await browser.close()}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log('Baked', (await bakeInterior(process.argv[2],process.argv[3])).length,'reusable assets');
