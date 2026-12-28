// Offline art-only asset preparation from original generated tavern plates.
// Does not register assets, colliders, rooms, input or runtime rendering.
import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright-core';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const origin='art-source/tavern-v2',dest='art-source/tavern-v2/baked';
const specs=[
 // Source crop ranges are intentionally nonuniform, verified against transparent gutters.
 ['service_bar',[0,0,550,443],132],
 ['bottle_cabinet',[550,0,900,443],52],
 ['dining_booth',[900,0,1320,443],77],
 ['round_table',[1320,0,1774,443],65],
 ['armchair',[0,443,405,887],30],
 ['cask_rack',[405,443,895,887],49],
 ['wood_rack',[895,443,1310,887],41],
 ['travel_pack',[1310,443,1774,887],46],
];
const encode=f=>'data:image/png;base64,'+fs.readFileSync(f).toString('base64');
function save(dir,name,data){fs.writeFileSync(path.join(dir,name+'.png'),Buffer.from(data.split(',')[1],'base64'));}
export async function bakeTavern(dir=dest,source=origin){
 fs.mkdirSync(dir,{recursive:true});
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 const p=await browser.newPage();
 const rows=await p.evaluate(async({a,b,c,specs})=>{
  async function load(src){const img=new Image();img.src=src;await img.decode();return img}
  const [atlas,shell,concept]=await Promise.all([load(a),load(b),load(c)]);
  const canvas=(w,h)=>{const cv=document.createElement('canvas');cv.width=w;cv.height=h;const cx=cv.getContext('2d',{willReadFrequently:true});return {cv,cx}};
  const aa=canvas(atlas.width,atlas.height);aa.cx.drawImage(atlas,0,0);const px=aa.cx.getImageData(0,0,atlas.width,atlas.height).data;
  const rows=[];
  for(const [id,region,targetW] of specs){
   const [l,t,r,b]=region;let x0=r,y0=b,x1=-1,y1=-1,edges=0,opaque=0;
   for(let y=t;y<b;y++)for(let x=l;x<r;x++){
    const alpha=px[(y*atlas.width+x)*4+3];
    if(alpha>=16){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);opaque++;
      if(x===l||y===t||x===r-1||y===b-1)edges++;
    }
   }
   if(edges||opaque<2000)throw Error('cut component or blank '+id+' '+edges+' '+opaque);
   const w=x1-x0+1,h=y1-y0+1;const logicalH=Math.round(targetW*h/w);
   const out=canvas((targetW+2)*3,(logicalH+2)*3);
   out.cx.imageSmoothingEnabled=true;out.cx.imageSmoothingQuality='high';
   out.cx.drawImage(atlas,x0,y0,w,h,3,3,targetW*3,logicalH*3);
   rows.push({id,logicalWidth:targetW+2,logicalHeight:logicalH+2,sourceBBox:[x0,y0,w,h],data:out.cv.toDataURL()});
  }
  const plate=canvas(1440,810);plate.cx.imageSmoothingEnabled=true;plate.cx.imageSmoothingQuality='high';plate.cx.drawImage(shell,0,0,1440,810);
  rows.push({id:'room_shell',logicalWidth:480,logicalHeight:270,data:plate.cv.toDataURL()});
  // The art preview re-layers just the visible cutaway foreground frame. The
  // lower wall / threshold is opaque in the shell; a transparent copy of the
  // frame can occlude a mock character traversing the doorway.
  const f=canvas(1440,810);f.cx.scale(3,3);f.cx.beginPath();
  const polygon=(a)=>{f.cx.moveTo(...a[0]);for(const v of a.slice(1))f.cx.lineTo(...v);f.cx.closePath()};
  polygon([[24,198],[40,199],[39,223],[53,229],[53,243],[204,243],[204,251],[30,251],[24,245]]);
  polygon([[275,231],[426,231],[439,215],[440,198],[457,198],[457,250],[275,250]]);
  // Two doorjambs and the overhead arch, center of the passage remains transparent.
  polygon([[193,207],[206,207],[206,215],[213,215],[213,213],[248,213],[264,224],[264,253],[257,253],[257,227],[247,221],[215,221],[208,226],[208,253],[193,253]]);
  f.cx.clip();f.cx.drawImage(plate.cv,0,0,480,270);
  rows.push({id:'front_cutaway',logicalWidth:480,logicalHeight:270,data:f.cv.toDataURL()});
  // Original concept textile crop: inner pattern, border, independent alpha perimeter.
  const rug=canvas(42*3,116*3);rug.cx.imageSmoothingEnabled=true;rug.cx.imageSmoothingQuality='high';
  rug.cx.drawImage(concept,690,322,143,397,3,3,120,342);
  rows.push({id:'worn_runner',logicalWidth:42,logicalHeight:116,data:rug.cv.toDataURL()});
  return rows;
 },{a:encode(path.join(source,'tavern-props-atlas.png')),b:encode(path.join(source,'tavern-shell.png')),c:encode(path.join(source,'tavern-concept.png')),specs});
 const assets=rows.map(({id,logicalWidth,logicalHeight,sourceBBox,data})=>{
  save(dir,id,data);
  return {id,file:id+'.png',logicalWidth,logicalHeight,kind:id==='room_shell'?'architecture':id==='front_cutaway'?'foreground':id==='worn_runner'?'floor-decal':'prop',anchor:{x:Math.floor(logicalWidth/2),y:logicalHeight-1},ox:-Math.floor(logicalWidth/2),oy:1-logicalHeight,collision:'not-defined',...(sourceBBox?{sourceBBox}:{})};
 });
 fs.writeFileSync(path.join(dir,'tavern-art.json'),JSON.stringify({schema:'pixel-isekai.tavern-art-v2',scope:'standalone-art-only',logicalTileSize:16,hdScale:3,sources:['tavern-shell.png','tavern-props-atlas.png','tavern-concept.png'].map(file=>({path:'art-source/tavern-v2/'+file,sha256:createHash('sha256').update(fs.readFileSync(path.join(source,file))).digest('hex')})),assets},null,2)+'\n');
 return assets;
 }finally{await browser.close()}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log('Baked', (await bakeTavern(process.argv[2],process.argv[3])).length, 'independent assets');
