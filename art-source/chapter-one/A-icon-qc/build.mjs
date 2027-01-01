import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {createCanvas,loadImage,GlobalFonts} from '@napi-rs/canvas';import {createHash} from 'node:crypto';import {runnerImport} from 'vite';import {fileURLToPath} from 'node:url';
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','Noto Sans SC');GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc','Noto Sans SC');
const here=path.dirname(fileURLToPath(import.meta.url)),chapter=path.dirname(here),root=path.resolve(chapter,'../..');
const m=async f=>(await runnerImport(path.join(root,f),{configFile:false})).module;
const {drawIcon}=await m('src/assets/loading/art.ts'),{painter}=await m('src/ui/inventory/paint.ts'),{journal}=await m('src/ui/inventory/journal.ts'),{WEAPONS}=await m('src/data/equipment/weapons.ts'),{garments}=await m('src/data/equipment/kit.ts');
const manifest=JSON.parse(fs.readFileSync(path.join(chapter,'P5/manifest.json'))),hash=b=>createHash('sha256').update(b).digest('hex');
const oldSheet=await loadImage(path.join(root,'public/assets/ui/icons.png'));
const officialWeapons=Object.fromEntries(WEAPONS.map(x=>[x.id,x]));
const actualGarments=Object.fromEntries(Object.values(garments).map(x=>[x.id,x]));
const familyBase={A1:'iron_sword',A2:'gale_dualblade',A3:'traveler_spear',A4:'oak_staff',A5:'boxing_gloves'};
const rows=manifest.rows.filter(x=>x.group==='装备'&&x.status!=='原有／复用'&&x.status!=='未交付 · 阻塞');assert.equal(rows.length,39);
const sources=[];
for(const row of rows){
 const clothes=row.no==='A7'||row.no==='A8';
 const f=clothes?path.join(chapter,row.images[0]):path.join(chapter,row.images[0].split('/')[0],row.id+'-icon.png');
 assert(fs.existsSync(f),f);const im=await loadImage(f);
 const name=row.name.replace(/（旧候选）/,'');
 const iconIndex=clothes?(row.no==='A7'?12:14):officialWeapons[familyBase[row.no]].icon;
 sources.push({id:row.id,name,task:row.no,asset:path.relative(root,f),sourceHash:hash(fs.readFileSync(f)),sourceSize:[im.width,im.height],im,iconIndex,registered:!!actualGarments[row.id],originalFallbackNote:clothes?'旧正式服装栏12/14示例':'借用同族原图标编号作为候选接入缺失反例'});
}
const originalCells=createCanvas(128,Math.ceil(sources.length/8)*16),cellCtx=originalCells.getContext('2d');
const dims=[16,22,30,32];const bg=['paper','selected'];
const originalNative=(name,idx,size,background='paper')=>{const c=createCanvas(size,size),ctx=c.getContext('2d');if(background){ctx.fillStyle=journal[background];ctx.fillRect(0,0,size,size);}const p=painter(ctx,{icons:oldSheet});p.icon(idx,0,0,size/16,name);return c;};
function nativeSlot(atlas,i,size,background='paper'){
 const c=createCanvas(size,size),ctx=c.getContext('2d');if(background){ctx.fillStyle=journal[background];ctx.fillRect(0,0,size,size);}drawIcon(ctx,atlas,i,0,0,size/16);return c;
}
function sourceSmall(im,size,background='paper'){
 const c=createCanvas(size,size),ctx=c.getContext('2d');
 if(background){ctx.fillStyle=journal[background];ctx.fillRect(0,0,size,size);}
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(im,0,0,size,size);return c;
}
function metrics(c){
 const w=c.width,h=c.height,d=c.getContext('2d').getImageData(0,0,w,h).data;
 let alpha=0,strong=0,x0=w,y0=h,x1=-1,y1=-1,bright=0,weighted=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4,a=d[i+3]/255;if(a>.1){alpha+=a;weighted+=(.2126*d[i]+.7152*d[i+1]+.0722*d[i+2])*a;if(a>.5){strong++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);if(.2126*d[i]+.7152*d[i+1]+.0722*d[i+2]>110)bright++}}}
 return {size:w,alphaCoverage:Number((alpha/(w*h)).toFixed(4)),strongPixels:strong,luminance:Number((weighted/Math.max(alpha,1)).toFixed(2)),brightPixels:bright,bbox:[x0,y0,x1+1,y1+1]};
}
for(const [i,s] of sources.entries()){const c=sourceSmall(s.im,16,null);cellCtx.drawImage(c,i%8*16,Math.floor(i/8)*16);}
fs.writeFileSync(path.join(here,'baseline-atlas16.png'),originalCells.toBuffer('image/png'));
const out=[];
for(const [i,s] of sources.entries()){
 const source=sourceSmall(s.im,16,null),original=originalNative(s.name,s.iconIndex,16,null);
 const tests=[];
 for(const size of dims)for(const background of bg){
  const a=originalNative(s.name,s.iconIndex,size,background),b=nativeSlot(originalCells,i,size,background),direct=sourceSmall(s.im,size,background);
  tests.push({size,background,actualOriginal:hash(a.toBuffer('image/png')),candidate16Atlas:hash(b.toBuffer('image/png')),directHighRes:hash(direct.toBuffer('image/png'))});
 }
 const {im,...rest}=s;out.push({...rest,index:i,metrics:metrics(source),oldFallbackHash:hash(original.toBuffer('image/png')),candidateHash:hash(source.toBuffer('image/png')),tests});
}
function montage(size,background){
 const cw=168,ch=96,cols=5,C=createCanvas(cw*cols,ch*Math.ceil(sources.length/cols)+45),c=C.getContext('2d');c.fillStyle='#192a3d';c.fillRect(0,0,C.width,C.height);
 c.font='bold 15px "Noto Sans SC"';c.fillStyle='#d7f3ee';c.fillText('同一原图：正式旧入口／16px图集原生取样／高分辨率原件直接缩放　'+size+'px '+background,12,25);
 for(const [i,s] of sources.entries()){const x=i%cols*cw,y=Math.floor(i/cols)*ch+45,items=[originalNative(s.name,s.iconIndex,size,background),nativeSlot(originalCells,i,size,background),sourceSmall(s.im,size,background)];
  c.fillStyle=journal[background];c.fillRect(x+3,y+3,cw-7,48);items.forEach((im,j)=>c.drawImage(im,x+9+j*50+(32-size)/2,y+9+(32-size)/2));
  c.fillStyle='#a4c9da';c.font='10px "Noto Sans SC"';c.fillText('旧入口',x+4,y+62);c.fillText('16图集',x+54,y+62);c.fillText('原高清',x+108,y+62);
  c.fillStyle='#ecf6ff';c.font='bold 12px "Noto Sans SC"';c.fillText(s.name,x+4,y+82);
 }
 return C;
}
for(const size of [16,22,32])for(const background of bg)fs.writeFileSync(path.join(here,'baseline-'+size+'-'+background+'.png'),montage(size,background).toBuffer('image/png'));
const groups=Object.entries(Object.groupBy(out,x=>x.oldFallbackHash)).filter(([,r])=>r.length>1).map(([h,r])=>({hash:h,ids:r.map(x=>x.id),names:r.map(x=>x.name),explanation:'当前原painter.icon入口按已有名称和借用原编号回退；新候选尚未正式登记。此为实际原函数的缺少ID专用图标反例，不声称未来正式候选必然选用该编号。'}));
const registeredOriginal=[...Object.values(officialWeapons).map(w=>({id:w.id,name:w.name,icon:w.icon})),...Object.values(actualGarments).map(g=>({id:g.id,name:g.name,icon:g.slot==='coat'?12:14}))];
const reference=registeredOriginal.map(x=>({...x,pixelHash:hash(originalNative(x.name,x.icon,16,null).toBuffer('image/png'))}));
const refCanvas=createCanvas(720,112),r=refCanvas.getContext('2d');r.fillStyle='#192a3d';r.fillRect(0,0,720,112);
for(const [i,x]of registeredOriginal.entries()){const X=i*60;r.drawImage(originalNative(x.name,x.icon,32,'paper'),X+14,10);r.font='10px "Noto Sans SC"';r.fillStyle='#e7f6fc';r.fillText(x.name,X+2,56);}
fs.writeFileSync(path.join(here,'official-reference32.png'),refCanvas.toBuffer('image/png'));
assert.equal(new Set(out.map(x=>x.candidateHash)).size,39);
fs.writeFileSync(path.join(here,'baseline.json'),JSON.stringify({base:'044b3a342ed512b6daf0f3629c3009b348b70e58',candidateHead:'1010424647f35fb90fdadb9f01f29f97b3d4b5b7',scope:'现有39独立候选图标的实际原像素取样比较，未改正式武器、装备、UI或图集。原painter.icon使用现有/借用同族或服装栏编号。尺寸16原图集单格、22衣裤栏、30其他装备栏、32背包和详情。',groups,registeredOriginal:reference,rows:out},null,2)+'\n');
console.log('ICON_BASELINE',out.length,'old fallback alias groups',groups.map(g=>g.ids.length),'min metrics',out.slice().sort((a,b)=>a.metrics.strongPixels-b.metrics.strongPixels).slice(0,12).map(x=>[x.id,x.metrics.strongPixels,x.metrics.brightPixels]));
