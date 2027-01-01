import fs from'node:fs';import path from'node:path';import{fileURLToPath}from'node:url';import assert from'node:assert/strict';import{createHash}from'node:crypto';import{createCanvas,loadImage}from'@napi-rs/canvas';import{command,review,sample,draw}from'../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),meta=JSON.parse(fs.readFileSync(root+'/pack-report.json'));
const staticParts=async id=>{const file='source-refs/'+id+'-4x.png',i=await loadImage(path.join(root,file));return {id,path:file,pivot:[i.width/2,i.height/2],license:'Original Pixel Isekai atom'}};
const specs=[
 {id:'lamp',label:'蓝晶壁灯 · 微光呼吸',scene:'dot-blue-crystal-lamp',size:384,duration:3200,base:['core','frame'],fx:'glow',rows:[[192,192,0,1,.28],[192,192,0,1.06,.70],[192,192,0,1.03,.48],[192,192,0,1.08,.75],[192,192,0,1,.28]],behind:true},
 {id:'teal-lancet',label:'青晶尖拱窗 · 流光',scene:'dot-teal-lancet',size:256,duration:3600,base:['teal-lancet'],fx:'teal-caustic',rows:[[119,97,-12,44,0],[123,120,-5,64,.52],[137,148,13,67,.70],[136,161,8,48,.24],[119,97,-12,44,0]]},
 {id:'brass-oculus',label:'黄铜星轮圆窗 · 星芒',scene:'dot-brass-oculus',size:256,duration:3000,base:['brass-oculus'],fx:'star-glint',rows:[[123,121,0,50,.10],[128,122,22,96,.64],[131,130,40,81,.45],[128,128,70,58,.22],[123,121,0,50,.10]]},
 {id:'amber-lattice',label:'琥珀木格窗 · 暖光',scene:'dot-amber-lattice',size:256,duration:3200,base:['amber-lattice'],fx:'amber-reflection',rows:[[99,133,-10,54,.17],[114,128,-4,86,.48],[138,132,4,93,.62],[148,137,10,68,.28],[99,133,-10,54,.17]]},
 {id:'rose-twin-arch',label:'蔷薇双拱窗 · 花光',scene:'dot-rose-twin-arch',size:256,duration:4000,base:['rose-twin-arch'],fx:'rose-refraction',rows:[[102,118,-12,49,0],[105,132,-2,64,.58],[143,130,9,74,.62],[152,150,20,50,.30],[102,118,-12,49,0]]},
 {id:'book-sign',label:'书纹公会吊牌 · 铜边反光',scene:'dot-book-sign',size:256,duration:4200,base:['book-sign'],fx:'amber-reflection',rows:[[120,134,-14,38,0],[131,138,-5,51,.48],[142,147,8,54,.62],[145,155,16,38,0],[120,134,-14,38,0]]},
];
const hash=b=>createHash('sha256').update(b).digest('hex'),rows=[],report={},frames={};
for(const s of specs){
 const dir=path.join(root,'projects',s.id);fs.mkdirSync(path.dirname(dir),{recursive:true});assert(!fs.existsSync(dir));
 const baseParts=await Promise.all(s.base.map(staticParts));
 const effect=s.fx==='glow'?await staticParts('glow'):{id:s.fx,path:'textures/'+s.fx+'.png',pivot:meta[s.fx].pivot,license:'Original optional Pixel Isekai effect texture'};
 const parts=s.behind?[effect,...baseParts]:[...baseParts,effect],bones={root:[null,0,0]};for(const p of parts)bones[p.id]=['root',0,0];
 const times=[0,.25,.5,.75,1].map(t=>Math.round(t*s.duration));
 function keys(clip){
  const tracks={};for(const b of baseParts)for(const [prop,v] of Object.entries({x:s.size/2,y:s.size/2,r:0,scaleX:1,scaleY:1,alpha:1}))tracks[b.id+'.'+prop]=[[0,v,'linear'],[s.duration,v,'linear']];
  const max=s.fx==='glow'?1:Math.max(...meta[s.fx].size);
  for(const [i,k]of ['x','y','r','scaleX','scaleY','alpha'].entries())tracks[effect.id+'.'+k]=s.rows.map((v,j)=>[times[j],i===3||i===4?v[3]/max:i===5?(clip==='static'?0:v[4]):v[i],'smooth']);
  return tracks;
 }
 const input={template:'custom',fps:25,parts,rig:{size:[s.size,s.size],bones,layers:parts.map(p=>p.id)},clips:{static:{duration:s.duration,loop:true,events:[],tracks:keys('static')},dynamic:{duration:s.duration,loop:true,events:[],tracks:keys('dynamic')}}};
 const created=await command('new',{project:dir,root,input});assert(created.ok,JSON.stringify(created));const bind=await command('bind',{project:dir,base:1});assert(bind.ok,JSON.stringify(bind));
 const p=JSON.parse(fs.readFileSync(dir+'/project.json')),rv=review(p);assert.equal(rv.issues.length,0,JSON.stringify(rv.issues));
 const images=Object.fromEntries(await Promise.all(p.parts.map(async x=>[x.id,await loadImage(path.join(dir,x.texture))])));
 const render=(clip,t)=>{const canvas=createCanvas(s.size,s.size),ctx=canvas.getContext('2d'),pose=sample(p,clip,t);assert.equal(pose.errors.length,0);draw(ctx,p,images,pose);return {canvas,pose}}
 const stat=render('static',0),staticBuf=stat.canvas.toBuffer('image/png'),staticPx=stat.canvas.getContext('2d').getImageData(0,0,s.size,s.size).data;
 const unique=new Set(),preview=[],checks=[];let maxChanged=0,maxOpaqueDiff=0,maxOpaqueChannelDiff=0;
 for(let t=0;t<s.duration;t+=40){
  const a=render('static',t),b=render('dynamic',t);assert.equal(hash(a.canvas.toBuffer('image/png')),hash(staticBuf),'static changed');const baseLayers=x=>x.pose.layers.filter(l=>s.base.includes(l.id??l.part));assert.deepEqual(baseLayers(a),baseLayers(b));
  const px=b.canvas.getContext('2d').getImageData(0,0,s.size,s.size).data;let diff=0,opaqueDiff=0,opaqueDelta=0;
  for(let j=0;j<px.length;j+=4){if(px[j]!==staticPx[j]||px[j+1]!==staticPx[j+1]||px[j+2]!==staticPx[j+2]||px[j+3]!==staticPx[j+3]){diff++;if(staticPx[j+3]===255){opaqueDiff++;opaqueDelta=Math.max(opaqueDelta,...[0,1,2,3].map(k=>Math.abs(px[j+k]-staticPx[j+k])))}}}
  if(s.behind)assert(opaqueDelta<=2,JSON.stringify({id:s.id,t,opaqueDiff,opaqueDelta}));maxOpaqueChannelDiff=Math.max(maxOpaqueChannelDiff,opaqueDelta);maxChanged=Math.max(maxChanged,diff);maxOpaqueDiff=Math.max(maxOpaqueDiff,opaqueDiff);
  const small=createCanvas(192,192);small.getContext('2d').drawImage(b.canvas,0,0,192,192);const bytes=small.toBuffer('image/png');unique.add(hash(bytes));preview.push(bytes.toString('base64'));checks.push({t,changedPixels:diff});
 }
 assert(unique.size>10&&maxChanged>0);assert(maxOpaqueDiff<s.size*s.size*.06,'effect dominates base');
 const last=render('dynamic',s.duration-1);const distinctFrame=render('dynamic',Math.floor(s.duration/2));const endpointAlpha=p.clips.dynamic.tracks[effect.id+'.alpha'];assert.equal(endpointAlpha[0][1],endpointAlpha.at(-1)[1]);
 fs.mkdirSync(root+'/preview',{recursive:true});fs.writeFileSync(root+'/preview/'+s.id+'-static.png',staticBuf);fs.writeFileSync(root+'/preview/'+s.id+'-dynamic.png',distinctFrame.canvas.toBuffer('image/png'));
 const small=createCanvas(192,192);small.getContext('2d').drawImage(stat.canvas,0,0,192,192);
 frames[s.id]={frames:preview,static:small.toBuffer('image/png').toString('base64'),fps:25,duration:s.duration};
 report[s.id]={name:s.label,sceneAtom:s.scene,clips:['static','dynamic'],frames:preview.length,unique:unique.size,maxChanged,maxOpaqueDiff,maxOpaqueChannelDiff,review:rv.metrics,baseParts:s.base,optionalLayer:s.fx,checks,project:'projects/'+s.id};
 rows.push({factory:'scene',target:s.scene,kind:'project',name:s.label+' · 静态/动态候选',version:'ambient-v1',views:{down:'projects/'+s.id},feet:{down:[s.size/2,s.size/2]}});
 console.log(s.id,preview.length,unique.size,maxChanged,maxOpaqueDiff,maxOpaqueChannelDiff);
}
fs.writeFileSync(root+'/studio.json',JSON.stringify(rows,null,2)+'\n');
fs.writeFileSync(root+'/animation-report.json',JSON.stringify(report,null,2)+'\n');fs.writeFileSync(root+'/.frames.json',JSON.stringify(frames));
