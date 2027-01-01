import fs from'node:fs';import path from'node:path';import{fileURLToPath}from'node:url';import assert from'node:assert/strict';import{createHash}from'node:crypto';import{createCanvas,loadImage}from'@napi-rs/canvas';import{command,review,sample,draw}from'../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),meta=JSON.parse(fs.readFileSync(root+'/pack-report.json'));
const hash=b=>createHash('sha256').update(b).digest('hex'),ref=async id=>{const file='source-refs/'+id+'-4x.png',i=await loadImage(path.join(root,file));return{id,path:file,pivot:[i.width/2,i.height/2],license:'Original Pixel Isekai static atom'}};
const e=(part,texture,order,rows)=>({part,texture,order,rows});
const defs=[
 {id:'lamp',label:'蓝晶壁灯 · 晶核折光与呼吸',target:'dot-blue-crystal-lamp',size:384,duration:4000,base:['core','frame'],emitter:[236,244],fx:[
 e('spill','soft-spill',0,[[236,244,0,132,.14],[236,244,0,151,.27],[236,244,0,166,.40],[236,244,0,145,.20],[236,244,0,132,.14]]),
 e('refraction','crystal-refraction',2,[[231,252,62,34,.10],[234,240,66,48,.88],[239,229,61,44,.68],[238,249,65,36,.20],[231,252,62,34,.10]]),
 e('star','fine-star',4,[[233,234,0,18,0],[233,230,8,25,.34],[236,238,14,28,.95],[236,245,20,20,.10],[233,234,0,18,0]]),
 e('motes','sapphire-motes',5,[[247,255,0,32,0],[252,248,2,37,.22],[251,238,6,40,.38],[242,228,9,32,0],[247,255,0,32,0]])]},
 {id:'teal-lancet',label:'青晶尖拱窗 · 晶纹流光',target:'dot-teal-lancet',size:256,duration:3600,base:['teal-lancet'],effectAnchor:[128,125],fx:[
 e('reflection','teal-sweep',2,[[123,86,63,47,0],[123,112,63,69,.74],[132,146,64,75,.87],[133,166,61,52,.12],[123,86,63,47,0]]),
 e('glint','fine-star',3,[[115,107,0,10,0],[118,112,0,15,.62],[130,143,8,17,.77],[137,153,14,10,0],[115,107,0,10,0]])]},
 {id:'brass-oculus',label:'黄铜星轮圆窗 · 星轨反光',target:'dot-brass-oculus',size:256,duration:3600,base:['brass-oculus'],effectAnchor:[128,128],fx:[
 e('reflection','gold-stars',2,[[105,99,-24,48,0],[119,110,0,84,.65],[139,135,22,92,.82],[147,151,42,57,.14],[105,99,-24,48,0]]),
 e('glint','fine-star',3,[[128,100,0,16,0],[147,114,10,20,.78],[127,143,20,29,.92],[104,137,25,16,.12],[128,100,0,16,0]])]},
 {id:'amber-lattice',label:'琥珀木格窗 · 暖光流动',target:'dot-amber-lattice',size:256,duration:3200,base:['amber-lattice'],effectAnchor:[128,131],fx:[
 e('reflection','amber-sheen',2,[[90,130,-8,48,.04],[112,128,-4,85,.55],[139,130,4,102,.81],[153,137,8,66,.26],[90,130,-8,48,.04]]),
 e('glint','gold-stars',3,[[103,114,0,22,0],[114,119,4,31,.40],[143,144,9,39,.55],[149,150,14,22,0],[103,114,0,22,0]])]},
 {id:'rose-twin-arch',label:'蔷薇双拱窗 · 花光游移',target:'dot-rose-twin-arch',size:256,duration:4000,base:['rose-twin-arch'],effectAnchor:[128,132],fx:[
 e('reflection','rose-petal',2,[[96,109,-7,39,0],[101,130,2,64,.65],[150,127,14,73,.84],[151,150,24,52,.29],[96,109,-7,39,0]]),
 e('glint','fine-star',3,[[100,111,0,13,0],[106,121,12,17,.48],[152,141,16,20,.75],[157,158,20,10,0],[100,111,0,13,0]])]},
 {id:'book-sign',label:'书纹公会吊牌 · 金属纹理扫光',target:'dot-book-sign',size:256,duration:4000,base:['book-sign'],effectAnchor:[136,154],fx:[
 e('reflection','amber-sheen',2,[[110,148,-19,33,0],[126,146,-8,52,.55],[145,152,3,69,.75],[153,160,18,42,.12],[110,148,-19,33,0]]),
 e('glint','gold-stars',3,[[119,131,0,19,0],[126,141,5,26,.44],[147,154,18,32,.60],[151,167,25,20,0],[119,131,0,19,0]])]},
];
const report={},frames={},rows=[];const previewDir=path.join(root,'preview');fs.mkdirSync(previewDir,{recursive:true});
const bounds=canvas=>{const {width:w,height:h}=canvas,a=canvas.getContext('2d').getImageData(0,0,w,h).data;let x0=w,y0=h,x1=-1,y1=-1;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(a[(y*w+x)*4+3]>32){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)}assert(x1>=x0);return[x0,y0,x1+1,y1+1]};
for(const s of defs){
 const dir=path.join(root,'projects',s.id);fs.mkdirSync(path.dirname(dir),{recursive:true});assert(!fs.existsSync(dir));
 const base=await Promise.all(s.base.map(ref)),fx=s.fx.map(f=>({id:f.part,path:'textures/'+f.texture+'.png',pivot:meta[f.texture].pivot,license:'Original Pixel Isekai optional texture'}));
 // Lamp source order: illumination behind body; core refraction underneath lantern cage; glints above.
 const ordering=s.id==='lamp'?['spill','core','refraction','frame','star','motes']:[...s.base,...s.fx.map(f=>f.part)];
 const parts=ordering.map(id=>[...base,...fx].find(p=>p.id===id)),bones={root:[null,0,0]};for(const a of parts)bones[a.id]=['root',0,0];
 const times=[0,.25,.5,.75,1].map(t=>Math.round(t*s.duration));function keys(mode){
  const t={};for(const b of base)for(const [k,v]of Object.entries({x:s.size/2,y:s.size/2,r:0,scaleX:1,scaleY:1,alpha:1}))t[b.id+'.'+k]=[[0,v,'linear'],[s.duration,v,'linear']];
  for(const f of s.fx){const max=Math.max(...meta[f.texture].size);for(const [i,k]of ['x','y','r','scaleX','scaleY','alpha'].entries())t[f.part+'.'+k]=f.rows.map((v,j)=>[times[j],i===3||i===4?v[3]/max:i===5?(mode==='static'?0:v[4]):v[i],'smooth'])}
  return t;
 }
 const input={template:'custom',fps:25,parts,rig:{size:[s.size,s.size],bones,layers:ordering},clips:{static:{duration:s.duration,loop:true,events:[],tracks:keys('static')},dynamic:{duration:s.duration,loop:true,events:[],tracks:keys('dynamic')}}};
 const made=await command('new',{project:dir,root,input});assert(made.ok,JSON.stringify(made));assert((await command('bind',{project:dir,base:1})).ok);
 const p=JSON.parse(fs.readFileSync(dir+'/project.json')),r=review(p);assert.equal(r.issues.length,0,JSON.stringify(r.issues));
 const images=Object.fromEntries(await Promise.all(p.parts.map(async x=>[x.id,await loadImage(path.join(dir,x.texture))])));const render=(clip,t)=>{const canvas=createCanvas(s.size,s.size),pose=sample(p,clip,t);assert.equal(pose.errors.length,0);draw(canvas.getContext('2d'),p,images,pose);return{canvas,pose}};
 const still=render('static',0),staticBuf=still.canvas.toBuffer('image/png'),oldPath=path.resolve(root,'../A-scene-ambient-atoms/preview/'+s.id+'-static.png');
 const previous=await loadImage(oldPath),old=createCanvas(s.size,s.size);old.getContext('2d').drawImage(previous,0,0);
 const a0=still.canvas.getContext('2d').getImageData(0,0,s.size,s.size).data,oldPx=old.getContext('2d').getImageData(0,0,s.size,s.size).data;
 const initialMax=a0.reduce((m,v,i)=>Math.max(m,Math.abs(v-oldPx[i])),0);assert(initialMax<=2,'static original changed');
 const bb=bounds(still.canvas);
 let unique=new Set(),samples=[],checks=[],maxChanged=0,maxDelta=0;const useBase=x=>x.pose.layers.filter(l=>s.base.includes(l.id));
 for(let tick=0;tick<s.duration;tick+=40){
  const q=render('static',tick),z=render('dynamic',tick);assert.equal(hash(q.canvas.toBuffer('image/png')),hash(staticBuf));assert.deepEqual(useBase(q),useBase(z));
  const a=z.canvas.getContext('2d').getImageData(0,0,s.size,s.size).data;let changed=0,delta=0;for(let i=0;i<a.length;i+=4){const d=Math.max(...[0,1,2,3].map(j=>Math.abs(a[i+j]-a0[i+j])));if(d>3)changed++;delta=Math.max(delta,d)}maxChanged=Math.max(maxChanged,changed);maxDelta=Math.max(maxDelta,delta);
  const buf=z.canvas.toBuffer('image/png');unique.add(hash(buf));samples.push(buf.toString('base64'));checks.push({tick,changed,delta});
 }
 assert(unique.size>20&&maxChanged>200&&maxDelta>20);
 for(const f of s.fx)for(const k of ['x','y','r','scaleX','scaleY','alpha']){const t=p.clips.dynamic.tracks[f.part+'.'+k];assert.equal(t[0][1],t.at(-1)[1])}
 fs.writeFileSync(previewDir+'/'+s.id+'-static.png',staticBuf);const mid=render('dynamic',Math.floor(s.duration/2));fs.writeFileSync(previewDir+'/'+s.id+'-dynamic.png',mid.canvas.toBuffer('image/png'));
 frames[s.id]={frames:samples,static:staticBuf.toString('base64'),fps:25,duration:s.duration,bounds:bb,size:s.size};
 report[s.id]={name:s.label,baseAtom:s.target,sceneAtom:s.target,clipStatic:'static',clipDynamic:'dynamic',originalStaticMaxChannelDiff:initialMax,baseTransformsEqual:true,frames:samples.length,unique:unique.size,maxChanged,maxDelta,bounds:bb,emitter:s.emitter||s.effectAnchor,localEffects:s.fx.map(f=>({layer:f.part,texture:f.texture})),review:r.metrics,checks,project:'projects/'+s.id};
 rows.push({factory:'scene',target:s.target,kind:'project',name:s.label+' · 精修v2',version:'ambient-v2',views:{down:'projects/'+s.id},feet:{down:[(bb[0]+bb[2])/2,(bb[1]+bb[3])/2]}});
 console.log(s.id,samples.length,unique.size,maxChanged,maxDelta,'bbox',bb);
}
fs.writeFileSync(root+'/studio.json',JSON.stringify(rows,null,2)+'\n');fs.writeFileSync(root+'/animation-report.json',JSON.stringify(report,null,2)+'\n');fs.writeFileSync(root+'/.frames.json',JSON.stringify(frames));
