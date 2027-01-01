import fs from'node:fs';import path from'node:path';import{fileURLToPath,pathToFileURL}from'node:url';import assert from'node:assert/strict';import{createCanvas,loadImage}from'@napi-rs/canvas';import{createHash}from'node:crypto';
const {command,review,sample,draw}=await import(pathToFileURL(process.env.MZ_SDK??path.resolve('../mz-animate/sdk/index.mjs')).href);
const r=path.dirname(fileURLToPath(import.meta.url)),manifest=JSON.parse(fs.readFileSync(r+'/asset-manifest.json')),rows=[],report={},frames={};
const sha=b=>createHash('sha256').update(b).digest('hex');
const params={
 // t in ms, relative x/y, rotation, scaleX/Y, opacity.  All are visual-only.
 'flame-impact':{
  core:[[0,0,0,-5,.12,.12,0],[40,0,0,-2,.63,.63,1],[80,0,0,0,1,1,.98],[160,0,0,2,1.10,1.08,.73],[280,0,0,4,1.18,1.15,.28],[400,0,0,6,1.23,1.21,.04],[480,0,0,6,1.23,1.21,0]],
  a:[[0,0,0,0,.15,.15,0],[40,11,-7,0,.19,.19,.25],[100,44,-28,0,.34,.34,1],[200,91,-51,6,.40,.40,.6],[320,130,-67,12,.31,.31,.11],[480,145,-71,16,.20,.20,0]],
  b:[[0,0,0,166,.14,.14,0],[70,-12,5,167,.17,.17,.1],[120,-45,26,171,.29,.29,.9],[230,-95,52,174,.34,.34,.43],[380,-131,78,180,.26,.26,0],[480,-131,78,180,.26,.26,0]],
  c:[[0,0,0,72,.1,.1,0],[80,3,9,72,.18,.18,.25],[150,16,43,76,.28,.28,.85],[290,30,94,84,.32,.32,.30],[480,40,120,90,.23,.23,0]]
 },
 'arcane-charge':{
  core:[[0,0,0,0,1.16,1.16,0],[130,0,0,22,1.03,1.03,.47],[300,0,0,65,.92,.92,.83],[520,0,0,118,.74,.74,1],[720,0,0,180,.54,.54,1],[860,0,0,245,.31,.31,.74],[960,0,0,295,.13,.13,0]],
  a:[[0,-70,-50,38,.25,.25,0],[160,-94,14,108,.34,.34,.68],[360,-38,78,173,.36,.36,.94],[550,56,43,257,.33,.33,.88],[760,39,-34,340,.22,.22,.64],[960,3,0,405,.14,.14,0]],
  b:[[0,70,45,220,.23,.23,0],[190,91,-20,293,.34,.34,.62],[390,20,-76,355,.34,.34,.89],[580,-55,-31,432,.29,.29,.84],[790,-28,32,512,.23,.23,.62],[960,0,0,560,.11,.11,0]],
  c:[[0,15,-100,128,.14,.14,0],[220,80,-50,180,.25,.25,.48],[420,63,28,255,.28,.28,.75],[610,-22,47,325,.25,.25,.6],[820,-12,-24,405,.17,.17,.35],[960,0,0,455,.1,.1,0]]
 },
 'frost-boundary':{
  core:[[0,0,0,0,.28,.28,0],[110,0,0,0,.58,.58,.53],[250,0,0,0,.98,.98,.91],[430,0,0,0,1.08,1.08,1],[680,0,0,0,1.08,1.08,.85],[920,0,0,0,1.10,1.10,.32],[1120,0,0,0,1.13,1.13,0]],
  a:[[0,-65,20,6,.12,.12,0],[230,-83,24,6,.19,.19,.16],[390,-95,9,-5,.26,.26,.82],[560,-107,-11,-15,.27,.27,.74],[840,-117,-31,-24,.26,.26,.14],[1120,-123,-34,-28,.19,.19,0]],
  b:[[0,56,-19,10,.12,.12,0],[300,76,-30,10,.16,.16,.20],[460,91,-42,15,.23,.23,.92],[660,110,-63,22,.28,.28,.69],[900,118,-79,28,.22,.22,.16],[1120,125,-82,30,.18,.18,0]],
  c:[[0,40,30,-18,.11,.11,0],[360,56,42,-18,.14,.14,.16],[550,73,47,-24,.24,.24,.74],[760,91,53,-31,.26,.26,.52],[1000,103,56,-39,.19,.19,0],[1120,103,56,-39,.19,.19,0]]
 },
 'legend-loot':{
  core:[[0,0,0,0,.94,.95,.79],[400,0,0,0,1.04,1.04,.96],[800,0,0,0,.98,.99,.86],[1200,0,0,0,1.06,1.04,.98],[1600,0,0,0,.94,.95,.79]],
  a:[[0,-14,-18,0,.12,.12,0],[180,-12,-37,4,.16,.16,.74],[430,-27,-72,14,.20,.20,.9],[720,-15,-115,24,.15,.15,.42],[950,-4,-148,33,.09,.09,0],[1600,-14,-18,0,.12,.12,0]],
  b:[[0,23,-73,30,.14,.14,.58],[330,12,-107,45,.13,.13,.38],[550,-4,-146,60,.08,.08,0],[680,18,-10,0,.07,.07,0],[890,27,-32,10,.15,.15,.86],[1230,36,-55,20,.19,.19,.78],[1600,23,-73,30,.14,.14,.58]],
  c:[[0,0,-8,0,.17,.17,.65],[400,0,-8,20,.21,.21,.97],[800,0,-8,45,.17,.17,.56],[1200,0,-8,20,.22,.22,.95],[1600,0,-8,0,.17,.17,.65]]
 }
};
function tracks(id,rows,anchor){return Object.fromEntries(['x','y','r','scaleX','scaleY','alpha'].map((k,i)=>[id+'.'+k,rows.map(f=>[f[0],i===0?anchor[0]+f[1]:i===1?anchor[1]+f[2]:f[i+1],'smooth'])]))}
const W=384,H=384;
for(const e of manifest.effects){
 const dir=r+'/projects/'+e.id,entry=manifest.items.find(x=>x.id===e.id),accent=manifest.items.find(x=>x.id===e.secondary),p=params[e.id];assert(!fs.existsSync(dir));
 const parts=[{id:'core',path:entry.texture,pivot:entry.pivot,license:'Original Pixel Isekai generated transparent fantasy effect'},...['a','b','c'].map(id=>({id,path:accent.texture,pivot:accent.pivot,license:'Original Pixel Isekai reusable generated accent texture'}))];
 const core=tracks('core',p.core,e.anchor),accents=Object.assign(...['a','b','c'].map(id=>tracks(id,p[id],e.anchor))),off=Object.assign(...['a','b','c'].map(id=>tracks(id,[[0,0,0,0,.1,.1,0],[e.duration,0,0,0,.1,.1,0]],e.anchor)));
 const layers=['core','a','b','c'];const bones=Object.fromEntries([['root',[null,0,0]],...layers.map(id=>[id,['root',0,0]])]);
 const input={template:'custom',fps:25,parts,rig:{size:[W,H],bones,layers},clips:{atom:{duration:e.duration,loop:e.loop,events:[],tracks:{...core,...off}},combination:{duration:e.duration,loop:e.loop,events:[],tracks:{...core,...accents}}}};
 const a=await command('new',{project:dir,root:r,input});assert(a.ok,JSON.stringify(a));assert((await command('bind',{project:dir,base:1})).ok);const proj=JSON.parse(fs.readFileSync(dir+'/project.json')),issues=review(proj).issues;
 assert(issues.every(x=>!e.loop&&x.code==='blank'&&(x.tick===0||x.tick===e.duration)),JSON.stringify([e.id,issues]));
 const img=Object.fromEntries(await Promise.all(proj.parts.map(async x=>[x.id,await loadImage(dir+'/'+x.texture)])));
 const groups={};frames[e.id]={};const count=Math.round(e.duration/40)+1;
 for(const clip of ['atom','combination']){
  const c=createCanvas(W,H),ctx=c.getContext('2d'),hashes=new Set(),png=[],coverage=[],bounds=[];
  for(let i=0;i<count;i++){
   const t=Math.round(i*e.duration/(count-1)),time=e.loop?t%e.duration:Math.min(t,e.duration-1),pose=sample(proj,clip,time);assert.equal(pose.errors.length,0);
   ctx.clearRect(0,0,W,H);draw(ctx,proj,img,pose);const px=ctx.getImageData(0,0,W,H).data;let pixels=0,x0=W,x1=-1,y0=H,y1=-1;
   for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(px[(y*W+x)*4+3]>20){pixels++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
   if(pixels){assert(x0>1&&y0>1&&x1<W-2&&y1<H-2,[e.id,clip,t,x0,y0,x1,y1])}
   const buf=c.toBuffer('image/png');hashes.add(sha(buf));png.push(buf.toString('base64'));coverage.push(pixels);bounds.push(pixels?[x0,y0,x1,y1]:null);
  }
  assert(hashes.size>=count*.75);assert(Math.max(...coverage)>150);
  if(e.loop){for(const [key,value]of Object.entries(proj.clips[clip].tracks))assert.equal(value[0][1],value.at(-1)[1],key+' loop track endpoints');assert.equal(png[0],png.at(-1),'native wrapped frame must match');assert(coverage[0]>100);}else{assert.equal(coverage[0],0);assert.equal(coverage.at(-1),0);}
  frames[e.id][clip]={count,duration:e.duration,images:png};groups[clip]={count,unique:hashes.size,coverage,bounds,endpoints:e.loop?'pixel-exact seamless loop':'transparent in/out'};
 }
 assert.notDeepEqual(frames[e.id].atom.images,frames[e.id].combination.images);
 // Explicitly verify anchor is constant in core position track, accents have differing trajectories.
 for(const key of ['x','y'])assert(new Set(proj.clips.atom.tracks['core.'+key].map(t=>t[1])).size===1);
 const traj=['a','b','c'].map(id=>JSON.stringify([proj.clips.combination.tracks[id+'.x'],proj.clips.combination.tracks[id+'.y']]));assert.equal(new Set(traj).size,3);
 report[e.id]={anchor:e.anchor,sourcePivot:entry.pivot,groups,issues,project:'projects/'+e.id+'/project.json',independentTracks:3,coreAnchorFixed:true};rows.push({factory:'skill',target:e.id,kind:'project',name:e.name+' · ARPG可复用视觉原子',version:'arpg-loot-v1',views:{down:'projects/'+e.id},feet:{down:e.anchor}});console.log(e.id,groups.atom.unique,groups.combination.unique);
}
fs.writeFileSync(r+'/studio.json',JSON.stringify(rows,null,2)+'\n');fs.writeFileSync(r+'/animation-report.json',JSON.stringify(report,null,2)+'\n');fs.writeFileSync(r+'/.frames.json',JSON.stringify(frames));
