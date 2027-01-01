import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';import {createCanvas,loadImage} from '@napi-rs/canvas';import {runnerImport} from 'vite';
import {command,review,sample,draw} from '../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));globalThis.document={createElement:()=>createCanvas(1,1)};
const m=async f=>(await runnerImport(path.resolve(f),{configFile:false})).module;
const {bindHero}=await m('src/assets/index.ts'),{sampleActorRig,sampleHeroCast}=await m('src/animation/index.ts'),{ACTIVE_SKILL_BY_ID,ACTION_SAMPLING}=await m('src/data/index.ts'),{createBattlePhysics,createBattleActions,PARRY_SECONDS}=await m('src/combat/index.ts');
const {paintStone,paintStoneGrit}=await m('src/effects/combat/props.ts'),{receiveStrike}=await m('src/application/sessions/receiveStrike.ts');
const hero=await loadImage('public/assets/web/dawn-hero.webp'),production=await loadImage('public/assets/actors/production.webp'),sheets={hero,skill:hero,skins:[bindHero(hero)],production};
const fps=60,frameTick=i=>Math.round(i*1000/fps),dirs=['down','se','right','ne','up','nw','left','sw'],size=[420,420],worldScale=2.05,base=[210,210];
const partMeta=JSON.parse(fs.readFileSync(path.join(root,'source/receipt.json'))),effects=['gather','grit','ring','blue_sparks','gold_sparks'];
const hash=x=>createHash('sha256').update(x).digest('hex'),clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x)},dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const monster=await loadImage('public/assets/monsters/goblin.png'),tc=createCanvas(72,96);tc.getContext('2d').drawImage(monster,0,0,72,96,0,0,72,96);let x0=72,y0=96,x1=0,y1=0;const ca=tc.getContext('2d').getImageData(0,0,72,96).data;for(let y=0;y<96;y++)for(let x=0;x<72;x++)if(ca[(y*72+x)*4+3]>24){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)}const dummy=createCanvas(x1-x0+3,y1-y0+3);dummy.getContext('2d').drawImage(tc,x0,y0,x1-x0+1,y1-y0+1,1,1,x1-x0+1,y1-y0+1);
const dummyBuf=dummy.toBuffer('image/png');const stoneCan=createCanvas(16,16),stoneCtx=stoneCan.getContext('2d');paintStone(stoneCtx,8,8);const stoneShadow=createCanvas(16,8);paintStone(stoneShadow.getContext('2d'),8,4,true);const stoneBuf=stoneCan.toBuffer('image/png');const stoneShadowBuf=stoneShadow.toBuffer('image/png');const stoneTrail=createCanvas(18,12);paintStoneGrit(stoneTrail.getContext('2d'),15,6);const stoneTrailBuf=stoneTrail.toBuffer('image/png');const srcId=new Map([[hero,'original-hero'],[production,'original-production']]);
const only=process.env.SKILL_ONLY;const allFrames=only?JSON.parse(fs.readFileSync(path.join(root,'.frames.json'))):{},receipt=only?JSON.parse(fs.readFileSync(path.join(root,'report.json'))):{base:'044b3a342ed512b6daf0f3629c3009b348b70e58',source:'Original production actor sampler, isolated game-native magic stone visual receipts and original shield contact callbacks; no HP/AI/saves, no game integration',worldScale,results:{}};
const effectImgs=Object.fromEntries(await Promise.all(effects.map(async k=>[k,await loadImage(path.join(root,'source',k+'.png'))])));
for(const skill of ['stone','parry'].filter(s=>!only||s===only)){
 allFrames[skill]={};receipt.results[skill]={};
 for(const [di,dir] of dirs.entries()){
  const angle=((2-di)*Math.PI)/4,aim={x:Math.cos(angle),y:Math.sin(angle)},spec=ACTIVE_SKILL_BY_ID[skill];
  const temp=path.join(root,'.src-'+skill+'-'+dir),project=path.join(root,skill,dir);
  fs.mkdirSync(temp,{recursive:true});fs.mkdirSync(path.dirname(project),{recursive:true});
  if(fs.existsSync(project))throw Error('existing project '+project+' (preserve then use clean directory)');
  const bones={root:[null,0,0]},parts=[],partIdentity=new Map(),poses={},animations={},nativeMeta={};
  function add(id,img,pivot,license){
   if(parts.some(p=>p.id===id))return id;
   const out=path.join(temp,id+'.png');fs.writeFileSync(out,img);
   bones[id]=['root',0,0];parts.push({id,path:id+'.png',pivot,license});return id;
  }
  add('stone_sprite',stoneBuf,[8,8],'Existing game paintStone native sprite');add('stone_shadow',stoneShadowBuf,[8,4],'Existing game paintStone shadow');if(skill==='stone')add('stone_trail',stoneTrailBuf,[15,6],'Existing game paintStoneGrit frame');
  for(const e of effects.filter(e=>skill==='stone'?['gather','grit'].includes(e):['ring','blue_sparks','gold_sparks'].includes(e)))add(e,fs.readFileSync(path.join(root,'source',e+'.png')),partMeta[e].pivot,'Original Pixel Isekai texture');
  add('target',dummyBuf,[dummy.width/2,dummy.height-1],'Existing Pixel Isekai goblin first frame; stationary training dummy');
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
   const stone=skill==='stone',wind=Math.round(spec.windup*1000),cancelAt=stone?100:60,duration=stone?1300:700,nframes=Math.round(duration*fps/1000);
   const start=stone?{x:-aim.x*54,y:-aim.y*54}:{x:0,y:0},end=start;
   const target={x:start.x+aim.x*(stone?60:26)+(result==='miss'?(stone?-aim.y*40:-aim.y*60):0),y:start.y+aim.y*(stone?60:26)+(result==='miss'?(stone?aim.x*40:aim.x*60):0),dead:false,kind:'goblin',dir:'down'};
   const events=[],snapshots=[];let contact=null,landAt=null,guardStates=[],counterCount=0,blockedCount=0;
   if(stone){
    const field=createBattlePhysics();
    if(result==='cancel')events.push({name:'cancel',tick:cancelAt});
    else {
     const aimRequest={target:null,facing:[aim.x,aim.y]};assert(field.launch('stone',start,aimRequest,'candidate',0));events.push({name:'release',tick:wind});snapshots.push({t:wind,body:field.read()[0]??null});
     for(let j=1;j<=Math.round((duration-wind)/1000*fps);j++){
      const t=wind+frameTick(j),previous=field.read()[0];field.track([target]);field.advance(1/fps,[target],()=>false,()=>true,()=>{assert.equal(contact,null);contact=t;events.push({name:'contact',tick:t});});
      const body=field.read()[0]??null;if(previous?.flying&&body&&!body.flying&&landAt===null){landAt=t;events.push({name:'settled',tick:t});}
      snapshots.push({t,body});
     }
    }
    assert.equal(contact!==null,result==='hit',[dir,result,contact]);
    if(result==='miss')assert(landAt!==null&&snapshots.at(-1).body&&!snapshots.at(-1).body.flying);
    if(result==='cancel')assert.equal(snapshots.length,0);
    field.dispose();
   } else {
    const actions=createBattleActions(),p={x:0,y:0,hp:100,level:2,invulnT:0,barrierT:0,starlightT:0,starlightCharges:0};
    const session={player:p,actions,skills:{guard:0,parry:1},activeCollision:()=>({isSolidAt:()=>false}),audio:{play(){}},addFloater(){},motion:{protect(){blockedCount++;}},vitals:{damage(){throw new Error('unexpected HP path');}}};
    actions.raiseShield();events.push({name:'raise',tick:0});
    for(let i=0;i<nframes;i++){const t=frameTick(i);
     if(i)actions.advanceShield(1/fps,result==='miss'&&t<350);
     if(result==='cancel'&&t>=cancelAt&&t<cancelAt+17){actions.lowerShield();events.push({name:'cancel',tick:t});}
     if(result==='hit'&&t===100){
      const receipt=receiveStrike(session,1,target,0,()=>{counterCount++;});assert.equal(receipt.kind,'parry');contact=t;events.push({name:'contact',tick:t},{name:'counter',tick:t});assert.equal(actions.parry(),false);
     }
     guardStates.push({t,shield:actions.shield,defense:actions.defense??null});
    }
    assert.equal(counterCount,result==='hit'?1:0);assert.equal(blockedCount,result==='hit'?1:0);
   }
   const times=[...new Set([...Array.from({length:nframes},(_,i)=>frameTick(i)),...events.map(e=>e.tick),wind,cancelAt,duration-1].filter(x=>x>=0&&x<duration))].sort((a,b)=>a-b);
   const sampleRows=[];
   for(const t of times){
    const act={time:t/1000,phase:0,stride:0,moving:false,dir:'down',aimAngle:angle};
    let foot=start,sourceAction='idle';
    if(stone){
     if(t<wind&&(result!=='cancel'||t<cancelAt)){
      act.cast=sampleHeroCast(0,(wind-t)/1000,spec.windup);sourceAction='official_pending_cast';
     }else if(result!=='cancel'&&t>=wind&&t<ACTION_SAMPLING.castSeconds*1000){
      act.cast=sampleHeroCast(ACTION_SAMPLING.castSeconds-t/1000);sourceAction='official_cast_recover';
     }
    } else {
     act.weapon='iron_sword';act.offhand='wood_shield';
     const state=guardStates.findLast(v=>v.t<=t);
     if(state?.defense){act.defense=state.defense;sourceAction='original_guard';}
     else if(contact!==null&&t>=contact&&t<contact+140){
      act.defense={kind:'guard',progress:1-(t-contact)/140};sourceAction='candidate_existing_guard_recoil';
     }
    }
    const screen=proj(foot.x,foot.y),rig=sampleActorRig(sheets,0,act,screen,.85*worldScale).live;
    assert(rig&&rig.layers.length,[skill,result,dir,t]);const row={t,sourceAction,foot:screen,actor:[],fx:{}};
    const seen=new Map();
    for(const [index,l] of rig.layers.entries()){
     const id=layerKey({...l,_sheet:rig.sheet},index,seen);row.actor.push({id,x:l.x,y:l.y,r:l.rotation*180/Math.PI,sx:Math.abs(l.scaleX),sy:Math.abs(l.scaleY),a:l.alpha,z:20+index});
    }
    const targetPoint=proj(target.x,target.y);
    row.fx.target={x:targetPoint.x,y:targetPoint.y,r:0,sx:.82,sy:.82,a:1,z:12};
    row.fx.ground_shadow={x:screen.x,y:screen.y,r:0,sx:1,sy:.8,a:1,z:1};
    function place(id,x,y,rotation,sx,sy,a,z){row.fx[id]={x,y,r:rotation,sx:Math.max(.01,sx),sy:Math.max(.01,sy),a:clamp(a),z}}
    if(stone){
     const anchor=rig.cast??rig.nearHand;assert(Number.isFinite(anchor?.x)&&Number.isFinite(anchor?.y));
     if(t<wind&&t>0&&(result!=='cancel'||t<cancelAt)){const u=t/wind;place('gather',anchor.x,anchor.y,t*.3,.18+.07*u,.18+.07*u,.25+.65*u,80);}
     const snap=snapshots.findLast(s=>s.t<=t),body=snap?.body;
     if(body){const world=proj(body.x,body.y),sy=world.y-body.z*worldScale;
      place('stone_sprite',world.x,sy,0,worldScale,worldScale,1,86);
      place('stone_shadow',world.x,world.y,0,worldScale,worldScale,1,3);if(body.trailAngle!==undefined)place('stone_trail',world.x,sy,body.trailAngle*180/Math.PI,worldScale,worldScale,1,85);
     }
     if(contact!==null&&t>=contact&&t<contact+300){const u=(t-contact)/300;place('grit',targetPoint.x,targetPoint.y-18,angle*180/Math.PI,.18+.24*u,.18+.24*u,.94*(1-u),88);}
     if(landAt!==null&&t>=landAt&&t<landAt+220){const u=(t-landAt)/220;
      const body=snapshots.findLast(s=>s.t<=landAt)?.body,where=proj(body.x,body.y);
      place('grit',where.x,where.y,angle*180/Math.PI,.14+.12*u,.14+.12*u,.55*(1-u),87);}
     if(result==='cancel'&&t>=cancelAt)assert(!row.fx.stone_sprite&&effects.every(k=>!row.fx[k]));
    }else{
     const state=guardStates.findLast(v=>v.t<=t);
     if(state?.shield==='parry'&&t<PARRY_SECONDS*1000){
      const ratio=19*2*worldScale/effectImgs.ring.width;place('ring',screen.x,screen.y-10*worldScale,0,ratio,ratio,.86*(1-t/(PARRY_SECONDS*1000)),5);
     }
     if(state?.shield==='guard'){
      const ratio=16*2*worldScale/effectImgs.ring.width;place('ring',screen.x,screen.y-10*worldScale,0,ratio,ratio,.55+.15*Math.sin(t/40),5);
     }
     if(contact!==null&&t>=contact&&t<contact+240){const u=(t-contact)/240,shield=rig.nearHand;
      place('blue_sparks',shield.x,shield.y,0,.18+.09*u,.18+.09*u,.95*(1-u),88);
      place('gold_sparks',targetPoint.x,targetPoint.y-14,0,.16+.09*u,.16+.09*u,.87*(1-u),89);
     }
     if(result!=='hit')assert(!row.fx.blue_sparks&&!row.fx.gold_sparks);
     if(result==='cancel'&&t>=80)assert(effects.every(k=>!row.fx[k]));
    }
    sampleRows.push(row);
   }
   poses[result]=sampleRows;nativeMeta[result]={times,wind,duration,target,start,end,snapshots,landAt,events,contact,counterCount,blockedCount,guardStates,hit:contact!==null};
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
    for(const effect of [...effects,'stone_sprite','stone_shadow','stone_trail']){
     const l=layers.get(effect);const expected=row.fx[effect]?.a??0;assert.ok(Math.abs((l?.color[3]??0)-expected)<1e-9,[skill,dir,result,row.t,effect]);
    }
    if(new Set(Array.from({length:Math.round(m.duration*fps/1000)},(_,i)=>frameTick(i))).has(row.t)){draw(ctx,p,images,pose);const data=canvas.toBuffer('image/png');unique.add(hash(data));frameImgs.push(data.toString('base64'));}
   }
   allFrames[skill][dir][id]={frames:frameImgs,duration:m.duration,fps:60};rec.clips[id]={...m,frames:frameImgs.length,unique:unique.size};
  }
  assert(rec.actorMaxAnchorError<1e-7&&rec.actorMaxAngleError<1e-7&&rec.actorMaxScaleError<1e-7,[skill,dir,rec]);
  receipt.results[skill][dir]=rec;fs.rmSync(temp,{recursive:true,force:true});console.log(skill,dir,'parts',parts.length,'frames',Object.values(rec.clips).reduce((s,v)=>s+v.frames,0),rec.actorMaxAnchorError);
 }
}
fs.writeFileSync(path.join(root,'report.json'),JSON.stringify(receipt,null,2)+'\n');fs.writeFileSync(path.join(root,'.frames.json'),JSON.stringify(allFrames));
const studio=['stone','parry'].map((id,i)=>({factory:'skill',target:id,name:(i?'B07 盾反':'B05 飞石术')+' · 真实原骨架纹理候选',kind:'project',version:'native-textured-v1',views:Object.fromEntries(dirs.map(d=>[d,id+'/'+d])),feet:Object.fromEntries(dirs.map(d=>[d,base]))}));
fs.writeFileSync(path.join(root,'studio.json'),JSON.stringify(studio,null,2)+'\n');
