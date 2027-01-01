import fs from'node:fs';import path from'node:path';import{fileURLToPath}from'node:url';import assert from'node:assert/strict';import{loadImage,createCanvas}from'@napi-rs/canvas';import{createHash}from'node:crypto';
const {command,review,sample,draw}=await import(process.env.MZ_SDK||'../../../../mz-animate/sdk/index.mjs');
const r=path.dirname(fileURLToPath(import.meta.url));const reports={},frames={},rows=[],size=256;
for(const [id,label,amt,duration] of [['fern','象牙釉盆蕨',3.2,4000],['flowers','暮紫花瓶',2.8,4400]]){
 const dir=r+'/projects/'+id;assert(!fs.existsSync(dir));const vertices=[],faces=[],xs=Array.from({length:9},(_,i)=>i*32),ys=[0,24,48,72,96,120,144,168,192,224,256];
 for(const y of ys)for(const x of xs){const w=Math.max(0,Math.min(1,(144-y)/128));vertices.push([x,y,0,0,w===0?{root:1}:w===1?{leaf:1}:{root:1-w,leaf:w}]);}
 for(let y=0;y<ys.length-1;y++)for(let x=0;x<xs.length-1;x++){const a=y*xs.length+x,b=a+1,c=a+xs.length,d=c+1;faces.push([a,b,d],[a,d,c])}
 const ts=[0,.25,.5,.75,1].map(x=>Math.round(x*duration)),track=(k,v)=>[k,v.map((x,i)=>[ts[i],x,'smooth'])];
 const staticTracks=Object.fromEntries([track('leaf.x',[0,0,0,0,0]),track('leaf.r',[0,0,0,0,0])]);
 const motionTracks=Object.fromEntries([track('leaf.x',[0,amt,0,-amt,0]),track('leaf.r',[0,1.3,0,-1.3,0])]);
 const input={template:'custom',fps:25,parts:[{id:'plant',path:'source/'+id+'.png',pivot:[128,128],license:'Original Pixel Isekai hand-painted scene atom'}],rig:{size:[size,size],layers:['plant'],bones:{root:[null,128,128],leaf:['root',128,144]},attach:{plant:'root'},meshes:{plant:{vertices,faces}}},clips:{static:{duration,loop:true,events:[],tracks:staticTracks},dynamic:{duration,loop:true,events:[],tracks:motionTracks}}};
 const a=await command('new',{project:dir,root:r,input});assert(a.ok,JSON.stringify(a));const b=await command('bind',{project:dir,base:1});assert(b.ok,JSON.stringify(b));const p=JSON.parse(fs.readFileSync(dir+'/project.json'));const check=review(p);assert.equal(check.issues.length,0,JSON.stringify(check.issues));
 const src=await loadImage(dir+'/'+p.parts[0].texture),tex=createCanvas(size,size).getContext('2d');tex.drawImage(src,0,0);src.pixels=tex.getImageData(0,0,size,size).data;
 const img={plant:src};const c=createCanvas(size,size),ctx=c.getContext('2d'),nativeFrames=[],unique=new Set;
 function render(clip,t){const pose=sample(p,clip,t);assert.equal(pose.errors.length,0);draw(ctx,p,img,pose);return {px:ctx.getImageData(0,0,size,size).data,buf:c.toBuffer('image/png'),pose}}
 const base=render('static',0),orig=src.pixels;let maxStatic=0;for(let k=0;k<orig.length;k++)maxStatic=Math.max(maxStatic,Math.abs(orig[k]-base.px[k]));
 assert(maxStatic<=3,'source changed '+maxStatic);const static2=render('static',duration/2);assert.deepEqual(static2.px,base.px);
 fs.writeFileSync(r+'/preview/'+id+'-static.png',base.buf);
 let maxPot=0,maxTop=0;
 for(let t=0;t<duration;t+=40){const f=render('dynamic',t);for(let i=0;i<f.px.length;i++){let y=Math.floor(i/(size*4)),diff=Math.abs(f.px[i]-base.px[i]);if(y>=144)maxPot=Math.max(maxPot,diff);else maxTop=Math.max(maxTop,diff);}
  unique.add(createHash('sha256').update(f.buf).digest('hex'));nativeFrames.push(f.buf.toString('base64'));}
 assert(maxPot<=1,'pot moved '+maxPot);assert(maxTop>30);assert(unique.size>30);
 frames[id]={frames:nativeFrames,count:nativeFrames.length,duration};reports[id]={duration,vertices:vertices.length,faces:faces.length,staticSourceMaxChannelDiff:maxStatic,potFixedMaxChannelDiff:maxPot,maxLeafChange:maxTop,unique:unique.size,count:nativeFrames.length,review:check.metrics};
 rows.push({factory:'scene',target:'dot-'+(id==='fern'?'ivory-fern':'wildflower-vase'),kind:'project',name:label+' · 固定盆体，可选微风',version:'plant-sway-v1',views:{down:'projects/'+id},feet:{down:[128,232]}});
 console.log(id,reports[id]);
}
fs.writeFileSync(r+'/animation-report.json',JSON.stringify(reports,null,2)+'\n');fs.writeFileSync(r+'/studio.json',JSON.stringify(rows,null,2)+'\n');fs.writeFileSync(r+'/.frames.json',JSON.stringify(frames));
