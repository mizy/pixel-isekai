import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {createCanvas,loadImage,GlobalFonts} from '@napi-rs/canvas';import {createHash} from 'node:crypto';import {runnerImport} from 'vite';import {fileURLToPath} from 'node:url';
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','Noto Sans SC');GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc','Noto Sans SC');
const here=path.dirname(fileURLToPath(import.meta.url)),chapter=path.dirname(here),root=path.resolve(chapter,'../..'),m=async f=>(await runnerImport(path.join(root,f),{configFile:false})).module;const {drawIcon}=await m('src/assets/loading/art.ts'),{journal}=await m('src/ui/inventory/journal.ts');
const baseline=JSON.parse(fs.readFileSync(path.join(here,'baseline.json'))),rows=baseline.rows,oldAtlas=await loadImage(path.join(here,'baseline-atlas16.png'));
const approvedNew=new Set(['road_short_sword','fine_steel_sword','silver_mane_sword','ancient_ruin_sword','hunter_twin_daggers','moonshadow_dualblade','wooden_spear','guard_long_spear','ruin_war_spear','iron_hoop_staff','star_pattern_staff','leather_gauntlets','steel_gauntlets','adventurer-coat','adventurer-trousers','hunter-coat','hunter-trousers','guard-coat','guard-trousers','smith-coat','smith-trousers','mage-trousers','silver-coat','silver-trousers','ember-coat','ember-trousers','moon-coat','moon-trousers','ruin-coat','ruin-trousers']);
const hash=b=>createHash('sha256').update(b).digest('hex');
const atlas=createCanvas(128,Math.ceil(rows.length/8)*16),ac=atlas.getContext('2d');
const outDir=path.join(here,'icons'),oldDir=path.join(here,'old-icons');fs.mkdirSync(outDir,{recursive:true});fs.mkdirSync(oldDir,{recursive:true});
function originalCell(i){const c=createCanvas(16,16);c.getContext('2d').drawImage(oldAtlas,i%8*16,Math.floor(i/8)*16,16,16,0,0,16,16);return c;}
function box(im){const c=createCanvas(im.width,im.height),ctx=c.getContext('2d');ctx.drawImage(im,0,0);const a=ctx.getImageData(0,0,c.width,c.height).data;let x0=c.width,y0=c.height,x1=-1,y1=-1;for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(a[(y*c.width+x)*4+3]>15){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}return [x0,y0,x1+1,y1+1]}
function recipe(im,s){
 const b=box(im),w=b[2]-b[0],h=b[3]-b[1],c=createCanvas(16,16),ctx=c.getContext('2d');
 const narrow=s.metrics.strongPixels<=32;
 // Texture-derived 16px icon pack: preserve source silhouette/aspect and material hue; normalize alpha coverage for subpixel strokes, with a one-pixel silhouette rim.
 const extent=narrow?14.0:13.7,scale=extent/Math.max(w,h);
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
 ctx.drawImage(im,b[0],b[1],w,h,(16-w*scale)/2,(16-h*scale)/2,w*scale,h*scale);
 const sampled=ctx.getImageData(0,0,16,16),data=sampled.data,src=Uint8ClampedArray.from(data),cut=narrow?0.12:0.28,
  core=new Uint8Array(256),rim=new Uint8Array(256);
 const mean=s.metrics.luminance, gamma=s.id==='adventurer-trousers'?.48:mean<70?.62:mean<100?.72:mean<125?.84:.93;
 for(let n=0;n<256;n++){const a=src[n*4+3]/255;if(a>=cut)core[n]=1}
 for(let y=1;y<15;y++)for(let x=1;x<15;x++){const n=y*16+x;if(!core[n]&&[n-1,n+1,n-16,n+16].some(i=>core[i]))rim[n]=1;}
 // Pixel silhouette contours are generated from actual opacity only, not a new hand-drawn item.
 for(let n=0;n<256;n++){
  const i=n*4,a=src[i+3]/255;
  if(core[n]){
   const rgb=[src[i],src[i+1],src[i+2]],raised=rgb.map(v=>Math.round(255*Math.pow(v/255,gamma)));
   const y=raised[0]*.2126+raised[1]*.7152+raised[2]*.0722;
   // Keep original chroma; lightly separate a thin dark textured edge from the dark satchel.
   const saturated=raised.map(v=>Math.max(0,Math.min(255,Math.round(y+(v-y)*1.04))));
   data[i]=saturated[0];data[i+1]=saturated[1];data[i+2]=saturated[2];data[i+3]=narrow?Math.round(255*Math.max(.83,a)):Math.round(255*Math.max(.74,a));
  }else if(rim[n]){
   data[i]=16;data[i+1]=27;data[i+2]=38;data[i+3]=narrow?210:215;
  }else{data[i]=data[i+1]=data[i+2]=data[i+3]=0;}
 }
 ctx.putImageData(sampled,0,0);
 return{c,b,coreCount:[...core].reduce((a,b)=>a+b,0),rimCount:[...rim].reduce((a,b)=>a+b,0),gamma,cut};
}
const out=[];
function metrics(c){
 const d=c.getContext('2d').getImageData(0,0,16,16).data;let core=0,bright=0,usablePaper=0,usableSelected=0;
 // Comparison on the actual visible composited 16px samples; figures are heuristics, not an accessibility certification.
 for(let i=0;i<d.length;i+=4){const a=d[i+3]/255,Y=.2126*d[i]+.7152*d[i+1]+.0722*d[i+2];if(a>.5){core++;if(Y>110)bright++;}
  const composited=(bg)=>[d[i]*a+bg[0]*(1-a),d[i+1]*a+bg[1]*(1-a),d[i+2]*a+bg[2]*(1-a)];
  const dist=(bg)=>{const r=composited(bg);return Math.hypot(r[0]-bg[0],r[1]-bg[1],r[2]-bg[2]);};
  if(dist([14,25,27])>65)usablePaper++;if(dist([99,90,57])>65)usableSelected++;
 }return{strongPixels:core,brightPixels:bright,visiblePaper:usablePaper,visibleSelected:usableSelected};
}
for(const s of rows){
 const old=originalCell(s.index);fs.writeFileSync(path.join(oldDir,s.id+'-icon16.png'),old.toBuffer('image/png'));const img=await loadImage(path.join(root,s.asset));assert.equal(hash(fs.readFileSync(path.join(root,s.asset))),s.sourceHash);
 let a={c:old,b:null,coreCount:null,rimCount:null,gamma:null,cut:null};const chosen=approvedNew.has(s.id);if(chosen)a=recipe(img,s);
 const target=path.join(outDir,s.id+'-icon16.png');fs.writeFileSync(target,a.c.toBuffer('image/png'));ac.drawImage(a.c,s.index%8*16,Math.floor(s.index/8)*16);
 const packedBBox=box(a.c);if(chosen)assert(packedBBox[0]>=1&&packedBBox[1]>=1&&packedBBox[2]<=15&&packedBBox[3]<=15,[s.id,packedBBox,'transparent padding']);
 const before=metrics(old),after=metrics(a.c),oldHash=hash(old.toBuffer('image/png')),newHash=hash(a.c.toBuffer('image/png'));if(!chosen)assert.equal(oldHash,newHash);else assert.notEqual(oldHash,newHash);
 assert.equal(hash(fs.readFileSync(path.join(root,s.asset))),s.sourceHash);
 out.push({id:s.id,name:s.name,task:s.task,index:s.index,source:s.asset,sourceSha256:s.sourceHash,icon:path.relative(here,target),newHash,oldHash,chosen,sourceBBox:a.b,packedBBox,coreCount:a.coreCount,rimCount:a.rimCount,gamma:a.gamma,alphaCut:a.cut,before,after});
}
assert.equal(new Set(out.map(x=>x.newHash)).size,39);
fs.writeFileSync(path.join(here,'candidate-atlas16.png'),atlas.toBuffer('image/png'));
const dims=[16,22,32],bg=['paper','selected'];
for(const size of dims)for(const background of bg){
 const cw=168,ch=82,cols=5,C=createCanvas(cw*cols,ch*Math.ceil(rows.length/cols)+45),c=C.getContext('2d');c.fillStyle='#192a3d';c.fillRect(0,0,C.width,C.height);c.font='bold 15px "Noto Sans SC"';c.fillStyle='#d7f3ee';c.fillText('同一原件 · 原16图集取样／候选小图标，'+size+'px '+background,12,26);
 for(const [i,s] of rows.entries()){
  const x=i%cols*cw,y=Math.floor(i/cols)*ch+45;c.fillStyle=journal[background];c.fillRect(x+3,y+3,cw-6,40);
  drawIcon(c,oldAtlas,i,x+18+(32-size)/2,y+6+(32-size)/2,size/16);drawIcon(c,atlas,i,x+100+(32-size)/2,y+6+(32-size)/2,size/16);
  c.fillStyle='#a4c9da';c.font='10px "Noto Sans SC"';c.fillText('原取样',x+10,y+57);c.fillText(approvedNew.has(s.id)?'近景小图':'保持原样',x+90,y+57);
  c.fillStyle=approvedNew.has(s.id)?'#ecf6ff':'#9db2c2';c.font='bold 12px "Noto Sans SC"';c.fillText(s.name,x+4,y+74);
 }
 fs.writeFileSync(path.join(here,'compare-'+size+'-'+background+'.png'),C.toBuffer('image/png'));
}
const receipt={scope:'独立16px图集材质转换：源图、动作、真实获取/装备、原图标均未改。实际原drawIcon取样，外轮廓由原透明像素推导；只优化薄与低亮度候选。保留既有两旧候选图标。指标为实际像素审查辅助，不证明人的辨识率。',count:out.length,refined:out.filter(x=>x.chosen).length,unchanged:out.filter(x=>!x.chosen).length,rows:out};
fs.writeFileSync(path.join(here,'refine.json'),JSON.stringify(receipt,null,2)+'\n');
fs.writeFileSync(path.join(here,'icon-map.json'),JSON.stringify({scope:'Independent candidate atlas; indices LOCAL only, not official public/assets/ui/icons.png slots. Main integration must route by stable equipment ID and preserve original fallback. Original eight weapons and three absent bow candidates are not changed.',atlas:'candidate-atlas16.png',cellSize:16,columns:8,ids:Object.fromEntries(out.map(x=>[x.id,{localCell:x.index,icon:x.icon,source:x.source,sha256:hash(fs.readFileSync(path.join(here,x.icon))),visualVersion:x.chosen?'16px-readability-v2':'original-source-16px-sample'}]))},null,2)+'\n');
console.log('A_ICON_RECIPE',receipt.refined,receipt.unchanged,'metrics',out.filter(x=>x.chosen).map(x=>[x.id,x.before.visiblePaper,x.after.visiblePaper,x.before.visibleSelected,x.after.visibleSelected]));
