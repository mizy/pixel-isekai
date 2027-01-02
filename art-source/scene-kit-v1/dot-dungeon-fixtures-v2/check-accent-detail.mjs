import assert from'node:assert/strict';import{createHash}from'node:crypto';import{readFileSync,writeFileSync}from'node:fs';import{createCanvas,loadImage}from'@napi-rs/canvas';import{auditDetailSet,materialDetailStatus,dungeonMaterialDetails,perturbMaterialDetail,auditMaterialDetail}from'../../../.agents/skills/pixel-benchmark/scripts/atom-scene-material-detail.mjs';
import{auditSceneProp}from'../../../.agents/skills/pixel-benchmark/scripts/atom-scene-prop.mjs';
const root=new URL('./',import.meta.url),read=f=>readFileSync(new URL(f,root)),hash=b=>createHash('sha256').update(b).digest('hex'),manifest=JSON.parse(read('asset-manifest.json')),old=JSON.parse(read('preview/accent-quality.json')),rows=[];
async function decode(f){const b=read(f),im=await loadImage(b),c=createCanvas(im.width,im.height),g=c.getContext('2d');g.drawImage(im,0,0);return{width:im.width,height:im.height,data:g.getImageData(0,0,im.width,im.height).data,hash:hash(b)};}
const sheet=createCanvas(6*256,2*300),sg=sheet.getContext('2d');sg.font='16px sans-serif';const contextSheet=createCanvas(6*275,4*302),cg=contextSheet.getContext('2d');cg.font='16px sans-serif';
const contexts=['goblin-dark-floor','tower-bright-floor'],ctxPaths=Object.fromEntries(contexts.map(n=>[n,'../../chapter-one/A-vfx-context-benchmark-v2/preview/'+n+'.png'])),ctxImages=Object.fromEntries(await Promise.all(contexts.map(async n=>[n,await loadImage(read(ctxPaths[n]))]))),ctxRows=[];
function asCanvas(im){const c=createCanvas(im.width,im.height),g=c.getContext('2d'),id=g.createImageData(im.width,im.height);id.data.set(im.data);g.putImageData(id,0,0);return c;}
function drawCell(g,im,x,y,w,h,label){g.fillStyle='#293140';g.fillRect(x,y,w,h);g.imageSmoothingEnabled=false;g.drawImage(asCanvas(im),x,y,256,256);g.fillStyle='white';g.fillText(label,x+5,y+276);}
for(const [i,[id,contract]] of Object.entries(dungeonMaterialDetails).entries()){
 const m=manifest.items.find(x=>x.id===id),low=await decode(m.art1x),high=await decode(m.art4x),r=auditDetailSet(id,low,high),prior=old.rows.find(x=>x.id===id);
 assert.equal(materialDetailStatus(r),'OBSERVED');assert.deepEqual(r.samples.map(x=>x.presence),prior.samples);const control=[id,...r.negatives.map(n=>[n.mode,n.samples.map(s=>s.status)])];
 const shape={id,low,high,canvas:m.logicalCanvas,anchor:m.anchor,sourceSize:m.sourceSize};
 for(const n of r.negatives){const L=perturbMaterialDetail(low,1,contract,n.mode),H=perturbMaterialDetail(high,4,contract,n.mode);assert.equal(auditSceneProp({...shape,low:L,high:H}).structuralScore,100);}
 const modes=['original','cool','warm','dim','stripe','near-black'];
 for(const [j,mode]of modes.entries())drawCell(sg,mode==='original'?high:perturbMaterialDetail(high,4,contract,mode),j*256,i*300,256,300,id.slice(7)+' '+mode);
 for(const [j,n] of contexts.entries()){
  const bg=ctxImages[n],context={id,background:n,backgroundSha:hash(read(ctxPaths[n])),source1xSha:low.hash,scope:'actual previously captured game background, one logical pixel per original atom pixel, 1x candidate overlay, not a live map',variants:[]};
  for(const [k,mode]of modes.entries()){
   const im=mode==='original'?low:perturbMaterialDetail(low,1,contract,mode),c=createCanvas(bg.width,bg.height),g=c.getContext('2d');g.drawImage(bg,0,0);const before=g.getImageData(0,0,c.width,c.height).data,ox=n==='tower-bright-floor'?62:Math.floor((c.width-im.width)/2),oy=n==='tower-bright-floor'?78:Math.floor((c.height-im.height)/2);g.drawImage(asCanvas(im),ox,oy);const after=g.getImageData(0,0,c.width,c.height).data;
   const rendered=g.getImageData(ox,oy,64,64),measured=auditMaterialDetail({width:64,height:64,data:rendered.data},1,contract);
   let outside=0,opaque=0,opaqueChanged=0;for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){const p=(y*c.width+x)*4,inside=x>=ox&&x<ox+64&&y>=oy&&y<oy+64;if(!inside){if([0,1,2,3].some(c=>before[p+c]!==after[p+c]))outside++;}else{const k0=((y-oy)*64+x-ox)*4;if(im.data[k0+3]===255){opaque++;if([0,1,2,3].some(c=>im.data[k0+c]!==after[p+c]))opaqueChanged++;}}}
   const good=k<4;assert.equal(measured.status,good?'OBSERVED':'FAIL',JSON.stringify({id,n,mode,measured}));assert(outside===0&&opaque>100&&opaqueChanged===0);
   const xx=k*275,yy=(i*2+j)*302;cg.fillStyle='#293140';cg.fillRect(xx,yy,275,302);cg.drawImage(c,xx,yy);cg.fillStyle=good?'#91e9a4':'#ffb7a3';cg.fillText(id.slice(7)+' · '+mode,xx+6,yy+291);
   context.variants.push({mode,placement:[ox,oy],status:measured.status,details:measured,outside,opaque,opaqueChanged,renderedSha:hash(after)});
  }ctxRows.push(context);
 }
 rows.push({...r,sourceHashes:{low:low.hash,high:high.hash},oldPresenceSame:true,negativeStructuralScore:100});
 console.log(control);
}
const report={schema:'scene-material-detail-v2',scope:'Two author-declared teal marks: robust spatial distribution and display-code luma, not a general aesthetic or gameplay visibility score',rows,context:{actualBackgrounds:contexts,rows:ctxRows,actualOneXOverlays:ctxRows.reduce((n,x)=>n+x.variants.length,0)}};
writeFileSync(new URL('preview/accent-detail-quality.json',root),JSON.stringify(report,null,2)+'\n');writeFileSync(new URL('preview/accent-detail-controls.png',root),sheet.toBuffer('image/png'));writeFileSync(new URL('preview/accent-detail-contexts.png',root),contextSheet.toBuffer('image/png'));
