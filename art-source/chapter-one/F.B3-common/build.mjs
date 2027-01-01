import {creatureSources} from '../../creatures/source.mjs';
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';import {runnerImport} from 'vite';import {createCanvas,loadImage} from '@napi-rs/canvas';
const scriptDir=path.dirname(fileURLToPath(import.meta.url)),dir=process.env.FB3_BATCH?path.join(path.dirname(scriptDir),process.env.FB3_BATCH):scriptDir,parent=path.dirname(dir),repo=creatureSources(),load=async p=>(await runnerImport(path.resolve(p),{configFile:false})).module,{paintCreature,sampleCreature}=await load('src/animation/skeletal/creature.ts'),{sampleRigKey}=await load('src/animation/skeletal/tracks.ts'),sha=b=>createHash('sha256').update(b).digest('hex');
const defs={
 slime:['F.B2/slime.json',null, '史莱姆','gel'],
 forest_wolf:['F.B2/wolf/candidate.json','F.B2/wolf/extended-rig.png','森林灰狼','head'],
 bristle_boar:['F.B2/boar/candidate.json','F.B2/boar/extended-rig.png','棘背野猪','head'],
 goblin:['F.B2/goblin/candidate.json','F.B2/goblin/extended-rig.png','哥布林','head'],
 cave_bat:['F.B2/bat/candidate.json','F.B2/bat/extended-rig.png','洞穴蝙蝠','head','F.B1/death.json'],
 paper_crane:['F.B2/crane/candidate.json','F.B2/crane/extended-rig.png','纸鹤','neck'],
 cave_scorpion:['F.B1/scorpion/candidate.json','F.B1/scorpion/extended-rig.png','洞穴蝎','head']
};
const ecosystem={shell_beetle:['甲壳虫','head'],marsh_crab:['沼泽蟹','shell'],reed_serpent:['水蛇','head'],spore_mushroom:['孢子菇','cap'],thorn_vine:['藤兽','head'],lantern_wisp:['提灯幽灵','hood'],joint_puppet:['关节木偶','head']};for(const [id,[title,center]] of Object.entries(ecosystem))defs[id]=['F.B3-ecosystem/'+id+'/direction-source.json','F.B3-ecosystem/'+id+'/atlas.png',title,center];
const elites={rift_claw_wolf:['裂爪灰狼','head'],bandit_leader:['山贼头目','head'],forest_giant_goblin:['森林巨哥布林','head'],valley_guard:['残线守卫','head']};for(const [id,[title,center]]of Object.entries(elites))defs[id]=['F.B3-elite/'+id+'/direction-source.json','F.B3-elite/'+id+'/atlas.png',title,center];
const studio={ruin_acolyte:['石侍','core'],brush_imp:['笔妖','head'],thread_soldier:['缝线卫兵','head'],chroma_leech:['猎色水蛭','head'],broken_mask:['破碎面具','center'],ink_moth:['墨蛾','head'],hourglass:['倒悬沙漏','axis'],eraser:['消字怪','core']};for(const [id,[title,center]]of Object.entries(studio))defs[id]=['F.B3-studio/'+id+'/direction-source.json','F.B3-studio/'+id+'/atlas.png',title,center];
const args=process.argv.slice(2),ids=args.filter(k=>k in defs),dirs=['down','se','right','ne','up','nw','left','sw'],card=['down','right','up'],dpose=(d,clip,frame)=>({clip,frame,dir:d==='se'||d==='ne'?'right':d==='sw'||d==='nw'?'left':d,diagonal:d==='se'||d==='sw'?'se':d==='ne'||d==='nw'?'ne':undefined});
const targetClip=id=>id in elites?'elite_windup':['slime','goblin','eraser'].includes(id)?'attack':'windup';
const tweaks={
 slime:{core:{y:1.6,angle:4},cap:{y:1.9},wallL:{x:-.8,y:.6,angle:8},wallR:{x:.8,y:.6,angle:-8},shine:{y:.6}},
 forest_wolf:{head:{y:.85,angle:12},earL:{angle:-12},earR:{angle:11},tailBase:{angle:-14},tailTip:{angle:-8}},
 bristle_boar:{head:{y:1.8,angle:22},spineFront:{angle:15},spineMid:{angle:7},spineRear:{angle:-5}},
 goblin:{head:{angle:6},RUpper:{angle:18},RFore:{angle:10},blade:{angle:4},LUpper:{angle:-7}},
 cave_bat:{body:{y:-1.7},lwing:{angle:24},rwing:{angle:-24},ltip:{angle:19},rtip:{angle:-19},head:{y:.55}},
 paper_crane:{body:{y:-1.2,angle:-5},neck:{angle:15},wingL:{angle:24},wingR:{angle:-24},tipL:{angle:12},tipR:{angle:-12},tail:{angle:-12}},
 cave_scorpion:{tail:{angle:-15},sting:{angle:-19},lclaw:{angle:12},rclaw:{angle:-12},head:{y:.35}},
 shell_beetle:{elytraL:{angle:5,x:.2},elytraR:{angle:-5,x:-.2},head:{y:.45,angle:8},horn:{angle:8},antL:{angle:-11},antR:{angle:11}},
 marsh_crab:{clawLU:{angle:-22},clawRU:{angle:22},clawLW:{angle:-12},clawRW:{angle:12},clawLJ:{angle:-12},clawRJ:{angle:12}},
 reed_serpent:{neck:{angle:-14,y:.8},head:{angle:8,y:.5},crown:{angle:-8}},
 spore_mushroom:{face:{y:.25},cap:{y:1.1,angle:-4},pouchL:{angle:-16},pouchR:{angle:16},rim:{y:.3}},
 thorn_vine:{head:{angle:5,y:.4},armLMid:{angle:-17},armRMid:{angle:17},armLTip:{angle:-11},armRTip:{angle:11},bud:{angle:10}},
 lantern_wisp:{hood:{angle:-6},nearArm:{angle:-14},handle:{angle:10},lamp:{angle:5},ribbon:{angle:13}},
 joint_puppet:{head:{angle:-8},shoulderL:{angle:-12},shoulderR:{angle:12},upperL:{angle:-12},upperR:{angle:14},foreL:{angle:-10},foreR:{angle:10},cord:{angle:14}},
 rift_claw_wolf:{head:{y:.85,angle:12},earL:{angle:-10},earR:{angle:8},tailBase:{angle:18},tailTip:{angle:8}},
 bandit_leader:{head:{angle:-7},RUpper:{angle:-20},RFore:{angle:-13},scarf:{angle:19},bandana:{angle:4}},
 forest_giant_goblin:{chest:{angle:-8},head:{angle:7,y:-.45},moss:{angle:7}},
 valley_guard:{head:{angle:-5},RUpper:{angle:15},RFore:{angle:-21},cord:{angle:12},shoulderPad:{angle:-3}},
 ruin_acolyte:{core:{angle:9,y:-.5},collar:{angle:-5},satL:{x:-.3,y:-.4,angle:-12},satR:{x:.3,y:-.4,angle:12}},
 brush_imp:{head:{angle:-5},armR:{angle:-25},handR:{angle:-5},armL:{angle:8}},
 thread_soldier:{head:{angle:-6},armR:{angle:-24},gloveR:{angle:-7},armL:{angle:9},thread:{angle:-9}},
 chroma_leech:{neck:{angle:-13,y:.45},head:{angle:8,y:.4},tail:{angle:-13}},
 broken_mask:{center:{y:-.5},plateL:{x:-1.0,angle:-14},plateR:{x:1.0,angle:14},jaw:{y:.4}},
 ink_moth:{wingL:{angle:16},wingR:{angle:-16},hindL:{angle:10},hindR:{angle:-10},antennaL:{angle:-10},antennaR:{angle:10},head:{angle:-5}},
 hourglass:{axis:{angle:10},swivel:{angle:-5}},
 eraser:{upper:{y:.55,angle:7},left:{angle:-11},right:{angle:11},rift:{angle:8}}
};
function add(q,t){return {x:q.x+(t.x??0),y:q.y+(t.y??0),angle:q.angle+(t.angle??0)}}
function change(id,b,v,f,n){const e=tweaks[id][b];if(!e)return {};const u=(f===0||f===n-1)?0:Math.sin(Math.PI*f/(n-1))**1.15,lat=v==='right'?1:.55;return {x:(e.x??0)*u,y:(e.y??0)*u,angle:(e.angle??0)*u*(id==='forest_wolf'||id==='bristle_boar'?lat:1)}}
const alt=(id,c,b,f,v)=>add(sampleRigKey(c,b,f,v),c.id===targetClip(id)?change(id,b,v,f,c.frames):{});
const lerp=(r,a,t)=>({x:r.x*(1-t)+a.x*t,y:r.y*(1-t)+a.y*t,angle:r.angle+((((a.angle-r.angle)+540)%360)-180)*t});
for(const id of (ids.length?ids:Object.keys(defs).filter(id=>process.env.FB3_BATCH==='F.B3-studio'?id in studio:process.env.FB3_BATCH==='F.B3-elite'?id in elites:process.env.FB3_BATCH==='F.B3-ecosystem'?id in ecosystem:!(id in ecosystem)&&!(id in elites)&&!(id in studio)))){
 const [prevCfg,prevPng,title,center,extraCfg]=defs[id],p=path.join(dir,id),a=repo[id],orig=a.rig,origFile='art-source/creatures/'+a.file,cfg=JSON.parse(fs.readFileSync(path.join(parent,prevCfg))),more=extraCfg?JSON.parse(fs.readFileSync(path.join(parent,extraCfg))).clips:[],newFile=prevPng?path.join(parent,prevPng):origFile;
 fs.mkdirSync(p,{recursive:true});assert.equal(sha(fs.readFileSync(origFile)),a.hash);const image=await loadImage(newFile),oldImage=await loadImage(origFile),old={kind:id,rig:orig,image:oldImage};
 if(prevPng){if(path.resolve(newFile)!==path.resolve(p,'atlas.png'))fs.copyFileSync(newFile,path.join(p,'atlas.png'));assert.equal(sha(fs.readFileSync(path.join(p,'atlas.png'))),sha(fs.readFileSync(newFile)));}
 const origClips=orig.clips.map(c=>{
  const keys=c.keys.filter(k=>c.id!==targetClip(id)||!k.view).map(k=>({...k})),bones=orig.views.right.map(b=>b.id);
  if(c.id===targetClip(id))for(const v of card)for(const b of bones){if(b==='root')continue;for(let f=0;f<c.frames;f++)keys.push({bone:b,view:v,frame:f,...alt(id,c,b,f,v)});}
  for(const v of ['se','ne','sw','nw'])for(const b of bones){if(b==='root')continue;const west=v.endsWith('w'),back=v==='ne'||v==='nw';for(let f=0;f<c.frames;f++){const l=lerp(alt(id,c,b,f,'right'),alt(id,c,b,f,back?'up':'down'),.32),s=sampleRigKey(c,b,f);keys.push({bone:b,frame:f,view:v,...(west?{x:-l.x-2*s.x,y:l.y,angle:-l.angle-2*s.angle}:l)});}}
  return {...c,keys};
 });
 // Earlier authored life and two death tracks remain byte-identical.
 const clips=[...origClips,...cfg.clips,...more],views=id==='cave_scorpion'?{se:cfg.views.se,ne:cfg.views.ne}:cfg.views,config={...(cfg.parts?{parts:cfg.parts}:{}),density:orig.density,views,clips},rig={...orig,...config,views:{...orig.views,...views}},skin={kind:id,rig,image};
 assert.equal(new Set(clips.map(c=>c.id)).size,clips.length);
 const W=224,H=184,X=112,Y=id==='cave_scorpion'||id in studio?125:145,S=['cave_scorpion','forest_giant_goblin'].includes(id)||id in studio?3.0:3.6,cv=createCanvas(W,H),ctx=cv.getContext('2d'),render=(s,d,n,f)=>{ctx.clearRect(0,0,W,H);paintCreature(ctx,s,dpose(d,n,f),X,Y,S);return cv.toBuffer('image/png')};
 const selected=['idle',targetClip(id),...['windup','attack','hurt'].filter(x=>x!==targetClip(id)),...orig.clips.filter(c=>!['idle','windup','attack','hurt','walk','run','death',targetClip(id)].includes(c.id)).map(c=>c.id)];
 const cvp=createCanvas(8*144,selected.length*132),c= cvp.getContext('2d'); c.fillStyle='#1e3240';c.fillRect(0,0,cvp.width,cvp.height);c.font='13px sans-serif';c.fillStyle='#f2f7ef';for(const [i,n]of selected.entries()){const clip=clips.find(c=>c.id===n);for(const [j,d]of dirs.entries()){paintCreature(c,skin,dpose(d,n,Math.floor((clip.frames-1)/2)),j*144+72,i*132+(['cave_bat','forest_giant_goblin'].includes(id)?124:108),['cave_bat','forest_giant_goblin'].includes(id)?2.7:3.3);c.fillText(n+' '+d,j*144+5,i*132+14);}}
 fs.writeFileSync(path.join(p,'native-preview.png'),cvp.toBuffer('image/png'));
 if(args.includes('--preview')){console.log(id,'preview');continue}
 const comp=createCanvas(5*176,2*152),cp=comp.getContext('2d');cp.fillStyle='#233746';cp.fillRect(0,0,comp.width,comp.height);cp.font='13px sans-serif';cp.fillStyle='#e9f7ef';for(const [i,r]of [old,skin].entries())for(const [j,t]of [0,.25,.5,.75,1].entries()){const f=Math.round((orig.clips.find(c=>c.id===targetClip(id)).frames-1)*t);paintCreature(cp,r,dpose('right',targetClip(id),f),j*176+88,i*152+125,['cave_bat','forest_giant_goblin'].includes(id)?2.9:4.3);cp.fillText((i?'NEW':'OLD')+' '+targetClip(id)+' f'+f,j*176+5,i*152+14);}
 fs.writeFileSync(path.join(p,'native-comparison.png'),comp.toBuffer('image/png'));if(args.includes('--comparison-only'))continue;
 let originalPixels={untouched:0,changed:0,targetEndpoints:0,targetEndpointMismatches:0},root=0,foot=0,anchor=0,samples=0;
 let takes={},data={};
 for(const d of dirs){takes[d]={};data[d]={};for(const clip of clips){
  const list=[],unique=new Set(),bb=[W,H,0,0],oldClip=orig.clips.find(c=>c.id===clip.id),cardinal=['down','right','up','left'].includes(d),modified=clip.id===targetClip(id),mids=[];
  for(let f=0;f<clip.frames;f++){
   const pose=dpose(d,clip.id,f),nodes=Object.fromEntries(sampleCreature(rig,pose).map(x=>[x.bone.id,x]));assert(Object.values(nodes).every(n=>[n.x,n.y,n.rotation].every(Number.isFinite)));root=Math.max(root,Math.hypot(nodes.root.x,nodes.root.y));
   const png=render(skin,d,clip.id,f),raw=ctx.getImageData(0,0,W,H).data;for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(raw[(y*W+x)*4+3]>1){bb[0]=Math.min(bb[0],x);bb[1]=Math.min(bb[1],y);bb[2]=Math.max(bb[2],x+1);bb[3]=Math.max(bb[3],y+1);}
   list.push(png.toString('base64'));unique.add(sha(png));
   if(cardinal&&oldClip){if(!modified){originalPixels.untouched++;if(!render(old,d,clip.id,f).equals(png))originalPixels.changed++;}
    else {const n=Object.fromEntries(sampleCreature(orig,pose).map(x=>[x.bone.id,x]));for(const k of ['skirt','FLL','FRL','HLL','HRL','LBoot','RBoot','l0','l1','l2','l3','r0','r1','r2','r3','L0U','L0L','L1U','L1L','L2U','L2L','L3U','L3L','R0U','R0L','R1U','R1L','R2U','R2L','R3U','R3L','footL','footR','legL','legR','rootL','rootR','thighL','thighR','shinL','shinR'].filter(k=>n[k]&&nodes[k]))foot=Math.max(foot,Math.hypot(n[k].x-nodes[k].x,n[k].y-nodes[k].y));if(nodes.brush&&nodes.handR)anchor=Math.max(anchor,Math.abs(Math.hypot(nodes.brush.x-nodes.handR.x,nodes.brush.y-nodes.handR.y)-Math.hypot(n.brush.x-n.handR.x,n.brush.y-n.handR.y)));if(nodes.shield&&nodes.gloveR)anchor=Math.max(anchor,Math.abs(Math.hypot(nodes.shield.x-nodes.gloveR.x,nodes.shield.y-nodes.gloveR.y)-Math.hypot(n.shield.x-n.gloveR.x,n.shield.y-n.gloveR.y)));if(nodes.hammer&&nodes.LHand&&nodes.RHand)for(const c of ['LHand','RHand'])anchor=Math.max(anchor,Math.abs(Math.hypot(nodes.hammer.x-nodes[c].x,nodes.hammer.y-nodes[c].y)-Math.hypot(n.hammer.x-n[c].x,n.hammer.y-n[c].y)));if(nodes.lamp&&nodes.handle&&nodes.hand)for(const [p,c]of [['hand','handle'],['handle','lamp']])anchor=Math.max(anchor,Math.abs(Math.hypot(nodes[p].x-nodes[c].x,nodes[p].y-nodes[c].y)-Math.hypot(n[p].x-n[c].x,n[p].y-n[c].y)));if(nodes.blade)anchor=Math.max(anchor,Math.abs(Math.hypot(nodes.blade.x-nodes.RHand.x,nodes.blade.y-nodes.RHand.y)-Math.hypot(n.blade.x-n.RHand.x,n.blade.y-n.RHand.y)));if(f===0||f===clip.frames-1){originalPixels.targetEndpoints++;if(!render(old,d,clip.id,f).equals(png))originalPixels.targetEndpointMismatches++;}}
   }
   if(f===Math.floor((clip.frames-1)/2))mids.push([nodes[center].x,nodes[center].y,nodes[center].rotation]);
  }
  assert(unique.size>=3,[id,d,clip.id,unique.size]);assert(bb[0]>0&&bb[1]>0&&bb[2]<W&&bb[3]<H,[id,d,clip.id,bb]);takes[d][clip.id]={frames:clip.frames,fps:clip.fps,unique:unique.size,mid:sha(Buffer.from(list[Math.floor((list.length-1)/2)],'base64')),bbox:bb,center:mids[0]};data[d][clip.id]={frames:list,count:list.length,fps:clip.fps};
  for(let f=0;f<clip.frames;f+=.25){samples++;const n=sampleCreature(rig,dpose(d,clip.id,f));assert(n.every(x=>[x.x,x.y,x.rotation].every(Number.isFinite)));assert(Math.hypot(n.find(b=>b.bone.id==='root').x,n.find(b=>b.bone.id==='root').y)<1e-8);}
 }}
 assert(root<1e-8&&foot<1e-8&&anchor<1e-8,[id,root,foot,anchor]);assert.equal(originalPixels.changed,0);assert.equal(originalPixels.targetEndpointMismatches,0);
 for(const c of clips){assert.equal(new Set(dirs.map(d=>takes[d][c.id].mid)).size,8,[id,c.id]);if(orig.clips.some(a=>a.id===c.id)){const o=orig.clips.find(a=>a.id===c.id);assert.deepEqual([c.frames,c.fps,c.loop],[o.frames,o.fps,o.loop]);}}
 const priorClips=[...cfg.clips,...more].map(c=>({id:c.id,sha:sha(JSON.stringify(c))}));assert.deepEqual(clips.slice(orig.clips.length).map(c=>({id:c.id,sha:sha(JSON.stringify(c))})),priorClips);
 const frameCount=Object.values(takes).flatMap(Object.values).reduce((s,v)=>s+v.frames,0);
 fs.writeFileSync(path.join(p,'candidate.json'),JSON.stringify(config,null,2)+'\n');fs.writeFileSync(path.join(p,'.frames.json'),JSON.stringify(data));fs.writeFileSync(path.join(p,'report.json'),JSON.stringify({base:'044b3a342ed512b6daf0f3629c3009b348b70e58',kind:id,title,source:origFile,texture:prevPng,textureSHA:sha(fs.readFileSync(newFile)),reuseConfig:prevCfg,extra:extraCfg??null,priorClips,frameCount,samples,root,foot,anchor,originalPixels,takes,changed:[targetClip(id)],scope:'Reused F.B1/F.B2 authentic diagonal textures and views. Original cardinal motions exact except named visual cue envelope, ordinary instant-contact slime/goblin retain frame0, same original clock and prior tracks.'},null,2)+'\n');console.log(id,'PASS',frameCount,samples,originalPixels,root,foot,anchor);
}
