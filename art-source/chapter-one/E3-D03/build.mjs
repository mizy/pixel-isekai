import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {runnerImport} from 'vite';
import {command,review,sample,draw} from '../../../../mz-animate/sdk/index.mjs';
const out=path.dirname(fileURLToPath(import.meta.url)),source=path.join(out,'source');
const src='public/assets/actors/residents/4-parts.png',atlas=await loadImage(src);
const {bindResidentSkin}=(await runnerImport(path.resolve('src/assets/atlases/hero-parts.ts'),{configFile:false})).module;
globalThis.document={createElement:()=>createCanvas(1,1)};
const skin=bindResidentSkin(atlas,4),meta=JSON.parse(fs.readFileSync(path.join(out,'parts-receipt.json')));
const dirs=['down','se','right','ne','up','nw','left','sw'],size=[384,384],base=[192,192],offset=[144,98];
const rad=d=>d*Math.PI/180,deg=r=>r*180/Math.PI;
function point(b,x,y){const a=rad(b[2]);return [b[0]+x*Math.cos(a)-y*Math.sin(a),b[1]+x*Math.sin(a)+y*Math.cos(a)];}
const hash=b=>createHash('sha256').update(b).digest('hex');
const scale=[56/117,50/117],hit=560,stop=800;
const results={},frames={};
const cfg={
 down:{contact:[1,11],angle:12,raise:[-8,-7],rest:[1,9],squash:.72},
 se:{contact:[6,7],angle:3,raise:[-5,-10],rest:[2,10],squash:.88},
 right:{contact:[8,2],angle:-5,raise:[-5,-11],rest:[3,10],squash:1},
 ne:{contact:[6,-6],angle:-22,raise:[-5,-10],rest:[3,8],squash:.88},
 up:{contact:[1,-8],angle:-35,raise:[-6,-8],rest:[1,8],squash:.72},
};
const round=v=>Math.round(v*1e8)/1e8;
for(const dir of dirs){
 const mirror=['left','sw','nw'].includes(dir),sign=mirror?-1:1;
 const canonical=({left:'right',sw:'se',nw:'ne'})[dir]??dir,config=cfg[canonical];
 const diagonal=['se','ne'].includes(canonical),side=canonical==='right',back=['up','ne'].includes(canonical);
 const old=side?skin.side:back?skin.back:skin.front;
 let view=old,headAtlas=atlas;
 if(diagonal){
  headAtlas=await loadImage(path.join(source,back?'head-ne.png':'head-se.png'));
  const move=(p,dx,dy)=>({...p,u:p.u+dx,v:p.v+dy});
  view={...old,head:{x:0,y:0,width:headAtlas.width,height:headAtlas.height,pivotX:headAtlas.width/2,pivotY:headAtlas.height-2,u:49,v:53},torso:move(old.torso,1,0),coat:move(old.coat,1,0),
   near:{upper:move(old.near.upper,-3,1),glove:move(old.near.glove,-3,1),thigh:move(old.near.thigh,-2,0),boot:move(old.near.boot,-1,0)},
   far:{upper:move(old.far.upper,3,-1),glove:move(old.far.glove,3,-1),thigh:move(old.far.thigh,2,0),boot:move(old.far.boot,1,0)}};
 }
 const tmp=path.join(out,'.source-'+dir),project=path.join(out,dir);fs.mkdirSync(tmp,{recursive:true});if(fs.existsSync(project))throw Error('project exists '+dir);
 const bones={root:[null,...base],hip:['root',192,166],chest:['hip',192,166]},parts=[];
 function add(id,parent,p,at=null,texture=atlas){
  const c=createCanvas(p.width+2,p.height+2),ctx=c.getContext('2d');ctx.imageSmoothingEnabled=false;
  if(mirror){ctx.translate(p.width+2,0);ctx.scale(-1,1);}
  ctx.drawImage(texture,p.x,p.y,p.width,p.height,1,1,p.width,p.height);
  const [u,w]=at??[p.u,p.v],px=1+(mirror?p.width-p.pivotX:p.pivotX);
  bones[id]=[parent,offset[0]+(mirror?96-u:u),offset[1]+w];
  fs.writeFileSync(path.join(tmp,id+'.png'),c.toBuffer('image/png'));
  parts.push({id,path:id+'.png',pivot:[px,1+p.pivotY],license:'Pixel Isekai own Geln resident parts'});
 }
 function prop(id,parent,anchor,pivot=null,flip=false){
  const img=fs.readFileSync(path.join(source,id+'.png')),p=meta[id];
  if(flip){const tex=awaitImage[id];const c=createCanvas(tex.width,tex.height),x=c.getContext('2d');x.translate(tex.width,0);x.scale(-1,1);x.drawImage(tex,0,0);fs.writeFileSync(path.join(tmp,id+'.png'),c.toBuffer('image/png'));}
  else fs.writeFileSync(path.join(tmp,id+'.png'),img);
  bones[id]=[parent,...anchor];const pv=pivot??p.pivot;
  parts.push({id,path:id+'.png',pivot:flip?[p.size[0]-pv[0],pv[1]]:pv,license:id==='anvil'||id==='hearth'?'Pixel Isekai original scene prop':'Pixel Isekai original new cutout'});
 }
 const awaitImage={hammer:await loadImage(path.join(source,'hammer.png')),sparks:await loadImage(path.join(source,'sparks.png'))};
 // Feet planted, independent diagonal offsets; no position tracks on root or legs.
 for(const k of ['far','near']){
  const th=view[k].thigh,boot=view[k].boot,d=side?(k==='far'?-2:2):0;
  add(k+'Thigh','root',th,[th.u+d,th.v]);add(k+'Boot',k+'Thigh',boot,[boot.u+d,boot.v]);
 }
 // Keep character part ordering from resident painter, then order the original prop by depth.
 function arm(k){add(k+'Upper','chest',view[k].upper);add(k+'Glove',k+'Upper',view[k].glove);}
 if(side||back||diagonal)arm('far');
 if(back)arm('near');
 if(!back)add('scarf','chest',view.scarf);
 add('coat','hip',view.coat);add('torso','chest',view.torso);
 if(back)add('scarf','chest',view.scarf);
 if(!side&&!back&&!diagonal)arm('far');
 add('head','chest',view.head,null,headAtlas);if(!back)arm('near');
 const gripLocal=[0,view.near.glove.height-view.near.glove.pivotY-3];
 const sh=bones.nearUpper.slice(1),w=bones.nearGlove.slice(1);
 const armVec=[w[0]-sh[0],w[1]-sh[1]],L1=Math.hypot(...armVec),L2=gripLocal[1];
 const a0=deg(Math.atan2(armVec[1],armVec[0])),b0=90;
 const hammerScale=config.squash;
 // The anvil station is fixed first: contact grip offset is part of the authored stance.
 // Anvil top is the original visible metal surface and does not follow the animated hammer.
 const hammerFace=[sign*(meta.hammer.strikeFace[0]-meta.hammer.pivot[0])*hammerScale,meta.hammer.strikeFace[1]-meta.hammer.pivot[1]];
 const fixedGrip=[sh[0]+sign*config.contact[0],sh[1]+config.contact[1]];
 const target=point([...fixedGrip,sign*config.angle],...hammerFace);
 const hammerRest=[w[0]+gripLocal[0],w[1]+gripLocal[1]];
 prop('hammer','nearGlove',hammerRest,null,mirror);
 // Original anvil geometry: stationary, in front of / beside / behind actor according to the direction.
 prop('anvil','root',target,meta.anvil.strikeTop);
 const hearthAt=[base[0]-sign*62,base[1]-62];
 prop('hearth','root',hearthAt,[93,145]);
 const hearthScale=.55,fp=meta.firePulse.sourceBounds;
 prop('firePulse','root',[hearthAt[0]+(fp[0]-93)*hearthScale,hearthAt[1]+(fp[1]-145)*hearthScale]);
 prop('sparks','root',target,null,mirror);
 const actorLayer=parts.map(p=>p.id).filter(id=>!['anvil','hearth','sparks','hammer','firePulse'].includes(id));
 // At the anvil's rear, the body can occlude the anvil; the contact-facing tool remains visible.
 const layers=back?['hearth','firePulse','anvil',...actorLayer,'hammer','sparks']:['hearth','firePulse',...actorLayer,'anvil','hammer','sparks'];
 const times=[0,120,280,400,480,520,560,600,680,800,1000,1160];
 const offsets=[config.rest,config.rest,config.raise,config.raise,[config.contact[0]*.5-4,config.contact[1]*.55-4],[config.contact[0]*.8-2,config.contact[1]*.8-2],config.contact,[config.contact[0]*.8,config.contact[1]-4],[config.contact[0]*.65,config.contact[1]-3],config.rest,config.rest,config.rest];
 const angles=[-35,-40,-120,-112,-74,-40,config.angle,config.angle-24,config.angle-15,-35,-35,-35].map(a=>sign*a);
 const lean=[0,0,-2,-3,2,4,4,2,1,0,0,0].map(a=>sign*a);
 const regs={};
 function set(id,arr){regs[id]=times.map((t,i)=>[t,round(arr[i])]);}
 set('chest.r',lean);
 const upper=[],glove=[],hammer=[];
 for(let i=0;i<times.length;i++){
  const chest=[bones.chest[1],bones.chest[2],lean[i]];
  const shoulder=point(chest,sh[0]-bones.chest[1],sh[1]-bones.chest[2]);
  const [gx,gy]=offsets[i],dest=times[i]===hit?fixedGrip:[sh[0]+sign*gx,sh[1]+gy];
  const dx=dest[0]-shoulder[0],dy=dest[1]-shoulder[1],r=Math.hypot(dx,dy);
  if(r>L1+L2-.05||r<Math.abs(L1-L2)+.05)throw Error('unreachable '+dir+' '+times[i]+' '+r+' '+L1+' '+L2);
  const phi=Math.atan2(dy,dx),elbowSign=sign;
  const theta1=phi+elbowSign*Math.acos((r*r+L1*L1-L2*L2)/(2*r*L1));
  const ex=shoulder[0]+L1*Math.cos(theta1),ey=shoulder[1]+L1*Math.sin(theta1);
  const theta2=Math.atan2(dest[1]-ey,dest[0]-ex);
  const absUpper=deg(theta1)-a0,absGlove=deg(theta2)-b0;
  upper.push(absUpper-lean[i]);glove.push(absGlove-absUpper);hammer.push(angles[i]-absGlove);
 }
 // unwrap rotations so interpolator takes the continuous physical swing.
 function unwrap(a){for(let i=1;i<a.length;i++){while(a[i]-a[i-1]>180)a[i]-=360;while(a[i]-a[i-1]<-180)a[i]+=360;}return a;}
 set('nearUpper.r',unwrap(upper));set('nearGlove.r',unwrap(glove));set('hammer.r',unwrap(hammer));
 set('farUpper.r',[0,0,sign*6,sign*8,sign*-4,sign*-7,sign*-8,sign*-4,sign*-2,0,0,0]);
 set('farGlove.r',[0,0,sign*4,sign*6,sign*-3,sign*-5,sign*-5,sign*-3,0,0,0,0]);
 set('head.r',[0,0,sign*-1,sign*-2,sign*1,sign*2,sign*3,sign*1,0,0,0,0]);
 const staticTracks={
  'hammer.scaleX':[[0,hammerScale]],'hammer.scaleY':[[0,1]],
  'anvil.scaleX':[[0,scale[0]]],'anvil.scaleY':[[0,scale[1]]],
  'hearth.scaleX':[[0,.55]],'hearth.scaleY':[[0,.55]],
  'firePulse.scaleX':[[0,.55]],'firePulse.scaleY':[[0,.55]],
  'firePulse.alpha':[[0,0,'step'],[hit,.82],[600,.67],[680,.18],[stop,0,'step']],
  'sparks.alpha':[[0,0,'step'],[hit,1],[600,.86],[680,.25],[stop,0,'step']],
  'sparks.scaleX':[[0,.64],[hit,.64],[680,.90],[stop,.95]],
  'sparks.scaleY':[[0,.64],[hit,.64],[680,.90],[stop,.95]],
 };
 // Canceled action returns from the lifted pose without ever moving the station or spawning sparks.
 const cancelTracks={};
 for(const [k,a] of Object.entries(regs)){
  const v=a[0][1],up=a[2][1];cancelTracks[k]=[[0,v],[280,up],[440,up],[760,v]];
 }
 const input={template:'custom',fps:25,parts,rig:{size,bones,layers},clips:{
  forge_strike:{duration:1200,loop:false,tracks:{...regs,...staticTracks},events:[{name:'hammer_contact',tick:hit},{name:'forge_pulse',tick:hit}]},
  forge_cancel:{duration:800,loop:false,tracks:{...cancelTracks,...staticTracks,'sparks.alpha':[[0,0]],'firePulse.alpha':[[0,0]]},events:[{name:'cancel',tick:440}]}
 }};
 const created=await command('new',{project,root:tmp,input});if(!created.ok)throw Error(JSON.stringify(created));
 const bound=await command('bind',{project,base:1});if(!bound.ok)throw Error(JSON.stringify(bound));
 const p=JSON.parse(fs.readFileSync(path.join(project,'project.json'))),images=Object.fromEntries(await Promise.all(p.parts.map(async a=>[a.id,await loadImage(path.join(project,a.texture))])));
 const sdk=review(p,images,createCanvas);if(sdk.issues.length||!sdk.metrics.frames)throw Error(JSON.stringify(sdk));
 const visible=(pose,id)=>pose.layers.some(l=>l.id===id&&l.color[3]>.001);
 const contact=sample(p,'forge_strike',hit),strike=point(contact.bones.hammer,...hammerFace),gap=Math.hypot(strike[0]-target[0],strike[1]-target[1]);
 if(gap>1e-5)throw Error('hammer contact gap '+dir+' '+gap);
 const before=sample(p,'forge_strike',hit-40),after=sample(p,'forge_strike',hit+40);
 const previous=point(before.bones.hammer,...hammerFace),next=point(after.bones.hammer,...hammerFace);
 if(!(previous[1]<target[1]&&next[1]<target[1]))throw Error('incorrect contact trajectory '+dir+' '+JSON.stringify({previous,next,target}));
 if(!visible(contact,'sparks')||!visible(contact,'firePulse'))throw Error('missing actual contact effects '+dir);
 const c=createCanvas(...size),ctx=c.getContext('2d'),clips={};frames[dir]={};
 for(const [name,clip] of Object.entries(p.clips)){
  const imgs=[],unique=new Set(),ankles=sample(p,name,0),minGap=Infinity;
  let drift=0,gripGap=0,earlySparks=0,minOtherGap=Infinity,contactFrames=0;
  for(let t=0;t<clip.duration;t+=40){
   const pose=sample(p,name,t);
   for(const boot of ['nearBoot','farBoot'])drift=Math.max(drift,Math.hypot(pose.bones[boot][0]-ankles.bones[boot][0],pose.bones[boot][1]-ankles.bones[boot][1]));
   const atFace=point(pose.bones.hammer,...hammerFace),separation=Math.hypot(atFace[0]-target[0],atFace[1]-target[1]);
   if(name==='forge_strike'&&t===hit)contactFrames++;else minOtherGap=Math.min(minOtherGap,separation);
   const wrist=point(pose.bones.nearGlove,...gripLocal);
   gripGap=Math.max(gripGap,Math.hypot(wrist[0]-pose.bones.hammer[0],wrist[1]-pose.bones.hammer[1]));
   if((name!=='forge_strike'||t<hit||t>=stop)&&(visible(pose,'sparks')||visible(pose,'firePulse')))earlySparks++;
   draw(ctx,p,images,pose);const png=c.toBuffer('image/png');unique.add(hash(png));imgs.push(png.toString('base64'));
  }
  if(drift>1e-5||gripGap>1e-5||earlySparks||minOtherGap<1)throw Error(JSON.stringify({dir,name,drift,gripGap,earlySparks}));
  frames[dir][name]={frames:imgs,duration:clip.duration,fps:25};clips[name]={frames:imgs.length,unique:unique.size,drift,gripGap,earlySparks,minOtherGap,contactFrames};
 }
 results[dir]={sdk:sdk.metrics,target,hammerFace,atContact:strike,contactGapPx:gap,before:previous,after:next,clips};
 fs.rmSync(tmp,{recursive:true,force:true});
}
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({source:src,sourceSha256:hash(fs.readFileSync(src)),fps:25,contact:hit,clear:stop,anvilOriginal:'smithy_v2_anvil.webp',hearthOriginal:'smithy_v2_hearth.webp',directions:results},null,2)+'\n');
fs.writeFileSync(path.join(out,'.frames.json'),JSON.stringify(frames));
console.log('E3-D03 eight direction editable projects',Object.keys(results).length);
