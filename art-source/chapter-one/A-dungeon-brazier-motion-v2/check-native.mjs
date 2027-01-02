import assert from'node:assert/strict';import{createCanvas,loadImage}from'@napi-rs/canvas';import{createHash}from'node:crypto';import{readFileSync,writeFileSync}from'node:fs';import{sample,draw}from'mz-animate';
const root=new URL('./',import.meta.url),dir=new URL('projects/brazier/',root),out=new URL('preview/',root),read=f=>readFileSync(new URL(f,root)),p=JSON.parse(read('projects/brazier/project.json')),m=JSON.parse(read('manifest.json')),hash=b=>createHash('sha256').update(b).digest('hex'),images={};
const exact=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
for(const part of p.parts){const b=readFileSync(new URL(part.texture,dir));assert.equal(hash(b),part.hash);images[part.id]=await loadImage(b);}
assert.equal(hash(read(m.source)),m.sourceSha256);assert.equal(hash(read('../../scene-kit-v1/dot-dungeon-fixtures-v2/ritual-brazier-4x.png')),m.sourceSha256);assert.equal(hash(read(m.flameAtlas)),m.flameAtlasSha256);assert.equal(new Set(m.keyPoses.map(x=>x.sourceSha256)).size,8);
for(const x of m.keyPoses)assert.equal(hash(read('source/key-'+x.index+'.png')),x.sourceSha256);
const size=320,canvas=createCanvas(size,size),g=canvas.getContext('2d'),ticks=Array.from({length:48},(_,i)=>Math.round(i*2000/48));
const readImage=async f=>await loadImage(read(f)),mask=async f=>{const c=createCanvas(size,size),g=c.getContext('2d');g.drawImage(await readImage(f),0,0);return g.getImageData(0,0,size,size).data;};
const coal=await mask('source/coal-mask.png'),flame=await mask('source/flame-union.png');
const capture=(clip,t,project=p)=>{const pose=sample(project,clip,t%project.clips[clip].duration);g.clearRect(0,0,size,size);draw(g,project,images,pose);return{data:g.getImageData(0,0,size,size).data,anchor:pose.bones.root.slice(0,2),errors:pose.errors??[],parts:pose.layers.map(x=>x.id),png:canvas.toBuffer('image/png')};};
const still=capture('static',0);g.clearRect(0,0,size,size);g.drawImage(await readImage(m.source),...m.staticOffset);assert(exact(still.data,g.getImageData(0,0,size,size).data));assert(exact(capture('static',1395).data,still.data));
const dynamic=ticks.map(t=>capture('dynamic',t)),flames=ticks.map(t=>capture('flame_only',t)),embers=ticks.map(t=>capture('ember_only',t));
function reduced(frame){const c=createCanvas(80,80),h=c.getContext('2d'),f=createCanvas(size,size),fg=f.getContext('2d'),id=fg.createImageData(size,size);id.data.set(frame.data);fg.putImageData(id,0,0);h.drawImage(f,0,0,80,80);return h.getImageData(0,0,80,80).data;}
const difference=(a,b)=>a.reduce((n,x,i)=>n+Math.abs(x-b[i]),0);
function inspect(frames,F,E){
 const rows=[],uniqueLayersF=new Set(),uniqueLayersE=new Set();
 for(const [i,f] of frames.entries()){
  assert.deepEqual(f.errors,[]);assert.deepEqual(f.anchor,m.fixedAnchor);let outside=0,front=0,alphaOut=0,changed=0,visibleEmber=0,visibleFlame=0;
  for(let k=0;k<f.data.length;k+=4){
   const y=Math.floor(k/4/size),x=(k/4)%size,fc=flame[k]>0,ec=coal[k]>0,changedPx=!exact(f.data.slice(k,k+4),still.data.slice(k,k+4));
   if(changedPx){changed++;if(!((F&&fc)||(E&&ec)))outside++;if(y>=137)front++;}
   if(f.data[k+3]!==still.data[k+3]&&!fc)alphaOut++;
   if(F&&E){if(!exact(f.data.slice(k,k+4),flames[i].data.slice(k,k+4)))visibleEmber++;if(!exact(f.data.slice(k,k+4),embers[i].data.slice(k,k+4)))visibleFlame++;}
  }
  const fpart=f.parts.find(x=>x.startsWith('flame-')),epart=f.parts.find(x=>x.startsWith('ember-'));if(fpart)uniqueLayersF.add(p.parts.find(x=>x.id===fpart).hash);if(epart)uniqueLayersE.add(p.parts.find(x=>x.id===epart).hash);
  rows.push({i,tick:ticks[i],hash:hash(f.data),smallHash:hash(reduced(f)),outside,front,alphaOut,changed,visibleEmber,visibleFlame,parts:f.parts.length});
 }
 const distinct=new Set(rows.map(r=>r.hash)).size,smallDistinct=new Set(rows.map(r=>r.smallHash)).size,adjacent=frames.slice(1).map((x,i)=>difference(x.data,frames[i].data)).sort((a,b)=>a-b),median=adjacent[Math.floor(adjacent.length/2)],boundary=difference(frames.at(-1).data,frames[0].data);
 return {distinct,smallDistinct,maxOutside:Math.max(...rows.map(r=>r.outside)),maxFront:Math.max(...rows.map(r=>r.front)),maxAlphaOutside:Math.max(...rows.map(r=>r.alphaOut)),minChanged:Math.min(...rows.map(r=>r.changed)),minVisibleEmber:Math.min(...rows.map(r=>r.visibleEmber)),minVisibleFlame:Math.min(...rows.map(r=>r.visibleFlame)),distinctFlameTextures:uniqueLayersF.size,distinctEmberTextures:uniqueLayersE.size,medianAdjacent:median,loopBoundary:boundary,rows};
}
const full=inspect(dynamic,true,true),onlyFlame=inspect(flames,true,false),onlyEmber=inspect(embers,false,true);
console.log({full:{...full,rows:undefined},flame:{...onlyFlame,rows:undefined},ember:{...onlyEmber,rows:undefined}});
for(const r of [full,onlyFlame,onlyEmber])assert(r.maxOutside===0&&r.maxFront===0&&r.maxAlphaOutside===0);
assert(full.distinct===48&&full.smallDistinct===48&&full.distinctFlameTextures===48&&full.distinctEmberTextures===48);assert(onlyFlame.distinct===48&&onlyFlame.smallDistinct===48);assert(onlyEmber.distinct===48&&onlyEmber.smallDistinct===48);assert(full.minVisibleEmber>10&&full.minVisibleFlame>100);
assert(full.loopBoundary<=full.medianAdjacent*2.5&&full.medianAdjacent>0);assert(exact(capture('dynamic',2000).data,dynamic[0].data));
const frozen=inspect(dynamic.map(()=>dynamic[0]),true,true);assert.equal(frozen.distinct,1);const bad=structuredClone(p);bad.clips.dynamic.sequences[0].keys=[[0,null]];const missing=inspect(ticks.map(t=>capture('dynamic',t,bad)),true,true);assert.equal(missing.minVisibleEmber,0);
// Real gross anchor movement negative: root moves from fixed center; detect actual native pixels, not just manifest text.
const sourceMaskPixels={coal:m.coalMaskPixels,flame:0};for(let k=0;k<flame.length;k+=4)if(flame[k]>0)sourceMaskPixels.flame++;
// Actual late layer movement simulatable by changing only its pixel pivot; native samples must now hit protected front lip / outside union.
const shifted=structuredClone(p);for(const part of shifted.parts.filter(x=>x.id.startsWith('flame-')))part.pivot[1]-=40;
const shiftFrames=ticks.map(t=>capture('dynamic',t,shifted));const shiftReport=inspect(shiftFrames,true,true);assert(shiftReport.maxFront>0||shiftReport.maxOutside>0);
const atlas=createCanvas(8*size,6*size),ag=atlas.getContext('2d');for(const [i,f]of dynamic.entries())ag.drawImage(await loadImage(f.png),(i%8)*size,Math.floor(i/8)*size);writeFileSync(new URL('native-loop-atlas.png',out),atlas.toBuffer('image/png'));
for(const [name,frames] of [['flame-only',flames],['ember-only',embers]]){const c=createCanvas(8*size,6*size),g=c.getContext('2d');for(const [i,f] of frames.entries())g.drawImage(await loadImage(f.png),(i%8)*size,Math.floor(i/8)*size);writeFileSync(new URL(name+'-atlas.png',out),c.toBuffer('image/png'));}
const sheet=createCanvas(5*size,size),sg=sheet.getContext('2d');sg.fillStyle='#263140';sg.fillRect(0,0,sheet.width,sheet.height);for(const [i,f]of [still,dynamic[0],dynamic[12],dynamic[24],dynamic[36]].entries())sg.drawImage(await loadImage(f.png),i*size,0);writeFileSync(new URL('native-phases.png',out),sheet.toBuffer('image/png'));writeFileSync(new URL('static.png',out),still.png);
const report={schema:'scene-brazier-native-v1',scope:'Authentic fixed-view authored fire textures, 8 original keys / 48 native frames, texture-derived coal overlay; not physical simulation or runtime registration',sourceSha256:m.sourceSha256,flameAtlasSha256:m.flameAtlasSha256,staticExact:true,loopExact:true,sourceMaskPixels,full,onlyFlame,onlyEmber,negative:{freeze:{distinct:frozen.distinct},missingEmber:{visibleEmber:missing.minVisibleEmber},shiftedFlame:{front:shiftReport.maxFront,outside:shiftReport.maxOutside}}};writeFileSync(new URL('native-quality.json',out),JSON.stringify(report,null,2)+'\n');
