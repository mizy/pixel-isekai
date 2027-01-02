import assert from'node:assert/strict';import{createCanvas,loadImage}from'@napi-rs/canvas';import{createHash}from'node:crypto';import{readFileSync,writeFileSync}from'node:fs';import{sample,draw}from'mz-animate';
const root=new URL('./',import.meta.url),out=new URL('preview/',root),kit=new URL('../../scene-kit-v1/dot-dungeon-fixtures-v2/',root),m=JSON.parse(readFileSync(new URL('manifest.json',root))),p=JSON.parse(readFileSync(new URL('projects/brazier/project.json',root))),receipt=JSON.parse(readFileSync(new URL('build-receipt.json',kit))),native=new URL('../../../.verify/scene-v2/assets/'+receipt.batch+'/',root),index=JSON.parse(readFileSync(new URL('index.json',native))),hash=b=>createHash('sha256').update(b).digest('hex'),images={};
for(const part of p.parts){const b=readFileSync(new URL('projects/brazier/'+part.texture,root));assert.equal(hash(b),part.hash);images[part.id]=await loadImage(b);}
images.base=createCanvas(320,320);
const ticks=Array.from({length:48},(_,i)=>Math.round(i*2000/48)),overlay=createCanvas(320,320),og=overlay.getContext('2d');
const overlays=ticks.map(t=>{og.clearRect(0,0,320,320);draw(og,p,images,sample(p,'dynamic',t));return overlay.toBuffer('image/png');});const oimages=await Promise.all(overlays.map(b=>loadImage(b)));
const maskCanvas=createCanvas(320,320),mg=maskCanvas.getContext('2d'),masks=[];
for(const name of ['coal-mask','flame-union']){mg.clearRect(0,0,320,320);mg.drawImage(await loadImage(readFileSync(new URL('source/'+name+'.png',root))),0,0);masks.push(mg.getImageData(0,0,320,320).data);}
const id=mg.createImageData(320,320);for(let i=0;i<id.data.length;i+=4){id.data[i+3]=masks.some(m=>m[i]>0)?255:0;}mg.putImageData(id,0,0);
const rows=[],sheet=createCanvas(3*480,2*336),sg=sheet.getContext('2d');sg.fillStyle='#17212c';sg.fillRect(0,0,sheet.width,sheet.height);
async function run(name,background,box,frontY,layout=false,protectedMask=null,crowded=false){
 const c=createCanvas(background.width,background.height),g=c.getContext('2d');g.drawImage(background,0,0);const staticPixels=g.getImageData(0,0,c.width,c.height).data,staticHash=hash(staticPixels),allowed=createCanvas(c.width,c.height),ag=allowed.getContext('2d');ag.drawImage(maskCanvas,...box);const region=ag.getImageData(0,0,c.width,c.height).data,frames=[],pngs=[];
 for(let i=0;i<48;i++){g.clearRect(0,0,c.width,c.height);g.drawImage(background,0,0);g.drawImage(oimages[i],...box);const data=g.getImageData(0,0,c.width,c.height).data;let outside=0,strictOutside=0,front=0,changed=0,neighborChanged=0;
  for(let k=0;k<data.length;k+=4){let diff=false;for(let q=0;q<4;q++)if(data[k+q]!==staticPixels[k+q]){diff=true;break;}if(diff){changed++;if(region[k+3]===0){strictOutside++;const x=(k/4)%c.width,y=Math.floor(k/4/c.width);let near=false;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(x+dx>=0&&x+dx<c.width&&y+dy>=0&&y+dy<c.height&&region[((y+dy)*c.width+x+dx)*4+3]>0)near=true;if(!near)outside++;}if(Math.floor(k/4/c.width)>=frontY)front++;if(protectedMask?.[k+3]>=128)neighborChanged++;}}
  frames.push({hash:hash(data),changed,outside,strictOutside,front,neighborChanged});if([0,12,36].includes(i))pngs.push(c.toBuffer('image/png'));}
 const uniques=new Set(frames.map(r=>r.hash)).size,maxOutside=Math.max(...frames.map(r=>r.outside)),maxStrictOutside=Math.max(...frames.map(r=>r.strictOutside)),maxNeighborChanged=Math.max(...frames.map(r=>r.neighborChanged)),maxFront=Math.max(...frames.map(r=>r.front)),minChanged=Math.min(...frames.map(r=>r.changed));g.clearRect(0,0,c.width,c.height);g.drawImage(background,0,0);assert.equal(hash(g.getImageData(0,0,c.width,c.height).data),staticHash);
 assert(uniques===48&&maxOutside===0&&maxFront===0&&minChanged>20,JSON.stringify({name,uniques,maxOutside,maxStrictOutside,maxFront,minChanged}));assert(crowded?maxNeighborChanged>0:maxNeighborChanged===0,JSON.stringify({name,maxNeighborChanged,crowded}));
 rows.push({name,box,size:[c.width,c.height],frameCount:48,uniques,maxOutside,maxStrictOutside,maxNeighborChanged,maxFront,minChanged,status:crowded?'REVIEW_NEIGHBOR_OVERLAP':'OBSERVED',samplingHaloPixels:1,staticRestored:true,layout,frameHashes:frames.map(x=>x.hash)});
 writeFileSync(new URL(name+'-phase.png',out),pngs[1]);return pngs;
}
for(const d of [1,4]){
 const size=80*d,base=createCanvas(size,size),g=base.getContext('2d'),im=await loadImage(readFileSync(new URL('ritual-brazier-'+d+'x.png',kit)));g.drawImage(im,8*d,12*d);
 await run('isolated-'+d+'x',base,[0,0,size,size],Math.ceil(137*d/4));
}
const clearReceipt=JSON.parse(readFileSync(new URL('clearance-build-receipt.json',root))),clearNative=new URL('../../../.verify/scene-v2/assets/'+clearReceipt.batch+'/',root),clearIndex=JSON.parse(readFileSync(new URL('index.json',clearNative)));
for(const [j,name] of ['vault','entry','entry-clear'].entries())for(const mode of ['off','on']){
 const catalog=name==='entry-clear'?clearIndex:index,folder=name==='entry-clear'?clearNative:native,key='dot-df-'+name+'-'+mode,item=catalog.pieces.find(x=>x.key===key);assert(item);const img=await loadImage(readFileSync(new URL(item.id+'.png',folder))),layer=item.layers.find(x=>x.ref==='dot-df-ritual-brazier');assert(layer);const [x,y,w,h]=layer.box,u=w/256,v=h/256,box=[x-32*u,y-48*v,320*u,320*v];
 // Other actual original props are independent fixed layers: quantify overlap, not just a generic flame bounding box.
 const protectedCanvas=createCanvas(img.width,img.height),pg=protectedCanvas.getContext('2d');
 for(const l of item.layers.filter(l=>l.ref.startsWith('dot-df-')&&l.ref!=='dot-df-ritual-brazier')){const piece=catalog.pieces.find(z=>z.key===l.ref);pg.drawImage(await loadImage(readFileSync(new URL(piece.id+'.png',folder))),...l.box);}
 const protectedMask=pg.getImageData(0,0,img.width,img.height).data;
 const result=await run(name+'-'+mode,img,box,Math.ceil(box[1]+137*v),true,protectedMask,name==='entry');
 if(mode==='on'&&name!=='entry')for(const [i,b]of result.entries())sg.drawImage(await loadImage(b),i*480,(name==='vault'?0:1)*336);
}
writeFileSync(new URL('context-phases.png',out),sheet.toBuffer('image/png'));writeFileSync(new URL('context-quality.json',out),JSON.stringify({schema:'scene-brazier-context-v1',scope:'Actual MZ transparent overlays on original 1x/4x static art and four native scene-kit layouts, only local flame/coal regions plus explicit 1 output-pixel resampling footprint, no formal runtime.',baseSha:m.sourceSha256,nativeBatch:receipt.batch,clearanceNativeBatch:clearReceipt.batch,contexts:rows.length,observedContexts:rows.filter(x=>x.status==='OBSERVED').length,reviewContexts:rows.filter(x=>x.status!=='OBSERVED').length,frames:rows.reduce((n,r)=>n+r.frameCount,0),rows},null,2)+'\n');console.log(rows.map(({frameHashes,...x})=>x));
