import assert from'node:assert/strict';import{createCanvas,loadImage}from'@napi-rs/canvas';import{createHash}from'node:crypto';import{readFileSync,writeFileSync}from'node:fs';import{sample,draw}from'mz-animate';
const root=new URL('./',import.meta.url),out=new URL('preview/',root),m=JSON.parse(readFileSync(new URL('manifest.json',root))),sha=b=>createHash('sha256').update(b).digest('hex'),ticks=Array.from({length:48},(_,i)=>Math.round(i*2000/48)),sets={},rows=[];
const data=(c)=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
const equality=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
for(const a of m.plants){
 const key=a.plant+'-'+a.density+'x',dir=new URL('projects/'+key+'/',root),p=JSON.parse(readFileSync(new URL('project.json',dir))),n=a.size,c=createCanvas(n,n),g=c.getContext('2d'),images={};
 assert.equal(sha(readFileSync(new URL('../../'+a.source,root))),a.sourceSha256);
 for(const part of p.parts){const b=readFileSync(new URL(part.texture,dir));assert.equal(sha(b),part.hash);images[part.id]=await loadImage(b);}
 const capture=(clip,t)=>{g.clearRect(0,0,n,n);const pose=sample(p,clip,t%2000);assert.deepEqual(pose.errors??[],[]);assert.deepEqual(pose.bones.root.slice(0,2),a.anchor);draw(g,p,images,pose);return{d:data(c),png:c.toBuffer('image/png')};};
 const base=capture('static',0);g.clearRect(0,0,n,n);g.drawImage(images.static,0,0);assert(equality(data(c),base.d));assert.equal(p.parts.find(x=>x.id==='static').hash,a.sourceSha256);
 const frames=ticks.map(t=>capture('dynamic',t));assert(equality(capture('dynamic',2000).d,frames[0].d));
 const centroid=(d,y0,y1)=>{let total=0,xsum=0;for(let y=y0;y<y1;y++)for(let x=0;x<n;x++){let v=d[(y*n+x)*4+3];total+=v;xsum+=v*x;}return xsum/total;};
 const mass=d=>{let s=0;for(let i=3;i<d.length;i+=4)s+=d[i];return s;};
 const diff=(a,b)=>{let sum=0;for(let i=0;i<a.length;i++)sum+=Math.abs(a[i]-b[i]);return sum;};
 function analyze(fs){const metrics=fs.map((f,i)=>{let rootChanged=0,border=0,changed=0;for(let k=0;k<f.d.length;k+=4){let y=Math.floor(k/4/n),x=k/4%n;if(!equality(f.d.subarray(k,k+4),base.d.subarray(k,k+4))){changed++;if(y>=a.rootY)rootChanged++;}if((x===0||x===n-1||y===0||y===n-1)&&f.d[k+3]>0)border++;}
 return {tick:ticks[i],hash:sha(f.d),rootChanged,border,changed,topCentroid:centroid(f.d,0,Math.round(n*.37)),lowerCentroid:centroid(f.d,Math.round(n*.56),a.rootY),massDelta:Math.abs(mass(f.d)/mass(base.d)-1),adjacentDelta:diff(f.d,fs[(i+fs.length-1)%fs.length].d)};});const span=k=>Math.max(...metrics.map(x=>x[k]))-Math.min(...metrics.map(x=>x[k]));const adj=metrics.map(x=>x.adjacentDelta).sort((a,b)=>a-b);return {unique:new Set(metrics.map(x=>x.hash)).size,maxRootChanged:Math.max(...metrics.map(x=>x.rootChanged)),maxBorder:Math.max(...metrics.map(x=>x.border)),minChanged:Math.min(...metrics.map(x=>x.changed)),topSpanLogical:span('topCentroid')/a.density,lowerSpanLogical:span('lowerCentroid')/a.density,maxMassDelta:Math.max(...metrics.map(x=>x.massDelta)),loopDelta:metrics[0].adjacentDelta,adjacentMedian:adj[24],adjacentMax:adj.at(-1),metrics};}
 const actual=analyze(frames),frozen=analyze(frames.map(()=>frames[0]));
 const shifted=frames.map(f=>{g.clearRect(0,0,n,n);const tmp=createCanvas(n,n),tg=tmp.getContext('2d'),id=tg.createImageData(n,n);id.data.set(f.d);tg.putImageData(id,0,0);g.drawImage(tmp,a.density*2,0);return{d:data(c)};});const rigid=analyze(shifted);
 const scrambled=analyze(frames.map((_,i)=>frames[(i*17)%48]));
 const pass=r=>r.unique===48&&r.maxRootChanged===0&&r.maxBorder===0&&r.topSpanLogical>=1.3&&r.lowerSpanLogical<r.topSpanLogical*.50&&r.maxMassDelta<=.025&&r.loopDelta<=r.adjacentMedian*2.5&&r.adjacentMax<=actual.adjacentMedian*3;
 console.log(key,{...actual,metrics:undefined},'negatives',frozen.unique,rigid.maxRootChanged,scrambled.adjacentMax);
 assert(pass(actual),key+' actual gate');assert(!pass(frozen)&&!pass(rigid)&&!pass(scrambled));
 assert(equality(capture('static',889).d,base.d));
 const atlas=createCanvas(8*n,6*n),ag=atlas.getContext('2d');for(const [i,f]of frames.entries())ag.drawImage(await loadImage(f.png),(i%8)*n,Math.floor(i/8)*n);
 writeFileSync(new URL(key+'-atlas.png',out),atlas.toBuffer('image/png'));writeFileSync(new URL(key+'-static.png',out),base.png);
 sets[key]={a,frameData:frames.map(f=>f.d),baseData:base.d,frames:await Promise.all(frames.map(f=>loadImage(f.png))),base:await loadImage(base.png)};
 rows.push({key,projectSha256:sha(readFileSync(new URL('project.json',dir))),atlasSha256:sha(readFileSync(new URL(key+'-atlas.png',out))),sourceSha256:a.sourceSha256,staticExact:true,actual,negative:{frozenUnique:frozen.unique,rigidRootChanged:rigid.maxRootChanged,scrambledAdjacentMax:scrambled.adjacentMax}});
}
// Independent cross-density moving-crown alpha support, using actual rendered native pixels.
const densityChecks=[];
for(const plant of ['moonbell-flowers','cattail-reeds']){
 const lo=sets[plant+'-1x'],hi=sets[plant+'-4x'];
 function measure(l,h){let total=0,thin=0,missing=0,rootMissing=0,support=0,supportError=0;
 for(let y=0;y<64;y++)for(let x=0;x<64;x++){let a=0;for(let yy=0;yy<4;yy++)for(let xx=0;xx<4;xx++)a+=h[((y*4+yy)*256+x*4+xx)*4+3]/(16*255);
 const b=l[(y*64+x)*4+3]/255,e=Math.abs(a-b);total+=e;if(a>.05){support++;supportError+=e;}if(a>=.05&&a<.45){if(y<46){thin++;if(b===0)missing++;}else if(b===0)rootMissing++;}}
 return{mae:total/4096,supportMAE:supportError/support,thin,missing,rootMissing};}
 const staticResult=measure(lo.baseData,hi.baseData),samples=lo.frameData.map((d,i)=>({tick:ticks[i],...measure(d,hi.frameData[i])}));
 const observed=samples.every(v=>v.thin>30&&v.missing===0&&v.mae<.025&&v.supportMAE<.07&&v.rootMissing===staticResult.rootMissing);
 const damaged=Uint8ClampedArray.from(lo.frameData[9]);let erased=0;
 for(let y=0;y<46;y++)for(let x=0;x<64;x++){let a=0;for(let yy=0;yy<4;yy++)for(let xx=0;xx<4;xx++)a+=hi.frameData[9][((y*4+yy)*256+x*4+xx)*4+3]/(16*255);
 if(a>=.05&&a<.45&&damaged[(y*64+x)*4+3]){damaged.fill(0,(y*64+x)*4,(y*64+x)*4+4);erased++;}}
 const negative=measure(damaged,hi.frameData[9]);assert(observed&&erased>30&&negative.missing===erased);
 console.log(plant,'density',staticResult,Math.max(...samples.map(s=>s.mae)),Math.max(...samples.map(s=>s.supportMAE)),Math.min(...samples.map(s=>s.thin)),negative.missing);
 densityChecks.push({plant,staticResult,samples,negative:{tick:ticks[9],erased,...negative}});
}
const receipt=JSON.parse(readFileSync(new URL('../../scene-kit-v1/dot-wild-ecology-v2/build-receipt.json',root))),native=new URL('../../../.verify/scene-v2/assets/'+receipt.batch+'/',root),index=JSON.parse(readFileSync(new URL('index.json',native))),pieces=new Map(index.pieces.map(p=>[p.key,p])),cache=new Map();
async function piece(ref){if(!cache.has(ref)){cache.set(ref,await loadImage(readFileSync(new URL(pieces.get(ref).id+'.png',native))));}return cache.get(ref);}
const contexts=[];
for(const layout of ['grove-off','grove-on','trail-off','trail-on']){
 const p=pieces.get('dot-we-'+layout),c=createCanvas(...p.pixels),g=c.getContext('2d'),mask=createCanvas(...p.pixels),mg=mask.getContext('2d'),layers=[];
 for(const l of p.layers){const im=await piece(l.ref),plant=['moonbell-flowers','cattail-reeds'].find(x=>l.ref==='dot-we-'+x);layers.push({l,im,plant});if(l.ref.startsWith('dot-we-')&&!plant)mg.drawImage(im,...l.box);}
 const protect=data(mask);const render=(i)=>{g.clearRect(0,0,c.width,c.height);for(const{l,im,plant}of layers)g.drawImage(i===null||!plant?im:sets[plant+'-4x'].frames[(i+(plant==='moonbell-flowers'?7:0))%48],...l.box);return data(c);};
 const base=render(null);const snap=await piece(p.key),verify=createCanvas(...p.pixels);verify.getContext('2d').drawImage(snap,0,0);assert(equality(base,data(verify)),layout+' baseline differs');
 const regions=layers.filter(x=>x.plant).map(({l})=>l.box);let maxProtected=0,maxOutside=0,maxRoot=0,minChanged=Infinity;const hashes=[],contextFrames=[],sheet=createCanvas(c.width*4,c.height),sg=sheet.getContext('2d');
 for(let i=0;i<48;i++){const f=render(i);hashes.push(sha(f));let outside=0,protectedPx=0,rootPx=0,changed=0;
 for(let k=0;k<f.length;k+=4){if(equality(f.subarray(k,k+4),base.subarray(k,k+4)))continue;changed++;let x=k/4%c.width,y=Math.floor(k/4/c.width);if(protect[k+3]>=128)protectedPx++;if(!regions.some(([xx,yy,w,h])=>x>=xx&&x<xx+w&&y>=yy&&y<yy+h*.72+1))outside++;if(regions.some(([xx,yy,w,h])=>x>=xx&&x<xx+w&&y>=yy+h*.72+1&&y<yy+h))rootPx++;}
 contextFrames.push({tick:ticks[i],hash:hashes.at(-1),protectedPx,outside,rootPx,changed});maxProtected=Math.max(maxProtected,protectedPx);maxOutside=Math.max(maxOutside,outside);maxRoot=Math.max(maxRoot,rootPx);minChanged=Math.min(changed,minChanged);if(i%12===0)sg.drawImage(c,i/12*c.width,0);}
 assert(equality(render(null),base));const r={layout,unique:new Set(hashes).size,maxProtected,maxOutside,maxRoot,minChanged,staticExact:true,staticSha256:sha(readFileSync(new URL('../../scene-kit-v1/dot-wild-ecology-v2/preview/'+layout+'.png',root))),hashes,frames:contextFrames};assert.equal(r.staticSha256,sha(readFileSync(new URL(p.id+'.png',native))));console.log({...r,hashes:undefined,frames:undefined});assert(r.unique===48&&maxProtected===0&&maxOutside===0&&maxRoot===0&&minChanged>100);contexts.push(r);writeFileSync(new URL(layout+'-phases.png',out),sheet.toBuffer('image/png'));
}
writeFileSync(new URL('native-quality.json',out),JSON.stringify({schema:'scene-plant-native-candidate-v1',scope:'2 original source textures, independent dual density native MZ, fixed ground shadows not dynamic physics',batch:receipt.batch,rows,densityChecks,contexts},null,2)+'\n');
