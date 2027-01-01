import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';import {createCanvas,loadImage} from '@napi-rs/canvas';import {runnerImport} from 'vite';
import {command,review,sample,draw} from '../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));globalThis.document={createElement:()=>createCanvas(1,1)};
const m=async f=>(await runnerImport(path.resolve(f),{configFile:false})).module;
const {bindHero}=await m('src/assets/index.ts'),{sampleActorRig,sampleHeroCast}=await m('src/animation/index.ts'),{ACTIVE_SKILL_BY_ID,FROST_RADIUS,frostDuration,ACTION_SAMPLING}=await m('src/data/index.ts'),{planStarlight,inSkillArea}=await m('src/combat/index.ts');
const {playerImpact,protectionFlags}=await m('src/combat/damage/impact.ts');
const hero=await loadImage('public/assets/web/dawn-hero.webp'),production=await loadImage('public/assets/actors/production.webp'),sheets={hero,skill:hero,skins:[bindHero(hero)],production};
const dirs=['down','se','right','ne','up','nw','left','sw'],size=[420,420],worldScale=2.05,base=[210,210];
const partMeta=JSON.parse(fs.readFileSync(path.join(root,'source/receipt.json'))),effects=['ice_charge','ice_ring','ice_crystal','star_charge','star_aura','star_ripple'];
const hash=x=>createHash('sha256').update(x).digest('hex'),clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x)},dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const monster=await loadImage('public/assets/monsters/slime.png'),tc=createCanvas(72,96);tc.getContext('2d').drawImage(monster,0,0,72,96,0,0,72,96);let x0=72,y0=96,x1=0,y1=0;const ca=tc.getContext('2d').getImageData(0,0,72,96).data;for(let y=0;y<96;y++)for(let x=0;x<72;x++)if(ca[(y*72+x)*4+3]>24){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)}const dummy=createCanvas(x1-x0+3,y1-y0+3);dummy.getContext('2d').drawImage(tc,x0,y0,x1-x0+1,y1-y0+1,1,1,x1-x0+1,y1-y0+1);
const dummyBuf=dummy.toBuffer('image/png');const srcId=new Map([[hero,'original-hero'],[production,'original-production']]);
const only=process.env.SKILL_ONLY;const allFrames=only?JSON.parse(fs.readFileSync(path.join(root,'.frames.json'))):{},receipt=only?JSON.parse(fs.readFileSync(path.join(root,'report.json'))):{base:'044b3a342ed512b6daf0f3629c3009b348b70e58',source:'Original production actor cast sampler and elemental source textures; original timing and defense receipts; no HP/AI/saves, no game integration',worldScale,results:{}};
const effectImgs=Object.fromEntries(await Promise.all(effects.map(async k=>[k,await loadImage(path.join(root,'source',k+'.png'))])));
for(const skill of ['frost','starlight'].filter(s=>!only||s===only)){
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
  function layerKey(l,index,seen){
   const img=l.source??l._sheet;let key=srcId.get(img);if(!key){key='original-skin-'+srcId.size;srcId.set(img,key)}
   const {x,y,width,height,pivotX,pivotY}=l.part,mirrored=l.scaleX<0;
   const signature=[l.name,key,x,y,width,height,pivotX,pivotY,mirrored].join('|');
   const duplicate=seen.get(signature)??0;seen.set(signature,duplicate+1);
   const k=signature+'|'+duplicate;
   if(!partIdentity.has(k)){
    const name='actor_'+String(partIdentity.size).padStart(3,'0')+'_'+l.name.replace(/[^a-zA-Z0-9_]/g,'_');
    const pad=2,c=createCanvas(width+2*pad,height+2*pad),ctx=c.getContext('2d');ctx.imageSmoothingEnabled=false;
    if(mirrored){ctx.translate(c.width,0);ctx.scale(-1,1)}
    ctx.drawImage(img,x,y,width,height,pad,pad,width,height);add(name,c.toBuffer('image/png'),[pad+(mirrored?width-pivotX:pivotX),pad+pivotY],'Exact sampled original production/hero atlas part');
    partIdentity.set(k,name);
   }
   return partIdentity.get(k);
  }
  const proj=(x,y)=>({x:base[0]+x*worldScale,y:base[1]+y*worldScale});
  for(const result of ['hit','miss','cancel']){
   const ice=skill==='frost',wind=Math.round(spec.windup*1000),land=wind,cancelAt=ice?80:60;
   const sp=planStarlight(rank,level),expire=land+Math.round(sp.duration*1000),impactAt=800,freezeMs=Math.round(frostDuration(rank)*1000);
   const duration=result==='cancel'?400:ice?1720:result==='hit'?1280:expire+280;
   const start={x:0,y:0},end=start,center={x:0,y:ice?0:-10};
   const target={x:aim.x*(result==='hit'?36:75),centerY:center.y+aim.y*(result==='hit'?36:75)-(ice?10:0),dead:false,boss:false};
   const targetFoot={x:target.x,y:target.centerY+10};
   const isHit=ice?Math.hypot(targetFoot.x,targetFoot.y)<FROST_RADIUS:inSkillArea({kind:'starlight',radius:sp.radius},center,target);
   if(result==='hit') assert(isHit);if(result==='miss') assert(!isHit);
   const events=result==='cancel'?[{name:'cancel',tick:cancelAt}]:[{name:'release',tick:land},...(result==='hit'?[{name:'contact',tick:land}]:[]),...(ice?(result==='hit'?[{name:'ordinary_stun_ends',tick:land+freezeMs}]:[]):[result==='hit'?{name:'controlled_shield_contact',tick:impactAt}:{name:'shield_expiry',tick:expire}])];
   const baseShield={x:0,y:0,level,invulnT:0,barrierT:0,starlightT:sp.duration-(impactAt-land)/1000,starlightCharges:sp.charges};
   const shieldImpact=playerImpact(baseShield,0,null,{blocked:'starlight',lethal:false});
   assert.equal(shieldImpact.kind,'starlight');assert.equal(shieldImpact.timers.starlightCharges,0);assert.equal(shieldImpact.timers.starlightT,0);
   const times=[...new Set([...Array.from({length:Math.ceil(duration/40)},(_,i)=>i*40),land,wind,cancelAt,land+Math.round(spec.recover*1000),land+320,land+360,land+650,land+freezeMs,impactAt,impactAt+280,expire,duration-1].filter(x=>x>=0&&x<duration))].sort((a,b)=>a-b);
   const sampleRows=[];
   for(const t of times){
    const act={time:t/1000,phase:0,stride:0,moving:false,dir:'down',aimAngle:angle};
    const foot=start;let sourceAction='idle';
    if(t<land&&(result!=='cancel'||t<cancelAt)){
      act.cast=sampleHeroCast(0,(land-t)/1000,spec.windup);sourceAction='official_pending_cast';
    }else if(result!=='cancel'&&t>=land){
      const left=ice?ACTION_SAMPLING.castSeconds-t/1000:Math.max(0,spec.recover-(t-land)/1000);
      if(left>0){act.cast=sampleHeroCast(left);sourceAction=ice?'official_cast_recover':'candidate_cast_recover_existing_sampler';}
    }
    const screen=proj(foot.x,foot.y),rig=sampleActorRig(sheets,0,act,screen,.85*worldScale).live;
    assert(rig&&rig.layers.length,[skill,result,dir,t]);const row={t,sourceAction,foot:screen,actor:[],fx:{}};
    const seen=new Map();
    for(const [index,l] of rig.layers.entries()){
     const id=layerKey({...l,_sheet:rig.sheet},index,seen);row.actor.push({id,x:l.x,y:l.y,r:l.rotation*180/Math.PI,sx:Math.abs(l.scaleX),sy:Math.abs(l.scaleY),a:l.alpha,z:20+index});
    }
    const targetPoint=proj(targetFoot.x,targetFoot.y);
    row.fx.target={x:targetPoint.x,y:targetPoint.y,r:0,sx:.82,sy:.82,a:1,z:12};
    row.fx.ground_shadow={x:screen.x,y:screen.y,r:0,sx:1,sy:.8,a:1,z:1};
    const landPoint=proj(center.x,center.y),age=t-land,release=result!=='cancel'&&age>=0;
    function place(id,x,y,rotation,sx,sy,a,z){row.fx[id]={x,y,r:rotation,sx:Math.max(.01,sx),sy:Math.max(.01,sy),a:clamp(a),z}}
    const anchor=rig.cast??rig.nearHand;assert(Number.isFinite(anchor?.x)&&Number.isFinite(anchor?.y));
    if(t<land&&t>0&&(result!=='cancel'||t<cancelAt)){
      const u=t/land;place(ice?'ice_charge':'star_charge',anchor.x,anchor.y,t*.4,.12+.11*u,.12+.11*u,.2+.7*u,85);
    }
    if(ice&&release){
      if(age<650){const u=age/650,expand=.26+.74*smooth(Math.min(1,age/320)),ratio=FROST_RADIUS*2*worldScale/effectImgs.ice_ring.width;
        place('ice_ring',landPoint.x,landPoint.y-9*worldScale,age*.018,ratio*expand,ratio*expand,(1-u)**1.2*.94,6);}
      if(result==='hit'&&age<freezeMs){
        const fade=age>freezeMs-260?(freezeMs-age)/260:1;const u=clamp(age/160);
        place('ice_crystal',targetPoint.x+aim.x*9,targetPoint.y+aim.y*9-2,angle*180/Math.PI*.06,.26+.09*u,.26+.09*u,Math.sin(Math.PI*.5*Math.min(1,age/120))*.86*fade,11);}
    } else if(!ice&&release){
      if(age<360){const u=age/360,ratio=sp.radius*2*worldScale/effectImgs.star_ripple.width,expand=.25+.75*smooth(u);
        place('star_ripple',landPoint.x,landPoint.y,age*.03,ratio*expand,ratio*expand,(1-u)**1.15*.90,8);}
      const state={starlightT:Math.max(0,(expire-t)/1000),starlightCharges:sp.charges,invulnT:0,barrierT:0};
      if(result==='hit'&&t>=impactAt)Object.assign(state,shieldImpact.timers);
      if(protectionFlags(state).starlight){const pulse=.66+.16*Math.sin(age/125),fade=Math.min(1,age/100,(expire-t)/140),w=38*worldScale/effectImgs.star_aura.width;
        place('star_aura',screen.x,screen.y-20*worldScale,0,w,w,pulse*fade,88);}
      if(result==='hit'&&t>=impactAt&&t<impactAt+280){const u=(t-impactAt)/280;
        place('star_ripple',screen.x,screen.y-20*worldScale,angle*180/Math.PI,.30+.24*u,.30+.24*u,(1-u)*.90,90);}
    }
    if(result==='cancel'&&t>=cancelAt)assert(effects.every(k=>!row.fx[k]));
    if(ice&&result!=='hit')assert(!row.fx.ice_crystal);
    if(!ice&&t>=expire)assert(!row.fx.star_aura);
    if(!ice&&result==='hit'&&t>=impactAt)assert(!row.fx.star_aura);
    sampleRows.push(row);
   }
   poses[result]=sampleRows;nativeMeta[result]={times,land,wind,duration,target,start,end,area:ice?FROST_RADIUS:sp.radius,events,impactAt:ice?null:impactAt,expire:ice?null:expire,ordinaryStunMs:ice?freezeMs:null,hit:result==='hit'};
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
  const input={template:'custom',fps:25,parts,rig:{size,bones,layers:parts.map(a=>a.id)},clips:animations};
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
    if(row.t%40===0){draw(ctx,p,images,pose);const data=canvas.toBuffer('image/png');unique.add(hash(data));frameImgs.push(data.toString('base64'));}
   }
   allFrames[skill][dir][id]={frames:frameImgs,duration:m.duration,fps:25};rec.clips[id]={...m,frames:frameImgs.length,unique:unique.size};
  }
  assert(rec.actorMaxAnchorError<1e-7&&rec.actorMaxAngleError<1e-7&&rec.actorMaxScaleError<1e-7,[skill,dir,rec]);
  receipt.results[skill][dir]=rec;fs.rmSync(temp,{recursive:true,force:true});console.log(skill,dir,'parts',parts.length,'frames',Object.values(rec.clips).reduce((s,v)=>s+v.frames,0),rec.actorMaxAnchorError);
 }
}
fs.writeFileSync(path.join(root,'report.json'),JSON.stringify(receipt,null,2)+'\n');fs.writeFileSync(path.join(root,'.frames.json'),JSON.stringify(allFrames));
const studio=['frost','starlight'].map((id,i)=>({factory:'skill',target:id,name:(i?'B06 星辉护体':'B04 冰环')+' · 真实原骨架纹理候选',kind:'project',version:'native-textured-v1',views:Object.fromEntries(dirs.map(d=>[d,id+'/'+d])),feet:Object.fromEntries(dirs.map(d=>[d,base]))}));
fs.writeFileSync(path.join(root,'studio.json'),JSON.stringify(studio,null,2)+'\n');
