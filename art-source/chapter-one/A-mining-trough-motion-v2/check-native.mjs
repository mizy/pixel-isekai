import assert from'node:assert/strict';import{createCanvas,loadImage}from'@napi-rs/canvas';import{createHash}from'node:crypto';import{readFileSync,writeFileSync}from'node:fs';import{sample,draw}from'mz-animate';
const root=new URL('./',import.meta.url),out=new URL('preview/',root),m=JSON.parse(readFileSync(new URL('manifest.json',root))),sha=b=>createHash('sha256').update(b).digest('hex'),ticks=Array.from({length:48},(_,i)=>Math.round(i*2000/48)),rows=[],sets={};
const pixels=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
const eq=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);const sumDelta=(a,b)=>a.reduce((s,v,i)=>s+Math.abs(v-b[i]),0);
for(const a of m.variants){
 const key='trough-'+a.density+'x',dir=new URL('projects/'+key+'/',root),p=JSON.parse(readFileSync(new URL('project.json',dir))),n=a.size,c=createCanvas(n,n),g=c.getContext('2d'),images={};
 assert.equal(sha(readFileSync(new URL('../../'+a.source,root))),a.sourceSha256);assert.equal(sha(readFileSync(new URL(a.mask,root))),a.maskSha256);
 const mc=createCanvas(n,n);mc.getContext('2d').drawImage(await loadImage(readFileSync(new URL(a.mask,root))),0,0);const mask=pixels(mc);assert.equal(mask.filter((v,i)=>i%4===0&&v===255).length,a.support);
 for(const q of p.parts){const b=readFileSync(new URL(q.texture,dir));assert.equal(sha(b),q.hash);images[q.id]=await loadImage(b);}
 const capture=(clip,t,pr=p)=>{g.clearRect(0,0,n,n);const pose=sample(pr,clip,t%2000);assert.deepEqual(pose.errors??[],[]);assert.deepEqual(pose.bones.root.slice(0,2),a.anchor);draw(g,pr,images,pose);return{d:pixels(c),png:c.toBuffer('image/png'),layers:pose.layers.map(l=>l.id)};};
 const base=capture('static',0);assert.deepEqual(base.layers,['base']);g.clearRect(0,0,n,n);g.drawImage(images.base,0,0);assert(eq(pixels(c),base.d));assert.equal(p.parts.find(x=>x.id==='base').hash,a.sourceSha256);
 const frames=ticks.map(t=>capture('dynamic',t));assert(eq(capture('dynamic',2000).d,frames[0].d));assert(eq(capture('static',999).d,base.d));
 function analyze(fs){
 const rr=fs.map((f,i)=>{let alpha=0,outside=0,changed=0,maxDelta=0,total=0;for(let k=0;k<f.d.length;k+=4){if(f.d[k+3]!==base.d[k+3])alpha++;const z=Math.max(...[0,1,2].map(j=>Math.abs(f.d[k+j]-base.d[k+j])));if(z){if(!mask[k])outside++;changed++;maxDelta=Math.max(maxDelta,z);total+=z;}}return{tick:ticks[i],hash:sha(f.d),alpha,outside,changed,maxDelta,meanChanged:total/Math.max(1,changed),adjacent:sumDelta(f.d,fs[(i+fs.length-1)%48].d)};});
 const ds=rr.map(x=>x.adjacent).sort((a,b)=>a-b);return{unique:new Set(rr.map(x=>x.hash)).size,maxAlpha:Math.max(...rr.map(x=>x.alpha)),maxOutside:Math.max(...rr.map(x=>x.outside)),minChanged:Math.min(...rr.map(x=>x.changed)),maxDelta:Math.max(...rr.map(x=>x.maxDelta)),meanChangedRange:[Math.min(...rr.map(x=>x.meanChanged)),Math.max(...rr.map(x=>x.meanChanged))],loop:rr[0].adjacent,median:ds[24],maxAdjacent:ds.at(-1),rows:rr};
 }
 const result=analyze(frames),frozen=analyze(frames.map(()=>frames[0])),scrambled=analyze(frames.map((_,i)=>frames[(i*17)%48]));
 const corrupted=frames.map(f=>{const d=new Uint8ClampedArray(f.d);let changed=0;for(let y=Math.round(n*.7);y<Math.round(n*.8);y++)for(let x=Math.round(n*.35);x<Math.round(n*.45);x++){const k=(y*n+x)*4;if(base.d[k+3]===255&&!mask[k]){d[k]^=64;changed++;}}assert(changed>0);return {...f,d};});
 const spill=analyze(corrupted);
 const gate=z=>z.unique===48&&z.maxAlpha===0&&z.maxOutside===0&&z.minChanged>=20*a.density&&z.maxDelta<=40&&z.loop<=z.median*2&&z.maxAdjacent<=result.median*3;
 console.log(key,{...result,rows:undefined},'negative',frozen.unique,scrambled.maxAdjacent,spill.maxOutside);assert(gate(result));assert(!gate(frozen)&&!gate(scrambled)&&!gate(spill));assert(frames.every(f=>f.layers.length===2&&f.layers[0]==='base'));
 const atlas=createCanvas(8*n,6*n),ag=atlas.getContext('2d');for(const [i,f]of frames.entries())ag.drawImage(await loadImage(f.png),(i%8)*n,Math.floor(i/8)*n);
 writeFileSync(new URL(key+'-atlas.png',out),atlas.toBuffer('image/png'));writeFileSync(new URL(key+'-static.png',out),base.png);
 const sm=createCanvas(5*n,n),sg=sm.getContext('2d');sg.fillStyle='#314151';sg.fillRect(0,0,5*n,n);for(const [i,f]of [base,frames[0],frames[12],frames[24],frames[36]].entries())sg.drawImage(await loadImage(f.png),i*n,0);writeFileSync(new URL(key+'-phases.png',out),sm.toBuffer('image/png'));
 sets[key]={a,mask,base:await loadImage(base.png),baseData:base.d,frames:await Promise.all(frames.map(f=>loadImage(f.png))),data:frames.map(f=>f.d)};
 rows.push({key,sourceSha256:a.sourceSha256,maskSha256:a.maskSha256,projectSha256:sha(readFileSync(new URL('project.json',dir))),atlasSha256:sha(readFileSync(new URL(key+'-atlas.png',out))),staticExact:true,actual:result,negative:{frozenUnique:frozen.unique,scrambledAdjacent:scrambled.maxAdjacent,spilledOutside:spill.maxOutside}});
}
// Match actual low-res delta to area-averaged native high-res delta,
// not original colors, since static 1x is its own preserved image.
const lo=sets['trough-1x'],hi=sets['trough-4x'],cross=[];
for(let f=0;f<48;f++){
 let sum=0,count=0,max=0;
 for(let y=0;y<64;y++)for(let x=0;x<64;x++){
  const k=(y*64+x)*4;if(!lo.mask[k])continue;
  for(let c=0;c<3;c++){let delta=0;for(let j=0;j<4;j++)for(let i=0;i<4;i++){const q=((y*4+j)*256+x*4+i)*4+c;delta+=(hi.data[f][q]-hi.baseData[q])/16;}
   const error=Math.abs(lo.data[f][k+c]-lo.baseData[k+c]-delta);sum+=error;count++;max=Math.max(max,error);
  }
 }
 cross.push({tick:ticks[f],count,mae:sum/count,max});assert(sum/count<=.55&&max<=2);
}
const receipt=JSON.parse(readFileSync(new URL('../../scene-kit-v1/dot-mining-workshop-v2/build-receipt.json',root))),native=new URL('../../../.verify/scene-v2/assets/'+receipt.batch+'/',root),index=JSON.parse(readFileSync(new URL('index.json',native))),pieces=new Map(index.pieces.map(p=>[p.key,p])),cache=new Map();
async function piece(ref){if(!cache.has(ref)){cache.set(ref,await loadImage(readFileSync(new URL(pieces.get(ref).id+'.png',native))));}return cache.get(ref);}
const contexts=[];
for(const layout of ['grove-off','grove-on','trail-off','trail-on']){
 const p=pieces.get('dot-mw-'+layout),c=createCanvas(...p.pixels),g=c.getContext('2d'),mask=createCanvas(...p.pixels),mg=mask.getContext('2d'),layers=[];
 for(const l of p.layers){const im=await piece(l.ref),water=l.ref==='dot-mw-ore-washing-trough';layers.push({l,im,water});if(l.ref.startsWith('dot-mw-')&&!water)mg.drawImage(im,...l.box);}
 const protect=pixels(mask),waterLayer=layers.find(x=>x.water),box=waterLayer.l.box,im=await loadImage(readFileSync(new URL(hi.a.mask,root))),support=createCanvas(...p.pixels),ss=support.getContext('2d');
 // Mask is grayscale on opaque background: make actual support alpha.
 const temp=createCanvas(256,256),tg=temp.getContext('2d');tg.drawImage(im,0,0);const id=tg.getImageData(0,0,256,256);for(let k=0;k<id.data.length;k+=4){id.data[k+3]=id.data[k];id.data[k]=id.data[k+1]=id.data[k+2]=255;}tg.putImageData(id,0,0);ss.drawImage(temp,...box);
 const supportPixels=pixels(support);
 function render(i){g.clearRect(0,0,c.width,c.height);for(const{l,im,water}of layers)g.drawImage(i===null||!water?im:hi.frames[i],...l.box);return pixels(c);}
 const base=render(null),verify=createCanvas(...p.pixels);verify.getContext('2d').drawImage(await piece(p.key),0,0);assert(eq(base,pixels(verify)));
 const hashes=[],rr=[],sheet=createCanvas(c.width*4,c.height),sg=sheet.getContext('2d');
 for(let i=0;i<48;i++){const frame=render(i);let outside=0,protectedPx=0,changed=0;
  for(let k=0;k<frame.length;k+=4){if(eq(frame.subarray(k,k+4),base.subarray(k,k+4)))continue;changed++;if(protect[k+3]>=128)protectedPx++;if(!supportPixels[k+3])outside++;}
  assert(outside===0&&protectedPx===0&&changed>30);hashes.push(sha(frame));rr.push({tick:ticks[i],hash:hashes.at(-1),outside,protectedPx,changed});if(i%12===0)sg.drawImage(c,i/12*c.width,0);
 }
 assert(eq(render(null),base)&&new Set(hashes).size===48);writeFileSync(new URL(layout+'-phases.png',out),sheet.toBuffer('image/png'));
 const staticSha256=sha(readFileSync(new URL('../../scene-kit-v1/dot-mining-workshop-v2/preview/'+layout+'.png',root)));assert.equal(staticSha256,sha(readFileSync(new URL(p.id+'.png',native))));
 contexts.push({layout,box,staticSha256,staticExact:true,unique:48,minChanged:Math.min(...rr.map(x=>x.changed)),maxOutside:0,maxProtected:0,frames:rr});
}
const result={schema:'scene-trough-native-v1',scope:'MZ independent water reflectance texture layer, no moving gravel, wood, shadow or physics simulation',nativeBatch:receipt.batch,rows,crossDensity:cross,contexts};
writeFileSync(new URL('native-quality.json',out),JSON.stringify(result,null,2)+'\n');console.log({crossMax:Math.max(...cross.map(x=>x.mae)),contexts:contexts.map(x=>[x.layout,x.minChanged])});
