import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {createCanvas,loadImage} from '@napi-rs/canvas';import {runnerImport} from 'vite';import {command,review,sample,draw} from '../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),source=path.join(root,'source/parts'),meta=JSON.parse(fs.readFileSync(path.join(root,'parts-receipt.json'))),project=path.join(root,'camps'),load=async p=>(await runnerImport(path.resolve(p),{configFile:false})).module,{drawPoiSprite}=await load('src/world/generation/discoveries.ts'),{wildernessCampPoiArt}=await load('src/world/generation/camp-poi-art.ts'),{POI_BY_ID}=await load('src/data/maps/discoveries.ts'),{createWorldQuery}=await load('src/world/generation/layout.ts'),{tileToWorld}=await load('src/world/generation/tiles.ts');
const raw=JSON.parse(fs.readFileSync('public/assets/ai/env/env.json')),world=createWorldQuery('full'),env={hdScale:3,props:{}};for(const id of ['bandit-life-river-bivouac','bandit-life-creek-bivouac','bandit-life-bandit-bivouac','bandit-life-dark-hearth']){env.props[id]=[];for(const item of raw.props[id])env.props[id].push({...item,img:await loadImage('public/assets/ai/env/'+item.file)})}
const ids=['camp_north','camp_west','camp_bandit','camp_south'],W=180,H=150,px=28,py=40,scale=3,size=[2*W,2*H],duration=2880,ticks=Array.from({length:145},(_,i)=>i*20),parts=[],bones={root:[null,size[0]/2,size[1]]},tracks={old:{},warm:{},embers:{},cold:{},refined:{}},coverage=[],cells=[];
const oldFull=createCanvas(...size),baseFull=createCanvas(...size),oldCtx=oldFull.getContext('2d'),baseCtx=baseFull.getContext('2d');oldCtx.imageSmoothingEnabled=baseCtx.imageSmoothingEnabled=false;
function add(id,file,at,pivot,license){bones[id]=['root',...at];parts.push({id,path:file,pivot,license})}
function values(id,field,fn,group){tracks[group][id+'.'+field]=ticks.map(t=>[t,fn(t)])}
function nativeCamp(id,skipFire){const cv=createCanvas(W,H),ctx=cv.getContext('2d');ctx.scale(3,3);ctx.imageSmoothingEnabled=false;let skipped=0;
 const p=skipFire?new Proxy(ctx,{get(o,k){if(k==='fillRect')return (x,y,w,h)=>{if((x===px+1&&y===py-18&&w===14&&h===14)||(x===px+5&&w===6&&h===7)||(x===px+7&&w===2&&h===4)){skipped++;return;}return o.fillRect(x,y,w,h)};const v=o[k];return typeof v==='function'?v.bind(o):v},set(o,k,v){o[k]=v;return true}}):ctx;
 const art=wildernessCampPoiArt(env,id);drawPoiSprite(p,'camp',px,py,false,0,art);if(skipFire)assert.equal(skipped,3,id);return {cv,material:!!art,hearth:!!art?.hearth,skipped};
}
for(const [i,id] of ids.entries()){
 const [ox,oy]=[(i%2)*W,Math.floor(i/2)*H],a=POI_BY_ID[id];assert(a?.kind==='camp');const og=nativeCamp(id,false),base=nativeCamp(id,true);oldCtx.drawImage(og.cv,ox,oy);baseCtx.drawImage(base.cv,ox,oy);
 const oldId=id+'_old',baseId=id+'_base';fs.writeFileSync(path.join(source,oldId+'.png'),og.cv.toBuffer('image/png'));fs.writeFileSync(path.join(source,baseId+'.png'),base.cv.toBuffer('image/png'));
 add(oldId,oldId+'.png',[ox,oy],[0,0],'Original native game camp painting');add(baseId,baseId+'.png',[ox,oy],[0,0],'Original camp painting without only its three legacy geometric flame rects');
 for(const g of Object.keys(tracks)){values(oldId,'alpha',()=>g==='old'?1:0,g);values(baseId,'alpha',()=>g==='old'||(g==='refined'&&id==='camp_north')?0:1,g)}
 if(id==='camp_north'){
  const alt=createCanvas(W,H),c=alt.getContext('2d');c.imageSmoothingEnabled=false;c.drawImage(base.cv,0,0);
  const tent=env.props['bandit-life-river-bivouac'][0].img,hearth=env.props['bandit-life-dark-hearth'][0].img;
  // Fit reused original tent and hearth into the exact old fallback boxes;
  // no expanded footprint or a new doorway. Keep original common drop shadow.
  const tx=(px-22)*3,ty=(py-30)*3,tw=18*3,th=30*3; c.clearRect(tx,ty,tw,th);
  const ts=Math.min(tw/tent.width,th/tent.height),nw=Math.round(tent.width*ts),nh=Math.round(tent.height*ts);c.drawImage(tent,tx+(tw-nw)/2,ty+th-nh,nw,nh);
  const hx=(px+2)*3,hy=(py-5)*3,hw=12*3,hh=5*3;c.clearRect(hx,hy,hw,hh);
  const hs=Math.min(hw/hearth.width,hh/hearth.height),ww=Math.round(hearth.width*hs),h0=Math.round(hearth.height*hs);c.drawImage(hearth,hx+(hw-ww)/2,hy+hh-h0,ww,h0);
  const altId='camp_north_reused_material';fs.writeFileSync(path.join(source,altId+'.png'),alt.toBuffer('image/png'));add(altId,altId+'.png',[ox,oy],[0,0],'Original river tent and dark hearth reused within exact old northern fallback boxes');
  for(const g of Object.keys(tracks))values(altId,'alpha',()=>g==='refined'?1:0,g);
 }
 const fire=[ox+(px+8)*3,oy+(py-4)*3],region=[ox+(px-1)*3,oy+(py-35)*3,ox+(px+23)*3,oy+(py-1)*3];cells.push({id,fire,region,ox,oy});
 coverage.push({id,point:[a.tx,a.tz],surface:world.surfaceAt(a.tx,a.tz),originalCollision:world.circleBlocked(tileToWorld(a.tx),tileToWorld(a.tz),5),material:og.material,hearth:og.hearth,existingReward:a.oneTimeReward,heal:a.heal,cooldownHours:a.cooldownHours,visualOnly:true});
 const period=480,seq=[0,1,3,4,2,5,4,1],phase=i*40;
 for(const f of meta.parts.filter(x=>x.id.startsWith('flame'))){const fid=id+'_'+f.id,num=+f.id.slice(5);add(fid,f.id+'.png',fire,f.pivot,'New original flame texture');
  for(const g of Object.keys(tracks)){
   const alpha=t=>{if(g==='old'||g==='cold')return 0;const q=((t+phase)%period)/period*seq.length,j=Math.floor(q),u=q-j,a=seq[j],b=seq[(j+1)%seq.length];if(g==='embers'){const n=j%2,nn=(j+1)%2;return (num===n?(1-u):0)+(num===nn?u:0)}return (num===a?1-u:0)+(num===b?u:0)};
   values(fid,'alpha',alpha,g);values(fid,'scaleX',()=>g==='embers'?.68:1,g);values(fid,'scaleY',()=>g==='embers'?.56:1,g);
  }
 }
 for(const [s,f] of meta.parts.filter(x=>x.id.startsWith('smoke')).entries()){
  const sid=id+'_'+f.id,at=[fire[0],fire[1]-20];add(sid,f.id+'.png',at,f.pivot,'New original ash-colored smoke texture');
  for(const g of Object.keys(tracks)){
   const u=t=>((t/duration+s/3+i*.07)%1),amp=g==='warm'||g==='refined'?.29:g==='embers'?.13:0;
   values(sid,'alpha',t=>amp*Math.sin(u(t)*Math.PI)**1.25,g);values(sid,'x',t=>12*u(t)+4*Math.sin(u(t)*Math.PI*2),g);
   values(sid,'y',t=>-42*u(t),g);values(sid,'scaleX',t=>.67+u(t)*.48,g);values(sid,'scaleY',t=>.67+u(t)*.48,g);values(sid,'r',t=>5*Math.sin(u(t)*Math.PI*2),g);
  }
 }
}
const input={template:'custom',fps:25,parts,rig:{size,bones,layers:parts.map(p=>p.id)},clips:{camp_original:{duration,loop:true,tracks:tracks.old,events:[]},camp_warm:{duration,loop:true,tracks:tracks.warm,events:[]},camp_embers:{duration,loop:true,tracks:tracks.embers,events:[]},camp_cold:{duration,loop:true,tracks:tracks.cold,events:[]},camp_north_refined:{duration,loop:true,tracks:tracks.refined,events:[]}}};
if(!process.argv.includes('--render-only')){const made=await command('new',{project,root:source,input});if(!made.ok)throw Error(JSON.stringify(made));const bound=await command('bind',{project,base:1});if(!bound.ok)throw Error(JSON.stringify(bound))}
const p=JSON.parse(fs.readFileSync(path.join(project,'project.json'))),images=Object.fromEntries(await Promise.all(p.parts.map(async q=>[q.id,await loadImage(path.join(project,q.texture))]))),sdk=review(p,images,createCanvas);if(sdk.issues.length)throw Error(JSON.stringify(sdk));
const cv=createCanvas(...size),ctx=cv.getContext('2d'),frames={},proof={},oldImage=oldCtx.getImageData(0,0,...size).data,baseImage=baseCtx.getImageData(0,0,...size).data;const sha=x=>createHash('sha256').update(x).digest('hex');let outside=0,northOutside=0,oldMismatch=0,coldMismatch=0,maxFireDrift=0,maxSmoke=0,coldLeak=0;const inside=(x,y)=>cells.some(c=>x>=c.region[0]&&x<c.region[2]&&y>=c.region[1]&&y<c.region[3]);
for(const [id,c] of Object.entries(p.clips)){const list=[],unique=new Set();
 for(let t=0;t<c.duration;t+=40){const q=sample(p,id,t),layer=(id)=>q.layers.find(l=>l.id===id)?.color[3]??0;for(const cell of cells){let sum=0;for(const f of meta.parts){const fId=cell.id+'_'+f.id;if(f.id.startsWith('flame')){maxFireDrift=Math.max(maxFireDrift,Math.hypot(q.bones[fId][0]-cell.fire[0],q.bones[fId][1]-cell.fire[1]));sum+=layer(fId)}else{maxSmoke=Math.max(maxSmoke,layer(fId));if(id==='camp_cold'||id==='camp_original')coldLeak=Math.max(coldLeak,layer(fId))}}
   if(id==='camp_warm'||id==='camp_embers'||id==='camp_north_refined')assert(Math.abs(sum-1)<.001);else assert.equal(sum,0);
  }
  ctx.clearRect(0,0,...size);ctx.imageSmoothingEnabled=false;draw(ctx,p,images,q);const pix=ctx.getImageData(0,0,...size).data;
  for(let y=0;y<size[1];y++)for(let x=0;x<size[0];x++){const k=(y*size[0]+x)*4,oldDiff=[0,1,2,3].some(j=>pix[k+j]!==oldImage[k+j]);if(oldDiff&&!inside(x,y)){const northBox=x>=(px-22)*3&&x<(px-4)*3&&y>=(py-30)*3&&y<py*3||x>=(px+2)*3&&x<(px+14)*3&&y>=(py-5)*3&&y<py*3;if(id==='camp_north_refined'){if(!northBox)northOutside++;}else outside++;}if(oldDiff&&id==='camp_original')oldMismatch++;if(id==='camp_cold'&&[0,1,2,3].some(j=>pix[k+j]!==baseImage[k+j]))coldMismatch++}
  const png=cv.toBuffer('image/png');unique.add(sha(png));list.push(png.toString('base64'));
 }
 frames[id]={frames:list,duration:c.duration,fps:25};proof[id]={frames:list.length,unique:unique.size};
}
assert.equal(outside,0);assert.equal(northOutside,0);assert.equal(oldMismatch,0);assert.equal(coldMismatch,0);assert.equal(maxFireDrift,0);assert.equal(coldLeak,0);assert(maxSmoke<=.3);assert(proof.camp_original.unique===1&&proof.camp_cold.unique===1&&proof.camp_warm.unique>50&&proof.camp_embers.unique>40&&proof.camp_north_refined.unique>50);
fs.writeFileSync(path.join(root,'.frames.json'),JSON.stringify(frames));fs.writeFileSync(path.join(root,'coverage.json'),JSON.stringify({base:'044b3a342ed512b6daf0f3629c3009b348b70e58',coverage,cells,scope:'Existing four camp POI and actual native camp art; unchanged map/collision/interaction/timing/rewards, no new lighting. Material presets independent; no runtime state binding.'},null,2)+'\n');fs.writeFileSync(path.join(root,'report.json'),JSON.stringify({base:'044b3a342ed512b6daf0f3629c3009b348b70e58',sdk:sdk.metrics,proof,outside,northOutside,oldMismatch,coldMismatch,maxFireDrift,maxSmoke,coldLeak},null,2)+'\n');console.log('E7 actual camp',proof,{outside,northOutside,oldMismatch,coldMismatch,maxFireDrift,maxSmoke,coldLeak})
