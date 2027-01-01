import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {runnerImport} from 'vite';
import {command,review,sample,draw} from '../../../../mz-animate/sdk/index.mjs';
const out=path.dirname(fileURLToPath(import.meta.url)),src='public/assets/actors/residents/7-parts.png';
const atlas=await loadImage(src),meta=JSON.parse(fs.readFileSync(path.join(out,'parts-receipt.json')));
const {bindResidentSkin}=(await runnerImport(path.resolve('src/assets/atlases/hero-parts.ts'),{configFile:false})).module;
globalThis.document={createElement:()=>createCanvas(1,1)};
const skin=bindResidentSkin(atlas,7),dirs=['down','se','right','ne','up','nw','left','sw'];
const hash=b=>createHash('sha256').update(b).digest('hex'),v=d=>[Math.cos(d*Math.PI/180),Math.sin(d*Math.PI/180)];
const point=(b,x,y)=>[b[0]+x*v(b[2])[0]-y*v(b[2])[1],b[1]+x*v(b[2])[1]+y*v(b[2])[0]];
const size=[384,384],base=[192,192],offset=[144,98],frames={},results={};
const release=60,activationEnd=380,effects=['stroke','shards','barrier'];
for(let di=0;di<dirs.length;di++){
 const dir=dirs[di],diag=['se','ne','sw','nw'].includes(dir),side=['right','left'].includes(dir),back=['up','ne','nw'].includes(dir),mirror=['left','sw','nw'].includes(dir),sign=mirror?-1:1;
 const original=side?skin.side:back?skin.back:skin.front;
 let view=original,headSheet=atlas;
 if(diag){
  const n=back?'head-ne':'head-se',m=meta[n];headSheet=await loadImage(path.join(out,'source',n+'.png'));
  const move=(a,dx,dy)=>({...a,u:a.u+dx,v:a.v+dy});
  view={...original,head:{x:0,y:0,width:headSheet.width,height:headSheet.height,pivotX:m.pivot[0],pivotY:m.pivot[1],u:49,v:53},torso:move(original.torso,1,0),coat:move(original.coat,1,0),
   near:{upper:move(original.near.upper,-3,1),glove:move(original.near.glove,-3,1),thigh:move(original.near.thigh,-2,0),boot:move(original.near.boot,-1,0)},
   far:{upper:move(original.far.upper,3,-1),glove:move(original.far.glove,3,-1),thigh:move(original.far.thigh,2,0),boot:move(original.far.boot,1,0)}};
 }
 const tmp=path.join(out,'.source-'+dir),project=path.join(out,dir);fs.mkdirSync(tmp,{recursive:true});if(fs.existsSync(project))throw Error('project exists '+dir);
 const bones={root:[null,...base],hip:['root',192,166],chest:['hip',192,166]},parts=[];
 function add(id,parent,part,texture=atlas,delta=[0,0]){
  const c=createCanvas(part.width+2,part.height+2),ctx=c.getContext('2d');
  if(mirror){ctx.translate(part.width+2,0);ctx.scale(-1,1);}
  ctx.drawImage(texture,part.x,part.y,part.width,part.height,1,1,part.width,part.height);
  const u=part.u+delta[0],w=part.v+delta[1];
  bones[id]=[parent,offset[0]+(mirror?96-u:u),offset[1]+w];
  fs.writeFileSync(path.join(tmp,id+'.png'),c.toBuffer('image/png'));
  parts.push({id,path:id+'.png',pivot:[1+(mirror?part.width-part.pivotX:part.pivotX),1+part.pivotY],license:'Pixel Isekai resident Aila parts'});
 }
 function asset(id,parent,pos,license){
  bones[id]=[parent,...pos];fs.copyFileSync(path.join(out,'source',id+'.png'),path.join(tmp,id+'.png'));
  parts.push({id,path:id+'.png',pivot:meta[id].pivot,license});
 }
 for(const k of ['far','near']){
  const delta=side?[k==='far'?-2:2,0]:[0,0];add(k+'Thigh','root',view[k].thigh,atlas,delta);add(k+'Boot',k+'Thigh',view[k].boot,atlas,delta);
 }
 const brushLen=36-meta.brush.pivot[0];
 function arm(k){
  add(k+'Upper','chest',view[k].upper);add(k+'Glove',k+'Upper',view[k].glove);
  if(k==='near'){
   // Place the handle beneath the hand with hand as last occluding layer.
   const hand=bones.nearGlove,gg=view.near.glove;
   const dx=sign*(side?-6:5),dy=Math.max(2,gg.height-gg.pivotY-5);
   asset('brush','nearGlove',[hand[1]+dx,hand[2]+dy],'original Aila brush');const g=parts.pop(),h=parts.pop();parts.push(g,h);
  }
 }
 if(side||back||diag)arm('far');
 if(back)arm('near');
 if(!back)add('scarf','chest',view.scarf);
 add('coat','hip',view.coat);add('torso','chest',view.torso);
 if(back)add('scarf','chest',view.scarf);
 if(!side&&!back&&!diag)arm('far');
 add('head','chest',view.head,headSheet);if(!back)arm('near');
 const heading=[90,45,0,-45,-90,-135,180,135][di], [dx,dy]=v(heading);
 // All eight present different orientation: hand-root hierarchy remains physically attached.
 const aim=[34,15,-15,-42,-75,-138,-165,165][di];
 const times=[0,40,60,100,180,320,400];
 const actor={
  'chest.r':[0,sign*-2,sign*-5,sign*-3,sign*-1,0,0],
  'nearUpper.r':[sign*3,sign*-23,sign*-39,sign*-24,sign*-8,sign*3,sign*3],
  'nearGlove.r':[0,sign*-18,sign*-20,sign*-10,0,0,0],
  'farUpper.r':[0,sign*10,sign*20,sign*19,sign*8,0,0],
  'farGlove.r':[0,sign*6,sign*13,sign*12,sign*4,0,0],
  'head.r':[0,sign*-2,sign*3,sign*3,sign*1,0,0],
  'coat.r':[0,0,sign*-2,sign*1,0,0,0],
  'scarf.r':[0,sign*-2,sign*3,sign*3,sign*1,0,0],
 };
 actor['brush.r']=times.map((_,i)=>[sign===1?55:125,aim*.7,aim,aim+sign*20,sign===1?55:125,sign===1?55:125,sign===1?55:125][i]-actor['chest.r'][i]-actor['nearUpper.r'][i]-actor['nearGlove.r'][i]);
 const solved={};
 for(const id of ['root','hip','chest','nearUpper','nearGlove','brush']){
  const [parent,x,y]=bones[id],bp=parent?bones[parent]:[null,0,0],q=parent?solved[parent]:[0,0,0],w=point(q,x-bp[1],y-bp[2]);
  solved[id]=[...w,q[2]+(actor[id+'.r']?.[2]??0)];
 }
 const start=point(solved.brush,brushLen,0),target=[base[0]+dx*74,base[1]-22+dy*56];
 asset('stroke','root',start,'original textured brush stroke');
 asset('shards','root',target,'original broken pixel fragments');
 asset('barrier','root',[base[0],base[1]+6],'original textured shield arc');
 const barrierPart=parts.pop();parts.splice(0,0,barrierPart);
 asset('incoming','root',[base[0]+dx*54,base[1]-20+dy*36],'original fragment isolated as a demonstration of an incoming projectile, no gameplay asset or entity');
 asset('inscription','root',target,'original ruin inscription shard; fixed demonstration target only');
 const hl=parts.pop();parts.splice(0,0,hl);
 function make(kind){
  const duration=kind==='teach'?1280:kind==='cancel'?440:640,tracks=Object.fromEntries(Object.entries(actor).map(([k,vals])=>[k,times.map((t,i)=>[t,vals[i]])]));
  const set=(id,k,vals)=>tracks[id+'.'+k]=vals,hold=(id,s)=>{set(id,'scaleX',[[0,s]]);set(id,'scaleY',[[0,s]]);};
  hold('stroke',.65);hold('shards',.55);hold('barrier',.8);hold('inscription',.9);hold('incoming',1);
  set('incoming','alpha',kind==='ready'?[[0,1,'step'],[release,0,'step']]:[[0,0]]);
  set('incoming','x',[[0,0],[release,-dx*6]]);set('incoming','y',[[0,0],[release,-dy*6]]);
  set('inscription','alpha',[[0,kind==='teach'?1:0]]);
  for(const id of effects)set(id,'alpha',[[0,0]]);
  let event=[];
  if(kind!=='cancel'){
    event.push({name:'release',tick:release});
    set('stroke','r',[[0,heading-30],[release,heading-30],[180,heading+5]]);
    set('stroke','alpha',[[0,0,'step'],[release,1],[140,.9],[240,.1],[300,0,'step']]);
    set('stroke','scaleX',[[0,.4],[release,.45],[140,.75],[280,.85]]);
    set('stroke','scaleY',[[0,.4],[release,.45],[140,.75],[280,.85]]);
    set('barrier','alpha',[[0,0,'step'],[release,.7],[140,1],[260,.45],[activationEnd,0,'step']]);
    set('barrier','scaleX',[[0,.55],[release,.6],[140,1.05],[activationEnd,1.1]]);
    set('barrier','scaleY',[[0,.3],[release,.33],[140,.49],[activationEnd,.52]]);
    if(kind==='ready')event.push({name:'demo_clear',tick:release});
    if(kind==='teach'){
     event.push({name:'demo_inscription',tick:140});
     set('shards','alpha',[[0,0,'step'],[140,1],[240,.72],[360,.2],[activationEnd,0,'step']]);
     set('shards','r',[[0,0],[140,0],[activationEnd,18]]);
     set('shards','scaleX',[[0,.25],[140,.45],[320,.72]]);
     set('shards','scaleY',[[0,.25],[140,.45],[320,.72]]);
     // Teaching points back at the real inscription after the effect, without inventing a reward.
     for(const [k,extra] of Object.entries({'farUpper.r':[[520,sign*-14],[800,sign*-20],[1080,0],[1279,0]],'farGlove.r':[[520,sign*-12],[800,sign*-14],[1080,0],[1279,0]],'head.r':[[520,sign*5],[800,sign*5],[1080,0],[1279,0]]}))tracks[k].push(...extra);
    }
  } else {
    // Cancel before release: use only early keys, then return to initial pose.
    for(const [k,vals] of Object.entries(actor))tracks[k]=[[0,vals[0]],[40,vals[1]],[120,vals[0]],[439,vals[0]]];
    event=[{name:'cancel',tick:40}];
  }
  return {duration,loop:false,tracks,events:event};
 }
 const input={template:'custom',fps:25,parts,rig:{size,bones,layers:parts.map(p=>p.id)},clips:{teach_rewrite:make('teach'),rewrite_ready:make('ready'),rewrite_no_target:make('empty'),rewrite_cancel:make('cancel')}};
 const created=await command('new',{project,root:tmp,input});if(!created.ok)throw Error(JSON.stringify(created));const bound=await command('bind',{project,base:1});if(!bound.ok)throw Error(JSON.stringify(bound));
 const p=JSON.parse(fs.readFileSync(path.join(project,'project.json'))),images=Object.fromEntries(await Promise.all(p.parts.map(async a=>[a.id,await loadImage(path.join(project,a.texture))]))),sdk=review(p,images,createCanvas);
 if(sdk.issues.length||!sdk.metrics.frames)throw Error(JSON.stringify(sdk));
 const c=createCanvas(...size),ctx=c.getContext('2d'),receipt={sdk:sdk.metrics,heading,grip:[],releaseGapPx:0,clips:{}};
 frames[dir]={};
 const vis=(pose,id)=>pose.layers.some(l=>l.id===id&&l.color[3]>.001);
 const ref=sample(p,'teach_rewrite',0),foot=['nearBoot','farBoot'].map(id=>ref.bones[id].slice(0,2));
 for(const [name,clip] of Object.entries(p.clips)){
  const imgs=[],unique=new Set();
  let maxGrip=0,maxFoot=0,maxInscription=0;
  for(let t=0;t<clip.duration;t+=5){
   const q=sample(p,name,t),expected=point(q.bones.nearGlove,bones.brush[1]-bones.nearGlove[1],bones.brush[2]-bones.nearGlove[2]);
   maxGrip=Math.max(maxGrip,Math.hypot(expected[0]-q.bones.brush[0],expected[1]-q.bones.brush[1]));
   for(let n=0;n<2;n++){const z=q.bones[['nearBoot','farBoot'][n]];maxFoot=Math.max(maxFoot,Math.hypot(z[0]-foot[n][0],z[1]-foot[n][1]));}
   maxInscription=Math.max(maxInscription,Math.hypot(q.bones.inscription[0]-target[0],q.bones.inscription[1]-target[1]));
   if((t<release||name==='rewrite_cancel'||t>=activationEnd)&&effects.some(id=>vis(q,id)))throw Error('incorrect effect '+name+' '+t);
   if(vis(q,'incoming')!==(name==='rewrite_ready'&&t<release))throw Error('false incoming state '+name+' '+t);
   if((name!=='teach_rewrite'||t<140)&&vis(q,'shards'))throw Error('false demonstration shards '+name+' '+t);
   if(t===release&&name!=='rewrite_cancel'){
    const p0=point(q.bones.brush,brushLen,0);
    receipt.releaseGapPx=Math.max(receipt.releaseGapPx,Math.hypot(p0[0]-q.bones.stroke[0],p0[1]-q.bones.stroke[1]));
    if(!vis(q,'barrier')||!vis(q,'stroke'))throw Error('missing ready effect');
   }
   if(t%40===0){draw(ctx,p,images,q);const png=c.toBuffer('image/png');imgs.push(png.toString('base64'));unique.add(hash(png))}
  }
  if(Math.max(maxGrip,maxFoot,maxInscription,receipt.releaseGapPx)>1e-5)throw Error('anchor drift '+JSON.stringify({maxGrip,maxFoot,maxInscription,gap:receipt.releaseGapPx}));
  frames[dir][name]={frames:imgs,duration:clip.duration,fps:25};receipt.clips[name]={frames:imgs.length,unique:unique.size,maxGrip,maxFoot,maxInscription,events:clip.events};
 }
 results[dir]=receipt;fs.rmSync(tmp,{recursive:true,force:true});
}
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({source:src,sourceSha256:hash(fs.readFileSync(src)),fps:25,release,activationEnd,notes:'Activation-only preview, not gameplay barrier duration. Rewrite is protection and control, not damage. With or without targets barrier activates. Demonstration inscription is static.',outcomes:results},null,2)+'\n');
fs.writeFileSync(path.join(out,'.frames.json'),JSON.stringify(frames));console.log('D05-B10 eight directions',Object.keys(results).length,Object.values(results).reduce((n,x)=>n+x.sdk.frames,0),'review frames');
