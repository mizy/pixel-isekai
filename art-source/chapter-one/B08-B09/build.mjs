import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';import {createCanvas,loadImage} from '@napi-rs/canvas';import {runnerImport} from 'vite';
import {command,review,sample,draw} from '../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));globalThis.document={createElement:()=>createCanvas(1,1)};
const m=async f=>(await runnerImport(path.resolve(f),{configFile:false})).module;
const {bindHero}=await m('src/assets/index.ts'),{sampleActorRig}=await m('src/animation/index.ts'),{ACTIVE_SKILL_BY_ID}=await m('src/data/index.ts'),{planGust,inSkillArea,DODGE_SECONDS,DASH_BODY,interruptSwing}=await m('src/combat/index.ts');
const {stepGust}=await m('src/combat/skills/phases.ts'),{movementCollision}=await m('src/world/collision/tiles.ts');
const hero=await loadImage('public/assets/web/dawn-hero.webp'),production=await loadImage('public/assets/actors/production.webp'),sheets={hero,skill:hero,skins:[bindHero(hero)],production};
const fps=60,frameTick=i=>Math.round(i*1000/fps),dirs=['down','se','right','ne','up','nw','left','sw'],size=[420,420],worldScale=2.05,base=[210,210];
const partMeta=JSON.parse(fs.readFileSync(path.join(root,'source/receipt.json'))),effects=['wind','wisp','dust','contact_sparks'];
const hash=x=>createHash('sha256').update(x).digest('hex'),clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x)},dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const monster=await loadImage('public/assets/monsters/slime.png'),tc=createCanvas(72,96);tc.getContext('2d').drawImage(monster,0,0,72,96,0,0,72,96);let x0=72,y0=96,x1=0,y1=0;const ca=tc.getContext('2d').getImageData(0,0,72,96).data;for(let y=0;y<96;y++)for(let x=0;x<72;x++)if(ca[(y*72+x)*4+3]>24){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)}const dummy=createCanvas(x1-x0+3,y1-y0+3);dummy.getContext('2d').drawImage(tc,x0,y0,x1-x0+1,y1-y0+1,1,1,x1-x0+1,y1-y0+1);
const dummyBuf=dummy.toBuffer('image/png');const srcId=new Map([[hero,'original-hero'],[production,'original-production']]);
const allFrames={},receipt={base:'044b3a342ed512b6daf0f3629c3009b348b70e58',source:'Original production actor movement sampler, stepGust and movementCollision; simulated isolated fixed 60Hz test route; no HP/AI/saves, no game integration',worldScale,results:{}};
const effectImgs=Object.fromEntries(await Promise.all(effects.map(async k=>[k,await loadImage(path.join(root,'source',k+'.png'))])));
for(const skill of ['gust','dodge']){
 allFrames[skill]={};receipt.results[skill]={};
 for(const [di,dir] of dirs.entries()){
  const angle=((2-di)*Math.PI)/4,aim={x:Math.cos(angle),y:Math.sin(angle)},spec=ACTIVE_SKILL_BY_ID[skill],rank=1,level=2;
  const temp=path.join(root,'.src-'+skill+'-'+dir),project=path.join(root,skill,dir);
  fs.mkdirSync(temp,{recursive:true});fs.mkdirSync(path.dirname(project),{recursive:true});
  if(fs.existsSync(project))throw Error('existing project '+project+' (preserve then use clean directory)');
  const bones={root:[null,0,0]},parts=[],partIdentity=new Map(),poses={},animations={},nativeMeta={};
  function add(id,img,pivot,license){
   if(parts.some(p=>p.id===id))return id;
   const out=path.join(temp,id+'.png');fs.writeFileSync(out,img);
   bones[id]=['root',0,0];parts.push({id,path:id+'.png',pivot,license});return id;
  }
  for(const e of effects)add(e,fs.readFileSync(path.join(root,'source',e+'.png')),partMeta[e].pivot,'Original Pixel Isekai texture');
  add('target',dummyBuf,[dummy.width/2,dummy.height-1],'Existing Pixel Isekai slime first frame; stationary training dummy');
  // Original game actor ground shadow convention, not a new skill effect.
  const sh=createCanvas(58,20),shadowCtx=sh.getContext('2d');shadowCtx.fillStyle='#100b2699';shadowCtx.beginPath();shadowCtx.ellipse(29,10,25,6,0,0,Math.PI*2);shadowCtx.fill();add('ground_shadow',sh.toBuffer('image/png'),[29,10],'Original game shadow color and ground ellipse presentation');
  function layerKey(l,index,seen,ghost=false){
   const img=l.source??l._sheet;let key=srcId.get(img);if(!key){key='original-skin-'+srcId.size;srcId.set(img,key)}
   const {x,y,width,height,pivotX,pivotY}=l.part,mirrored=l.scaleX<0;
   const signature=[l.name,key,x,y,width,height,pivotX,pivotY,mirrored,ghost].join('|');
   const duplicate=seen.get(signature)??0;seen.set(signature,duplicate+1);
   const k=signature+'|'+duplicate;
   if(!partIdentity.has(k)){
    const name=(ghost?'echo_':'actor_')+String(partIdentity.size).padStart(3,'0')+'_'+l.name.replace(/[^a-zA-Z0-9_]/g,'_');
    const pad=2,c=createCanvas(width+2*pad,height+2*pad),ctx=c.getContext('2d');ctx.imageSmoothingEnabled=false;
    if(mirrored){ctx.translate(c.width,0);ctx.scale(-1,1)}
    ctx.drawImage(img,x,y,width,height,pad,pad,width,height);add(name,c.toBuffer('image/png'),[pad+(mirrored?width-pivotX:pivotX),pad+pivotY],'Exact sampled original production/hero atlas part');
    partIdentity.set(k,name);
   }
   return partIdentity.get(k);
  }
  const proj=(x,y)=>({x:base[0]+x*worldScale,y:base[1]+y*worldScale});
  for(const result of (skill==='gust'?['hit','miss','cancel']:['evade','clear','blocked'])){
   const gust=skill==='gust',wind=Math.round(spec.windup*1000),cancelAt=30,duration=700;
   const plan=gust?planGust(aim,rank,level):{vx:240*aim.x,vy:240*aim.y,t:DODGE_SECONDS-1e-9,dmg:0};
   const start={x:-aim.x*(gust?44:18),y:-aim.y*(gust?44:18)},point={...start};
   const target={x:start.x+aim.x*(result==='hit'?48:result==='evade'?9:58)+(result==='miss'||result==='clear'?(-aim.y*42):0),centerY:start.y-10+aim.y*(result==='hit'?48:result==='evade'?9:58)+(result==='miss'||result==='clear'?(aim.x*42):0),dead:false,boss:false};
   const dot=(x,y)=>(x-start.x)*aim.x+(y-start.y)*aim.y;
   const collision=movementCollision((x,y)=>result==='blocked'&&dot(x,y)>22);
   const snapshots=[{t:wind,x:point.x,y:point.y,remaining:plan.t}],events=[];
   let remaining=plan.t,contact=null;
   if(result==='cancel')events.push({name:'cancel',tick:cancelAt});
   else {
     events.push({name:'release',tick:wind});
     let stepIndex=0;
     while(remaining>0){
       const delta=stepGust({...plan,t:remaining},1/fps);
       remaining=delta.remaining;collision.moveWithCollision(point,delta.dx,delta.dy,DASH_BODY.radius);
       const tick=wind+frameTick(++stepIndex);
       snapshots.push({t:tick,x:point.x,y:point.y,remaining});
       if(gust&&contact===null&&inSkillArea({kind:'gust'},{x:point.x,y:point.y-10},target)){
         contact=tick;events.push({name:'contact',tick});}
       if(delta.due)break;
     }
     events.push({name:'stop',tick:snapshots.at(-1).t});
   }
   assert.equal(contact!==null,gust&&result==='hit',[skill,result,dir,contact]);
   if(!gust)assert.equal(plan.dmg,0);
   const stop=result==='cancel'?cancelAt:snapshots.at(-1).t;
   const end={x:point.x,y:point.y};const traveled=dist(start,end);
   if(result==='blocked')assert(traveled<30&&!collision.circleBlocked(point.x,point.y,DASH_BODY.radius),[dir,traveled]);
   if(!gust&&result!=='blocked')assert(Math.abs(traveled-36)<1e-6,[dir,traveled]);
   const times=[...new Set([...Array.from({length:42},(_,i)=>frameTick(i)),...snapshots.map(s=>s.t),...events.map(e=>e.tick),cancelAt,wind,stop,duration-1].filter(x=>x>=0&&x<duration))].sort((a,b)=>a-b),frameSet=new Set(Array.from({length:42},(_,i)=>frameTick(i)));
   const sampleRows=[];
   for(const t of times){
    const act={time:t/1000,phase:0,stride:0,moving:false,dir:'down',aimAngle:angle};
    const snapshot=snapshots.findLast(s=>s.t<=t)??snapshots[0];
    const foot=result==='cancel'?start:{x:snapshot.x,y:snapshot.y};
    let sourceAction='idle';
    if(gust&&t<wind&&(result!=='cancel'||t<cancelAt)){
      act.defense={kind:'guard',progress:smooth(t/wind)*.5};sourceAction='candidate_original_guard_anticipation';
    } else if(result!=='cancel'&&t>=wind&&t<stop){
      if(gust){act.dash=true;sourceAction='original_gust_dash';}
      else{act.defense={kind:'dodge',progress:clamp(1-snapshot.remaining/DODGE_SECONDS)};sourceAction='original_dodge';}
    }else if(result!=='cancel'&&t>=stop&&t<stop+Math.round(spec.recover*1000)){
      // Existing dash recovery transitioning to idle; no change to the collision or damage clock.
      act.defense={kind:'dodge',progress:1};sourceAction='candidate_existing_dash_final_pose';
    }
    const screen=proj(foot.x,foot.y),rig=sampleActorRig(sheets,0,act,screen,.85*worldScale).live;
    assert(rig&&rig.layers.length,[skill,result,dir,t]);const row={t,sourceAction,foot:screen,actor:[],fx:{}};
    const seen=new Map();
    for(const [index,l] of rig.layers.entries()){
     const id=layerKey({...l,_sheet:rig.sheet},index,seen);row.actor.push({id,x:l.x,y:l.y,r:l.rotation*180/Math.PI,sx:Math.abs(l.scaleX),sy:Math.abs(l.scaleY),a:l.alpha,z:20+index});
    }
    const targetPoint=proj(target.x,target.centerY+10);
    row.fx.target={x:targetPoint.x,y:targetPoint.y,r:0,sx:.82,sy:.82,a:1,z:12};
    row.fx.ground_shadow={x:screen.x,y:screen.y,r:0,sx:1,sy:.8,a:1,z:1};
    function place(id,x,y,rotation,sx,sy,a,z){row.fx[id]={x,y,r:rotation,sx:Math.max(.01,sx),sy:Math.max(.01,sy),a:clamp(a),z}}
    const active=result!=='cancel'&&t>=wind&&t<stop;
    if(active){
      let u=clamp((t-wind)/(stop-wind)),k=gust?'wind':'wisp';
      place(k,screen.x-aim.x*8,screen.y-15*worldScale-aim.y*8,angle*180/Math.PI+180,(gust?.42:.30)+.13*u,.33+.06*u,.35+.57*Math.sin(Math.PI*.8*u),7);
      if(!gust&&t>wind+35){
        const trailAt=Math.max(wind,t-50),prev=snapshots.findLast(s=>s.t<=trailAt)??snapshots[0];
        const ghostAct={...act,defense:{kind:'dodge',progress:clamp(1-prev.remaining/DODGE_SECONDS)}};
        const prevScreen=proj(prev.x,prev.y),old=sampleActorRig(sheets,0,ghostAct,prevScreen,.85*worldScale).live;
        const taken=new Map();
        for(const [j,l] of old.layers.entries()){const id=layerKey({...l,_sheet:old.sheet},j,taken,true);row.actor.push({id,x:l.x,y:l.y,r:l.rotation*180/Math.PI,sx:Math.abs(l.scaleX),sy:Math.abs(l.scaleY),a:l.alpha*.27,z:3+j*.01});}
      }
    }
    if(result!=='cancel'&&t>=stop&&t<stop+220){
      const u=(t-stop)/220;place('dust',screen.x,screen.y,0,.20+.12*u,.15+.09*u,.55*(1-u),6);
    }
    if(gust&&contact!==null&&t>=contact&&t<contact+180){const u=(t-contact)/180;place('contact_sparks',targetPoint.x,targetPoint.y-15,0,.16+.10*u,.16+.10*u,.86*(1-u),90)}
    if(!gust||result!=='hit')assert(!row.fx.contact_sparks);
    if(result==='cancel')assert(effects.every(k=>!row.fx[k]));
    if(t>=stop+220)assert(effects.every(k=>!row.fx[k]));
    sampleRows.push(row);
   }
   poses[result]=sampleRows;nativeMeta[result]={times,wind,duration,target,start,end,snapshots,stop,traveled,events,contact,protection:gust?interruptSwing('gust',0).invulnT:.3,hit:contact!==null};
  }
  const fields={x:'x',y:'y',r:'r',scaleX:'sx',scaleY:'sy',alpha:'a',z:'z'};
  for(const [result,rows] of Object.entries(poses)){
   const tracks={};for(const part of parts){
    const id=part.id,values=rows.map(r=>r.actor.find(a=>a.id===id)??r.fx[id]??null);
    const fallback=values.find(v=>v)??{x:0,y:0,r:0,sx:1,sy:1,a:0,z:0};
    const previous=[];
    for(let j=0;j<values.length;j++)previous.push(values[j]??{...(previous.at(-1)??fallback),a:0});
    for(const [name,short] of Object.entries(fields)){
     tracks[id+'.'+name]=previous.map((v,j)=>[rows[j].t,v[short],name==='alpha'||name==='z'||!values[j]||!values[j+1]?'step':'linear']);
    }
   }
   animations[skill+'_'+result]={duration:nativeMeta[result].duration,loop:false,tracks,events:nativeMeta[result].events};
  }
  const input={template:'custom',fps:60,parts,rig:{size,bones,layers:parts.map(a=>a.id)},clips:animations};
  const created=await command('new',{project,root:temp,input});if(!created.ok)throw Error(JSON.stringify(created));
  const bound=await command('bind',{project,base:1});if(!bound.ok)throw Error(JSON.stringify(bound));
  const p=JSON.parse(fs.readFileSync(path.join(project,'project.json'))),images=Object.fromEntries(await Promise.all(p.parts.map(async a=>[a.id,await loadImage(path.join(project,a.texture))])));
  const sdk=review(p,images,createCanvas);if(sdk.issues.length||!sdk.metrics.frames)throw Error(JSON.stringify(sdk.issues));
  const canvas=createCanvas(...size),ctx=canvas.getContext('2d');allFrames[skill][dir]={};const rec={parts:parts.length,sdk:sdk.metrics,clips:{},actorMaxAnchorError:0,actorMaxAngleError:0,actorMaxScaleError:0};
  for(const [result,rows]of Object.entries(poses)){
   const id=skill+'_'+result,c=p.clips[id],m=nativeMeta[result];const frameImgs=[],unique=new Set();
   for(const row of rows){
    const pose=sample(p,id,row.t);assert.equal(pose.errors.length,0);const layers=new Map(pose.layers.map(l=>[l.id,l]));
    for(const a of row.actor){if(a.a===0)continue;const b=layers.get(a.id);assert(b,[skill,dir,result,row.t,a.id]);rec.actorMaxAnchorError=Math.max(rec.actorMaxAnchorError,dist(a,{x:b.m[0],y:b.m[1]}));rec.actorMaxAngleError=Math.max(rec.actorMaxAngleError,Math.abs(a.r-b.m[2]));rec.actorMaxScaleError=Math.max(rec.actorMaxScaleError,Math.abs(a.sx-b.matrix[0]),Math.abs(a.sy-b.matrix[3]));assert.equal(b.z,a.z);}
    for(const effect of effects){
     const l=layers.get(effect);const expected=row.fx[effect]?.a??0;assert.ok(Math.abs((l?.color[3]??0)-expected)<1e-9,[skill,dir,result,row.t,effect]);
    }
    if(m.times.includes(row.t)&&new Set(Array.from({length:42},(_,i)=>frameTick(i))).has(row.t)){draw(ctx,p,images,pose);const data=canvas.toBuffer('image/png');unique.add(hash(data));frameImgs.push(data.toString('base64'));}
   }
   allFrames[skill][dir][id]={frames:frameImgs,duration:m.duration,fps:60};rec.clips[id]={...m,frames:frameImgs.length,unique:unique.size};
  }
  assert(rec.actorMaxAnchorError<1e-7&&rec.actorMaxAngleError<1e-7&&rec.actorMaxScaleError<1e-7,[skill,dir,rec]);
  receipt.results[skill][dir]=rec;fs.rmSync(temp,{recursive:true,force:true});console.log(skill,dir,'parts',parts.length,'frames',Object.values(rec.clips).reduce((s,v)=>s+v.frames,0),rec.actorMaxAnchorError);
 }
}
fs.writeFileSync(path.join(root,'report.json'),JSON.stringify(receipt,null,2)+'\n');fs.writeFileSync(path.join(root,'.frames.json'),JSON.stringify(allFrames));
const studio=['gust','dodge'].map((id,i)=>({factory:'skill',target:id,name:(i?'B09 闪避':'B08 疾风步')+' · 真实原骨架纹理候选',kind:'project',version:'native-textured-v1',views:Object.fromEntries(dirs.map(d=>[d,id+'/'+d])),feet:Object.fromEntries(dirs.map(d=>[d,base]))}));
fs.writeFileSync(path.join(root,'studio.json'),JSON.stringify(studio,null,2)+'\n');
