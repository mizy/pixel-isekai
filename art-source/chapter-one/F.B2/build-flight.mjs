import {creatureSources} from '../../creatures/source.mjs';
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import {runnerImport} from 'vite';import {createCanvas,loadImage} from '@napi-rs/canvas';import assert from 'node:assert/strict';
const root=path.dirname(fileURLToPath(import.meta.url)),load=async p=>(await runnerImport(path.resolve(p),{configFile:false})).module,{sampleCreature,paintCreature,creaturePose}=await load('src/animation/skeletal/creature.ts'),registry=creatureSources(),sha=b=>createHash('sha256').update(b).digest('hex'),dirs=['down','se','right','ne','up','nw','left','sw'],canonical=['down','right','up','se','ne','sw','nw'],rad=d=>d*Math.PI/180;
const pose=(dir,clip,frame)=>({dir:dir==='se'||dir==='ne'?'right':dir==='sw'||dir==='nw'?'left':dir,...(['se','ne','sw','nw'].includes(dir)?{diagonal:dir==='sw'?'se':dir==='nw'?'ne':dir}:{}),clip,frame});
function render(skin,dir,clip,f){const cv=createCanvas(176,140),ctx=cv.getContext('2d');paintCreature(ctx,skin,pose(dir,clip,f),88,114,3.4);return cv.toBuffer('image/png')}
const mirror=v=>v.map(b=>({...b,x:-b.x,angle:-b.angle,flip:!b.flip}));
function craneView(orig,back){
 const d=back?'ne':'se',v=orig.views[back?'up':'down'].map(b=>({...b})),n=Object.fromEntries(v.map(b=>[b.id,b])),sign=back?-1:1,f=(id,params)=>Object.assign(n[id],params);
 f('body',{part:d+'_body',x:0,y:-10,z:6});f('neck',{part:d+'_neck',x:2.3,y:-2.8+sign*.8,z:back?4:9,angle:6*sign});f('tail',{part:d+'_tail',x:-2.5,y:-sign*2.5+1.1,z:back?8:2,angle:back?8:145});
 f('wingL',{x:-2.3,y:sign*1.15,z:back?5:2,angle:back?-26:24});f('wingR',{x:2.15,y:-sign*.65,z:back?2:8,angle:back?-23:32});
 f('tipL',{x:-4.75,y:.1,z:back?5.1:2.1,angle:back?-4:3});f('tipR',{x:4.4,y:.15,z:back?2.1:8.1,angle:back?3:-4});
 f('foldL',{x:-1.9,y:.65,z:back?5.2:2.2});f('foldR',{x:1.75,y:.75,z:back?2.2:8.2});
 return v;
}
const def={bat:{id:'cave_bat',reuse:['idle','walk']},crane:{id:'paper_crane',reuse:['idle','glide_turn']}};
for(const slug of process.argv.slice(2).filter(x=>!x.startsWith('--')).length?process.argv.slice(2).filter(x=>!x.startsWith('--')):Object.keys(def)){
 const spec=def[slug],folder=path.join(root,slug),base=registry[spec.id],old=base.rig,file='art-source/creatures/'+base.file,oldImg=await loadImage(file),img=await loadImage(path.join(folder,'extended-rig.png'));let parts,views,origin;
 if(slug==='bat'){const b=JSON.parse(fs.readFileSync(path.join(root,'../F.B1/death.json')));parts=b.parts;views=b.views;const f=path.join(root,'../F.B1/diagonal/extended-rig.png');assert.equal(sha(fs.readFileSync(f)),sha(fs.readFileSync(path.join(folder,'extended-rig.png'))));origin={reuse:'F.B1/diagonal/extended-rig.png exact byte reuse, no regenerated art',sha256:sha(fs.readFileSync(f)),priorClip:'death remains separate F.B1; no duplicate reauthoring'};}
 else {parts=JSON.parse(fs.readFileSync(path.join(folder,'parts.json')));const se=craneView(old,false),ne=craneView(old,true);views={se,ne,sw:mirror(se),nw:mirror(ne)};origin=JSON.parse(fs.readFileSync(path.join(folder,'source-receipt.json')));}
 const baseRig={...old,parts,views:{...old.views,...views}},baseSkin={kind:spec.id,rig:baseRig,image:img},origSkin={kind:spec.id,rig:old,image:oldImg};
 const cv=createCanvas(704,280),c=cv.getContext('2d');c.fillStyle='#30433e';c.fillRect(0,0,704,280);c.font='13px sans-serif';c.fillStyle='#e0ebd9';for(const [i,d] of dirs.entries()){const b=await loadImage(render(baseSkin,d,'idle',4));c.drawImage(b,(i%4)*176,Math.floor(i/4)*140);c.fillText(d,i%4*176+5,Math.floor(i/4)*140+14)}fs.writeFileSync(path.join(folder,'native-idle.png'),cv.toBuffer('image/png'));if(process.argv.includes('--base-only'))continue;
 const frames=60,fps=30,keys=[];
 for(const v of canonical){const sign=v==='sw'||v==='nw'?-1:1,back=['up','ne','nw'].includes(v),side=!['down','up'].includes(v);
  for(let i=0;i<frames;i++){const t=i/(frames-1),amp=Math.sin(t*Math.PI)**2,beat=Math.sin(t*Math.PI*(slug==='bat'?12:8))*amp,follow=Math.sin(t*Math.PI*(slug==='bat'?12:8)-.68)*amp,turn=Math.sin(t*Math.PI*2)*amp;
   const u={};const put=(id,x,y,angle)=>u[id]=[x,y,angle];
   if(slug==='bat'){
    put('body',0,-1.3*amp+.45*beat,sign*(side?4:2)*turn);put('lwing',0,0,sign*(25*beat+7*turn));put('rwing',0,0,sign*(-25*beat+6*turn));put('ltip',0,0,sign*(16*follow+3*turn));put('rtip',0,0,sign*(-16*follow+4*turn));put('head',sign*.6*turn,-.15*amp,sign*(back?-13:11)*turn);put('lear',0,0,sign*4*follow);put('rear',0,0,-sign*4*follow);
   }else{
    put('body',0,-1.15*amp+.3*beat,sign*3.5*turn);put('wingL',0,0,sign*(31*beat+9*turn));put('wingR',0,0,sign*(-31*beat+8*turn));put('tipL',0,0,sign*(16*follow+3*turn));put('tipR',0,0,-sign*(16*follow-3*turn));put('foldL',0,0,sign*3*follow);put('foldR',0,0,-sign*3*follow);put('neck',sign*.45*turn,-.11*amp,sign*(back?-12:11)*turn);put('tail',0,0,-sign*8*turn);
   }
   for(const [bone,[x,y,angle]] of Object.entries(u))keys.push({bone,view:v,frame:i,x:Math.abs(x)<1e-9?0:x,y:Math.abs(y)<1e-9?0:y,angle:Math.abs(angle)<1e-9?0:angle})
  }
 }
 const clip={id:'hover_turn',frames,fps,loop:false,keys},rig={...baseRig,clips:[...old.clips,clip]},skin={kind:spec.id,rig,image:img},config={density:old.density,parts,views,clips:[clip]},data={},takes={},origHashes=Object.fromEntries(old.clips.map(c=>[c.id,sha(JSON.stringify(c))]));let cardinalChanges=0;
 for(const dir of dirs){data[dir]={};takes[dir]={};for(const id of [...spec.reuse,'hover_turn']){const c=rig.clips.find(c=>c.id===id),frames=[],unique=new Set(),body=[],wings=[],head=[];let root=0,rootX=0;
 for(let i=0;i<c.frames;i++){const p=pose(dir,id,i),nodes=sampleCreature(rig,p),r=nodes.find(n=>n.bone.id==='root'),a=nodes.find(n=>n.bone.id==='body'),l=nodes.find(n=>n.bone.id===(slug==='bat'?'ltip':'tipL')),rr=nodes.find(n=>n.bone.id===(slug==='bat'?'rtip':'tipR')),h=nodes.find(n=>n.bone.id===(slug==='bat'?'head':'neck'));root=Math.max(root,Math.hypot(r.x,r.y));rootX=Math.max(rootX,Math.abs(a.x));body.push(a.y);wings.push(Math.hypot(l.x-rr.x,l.y-rr.y));head.push(h.rotation);const png=render(skin,dir,id,i);unique.add(sha(png));frames.push(png.toString('base64'))}
 if(id==='hover_turn'){assert.equal(frames[0],frames.at(-1));assert.equal(root,0);assert.equal(rootX,0);assert(Math.max(...body)<-7);assert(Math.max(...body)-Math.min(...body)>.9);assert(Math.max(...wings)-Math.min(...wings)>.8,JSON.stringify({slug,dir,id,wingRange:[Math.min(...wings),Math.max(...wings)]}));assert(Math.max(...head)-Math.min(...head)>.08,JSON.stringify({slug,dir,id,headRange:[Math.min(...head),Math.max(...head)]}));assert(unique.size>38)}
 data[dir][id]={frames,count:c.frames,fps:c.fps};takes[dir][id]={count:c.frames,fps:c.fps,unique:unique.size,root,rootX,bodyRange:[Math.min(...body),Math.max(...body)],wingSpan:[Math.min(...wings),Math.max(...wings)],turnRadians:[Math.min(...head),Math.max(...head)],start:sha(Buffer.from(frames[0],'base64')),middle:sha(Buffer.from(frames[Math.floor(frames.length/2)],'base64'))};
 }
 if(['down','right','up','left'].includes(dir))for(const c of old.clips)for(const f of [0,Math.floor(c.frames/2),c.frames-1])if(!render(skin,dir,c.id,f).equals(render(origSkin,dir,c.id,f)))cardinalChanges++;
 }
 assert.equal(cardinalChanges,0);assert.equal(new Set(dirs.map(d=>takes[d].hover_turn.middle)).size,8);assert.deepEqual(Object.fromEntries(rig.clips.filter(c=>c.id!=='hover_turn').map(c=>[c.id,sha(JSON.stringify(c))])),origHashes);
 const neutral={kind:spec.id,x:0,y:0,targetX:10,targetY:0,dir:'right',castT:0,attackT:0,hurtT:0,moving:false,animT:0},priority={idle:creaturePose(rig,neutral,.5).clip,attack:creaturePose(rig,{...neutral,attackT:.1},.5).clip,hurt:creaturePose(rig,{...neutral,hurtT:.1},.5).clip};assert.equal(priority.idle,'idle');assert.equal(priority.attack,'attack');
 fs.writeFileSync(path.join(folder,'candidate.json'),JSON.stringify(config,null,2)+'\n');fs.writeFileSync(path.join(folder,'report.json'),JSON.stringify({base:'044b3a342ed512b6daf0f3629c3009b348b70e58',id:spec.id,origin,cardinalChanges,originalHashes:origHashes,priority,takes,scope:'Actual eight independent projection hover-turn candidate, fixed ground and airborne body, existing flight/turn and attack unchanged. No state or AI integration.'},null,2)+'\n');fs.writeFileSync(path.join(folder,'.frames.json'),JSON.stringify(data));console.log(slug,cardinalChanges,priority);
}
