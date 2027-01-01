import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import {createCanvas,loadImage} from '@napi-rs/canvas';import {runnerImport} from 'vite';import {command,review,sample,draw} from '../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),out=path.join(root,'bain'),source=path.join(root,'source'),meta=JSON.parse(fs.readFileSync(path.join(root,'parts-receipt.json'))),atlasPath='public/assets/actors/residents/15-parts.png',atlas=await loadImage(atlasPath);
globalThis.document={createElement:()=>createCanvas(1,1)};const {bindResidentSkin}=(await runnerImport(path.resolve('src/assets/atlases/hero-parts.ts'),{configFile:false})).module;const skin=bindResidentSkin(atlas,15);
const dirs=['down','se','right','ne','up','nw','left','sw'],frames={},results={},sha=b=>createHash('sha256').update(b).digest('hex'),rad=a=>a*Math.PI/180,point=(b,x,y)=>[b[0]+x*Math.cos(rad(b[2]))-y*Math.sin(rad(b[2])),b[1]+x*Math.sin(rad(b[2]))+y*Math.cos(rad(b[2]))];
fs.mkdirSync(out,{recursive:true});
for(const dir of dirs){
 const baseD02=JSON.parse(fs.readFileSync(path.join(root,'../D02',dir,'project.json'))),original=baseD02.clips.guard_question;
 const diagonal=['se','ne','sw','nw'].includes(dir),side=dir==='right'||dir==='left',back=['up','ne','nw'].includes(dir),mirror=['left','sw','nw'].includes(dir),sign=mirror?-1:1;
 let view=side?skin.side:back?skin.back:skin.front,head=atlas;
 if(diagonal){const id=back?'bain-ne':'bain-se';head=await loadImage(path.join(source,id+'.png'));const move=(p,dx,dy)=>({...p,u:p.u+dx,v:p.v+dy});view={...view,head:{x:0,y:0,width:head.width,height:head.height,pivotX:meta[id].pivot[0],pivotY:meta[id].pivot[1],u:49,v:53},torso:move(view.torso,1,0),coat:move(view.coat,1,0),scarf:move(view.scarf,1,0),near:{upper:move(view.near.upper,-3,1),glove:move(view.near.glove,-3,1),thigh:move(view.near.thigh,-2,0),boot:move(view.near.boot,-1,0)},far:{upper:move(view.far.upper,4,-1),glove:move(view.far.glove,4,-1),thigh:move(view.far.thigh,2,0),boot:move(view.far.boot,1,0)}};}
 const tmp=path.join(root,'.source-bain-'+dir),project=path.join(out,dir);fs.mkdirSync(tmp,{recursive:true});if(fs.existsSync(project))throw Error('project exists');
 const bones={root:[null,48,94],hip:['root',48,67],chest:['hip',48,67]},parts=[];
 function add(id,parent,q,at=null,sheet=atlas){const cv=createCanvas(q.width+2,q.height+2),ctx=cv.getContext('2d');ctx.imageSmoothingEnabled=false;if(mirror){ctx.translate(q.width+2,0);ctx.scale(-1,1);}ctx.drawImage(sheet,q.x,q.y,q.width,q.height,1,1,q.width,q.height);const [u,v]=at??[q.u,q.v];bones[id]=[parent,mirror?96-u:u,v];fs.writeFileSync(path.join(tmp,id+'.png'),cv.toBuffer('image/png'));parts.push({id,path:id+'.png',pivot:[1+(mirror?q.width-q.pivotX:q.pivotX),1+q.pivotY],license:'Pixel Isekai original Bain parts/new true angles'});}
 for(const k of ['far','near']){const d=side?(k==='far'?-2.5:2.5):0,t=view[k].thigh,b=view[k].boot;add(k+'Thigh','root',t,[t.u+d,t.v]);add(k+'Boot',k+'Thigh',b,[b.u+d,b.v]);}
 function arm(k){add(k+'Upper','chest',view[k].upper);if(k==='near'){const g=view.near.glove;add('sword',k+'Glove',view.weapons.apprentice_sword,[g.u,g.v+g.height-g.pivotY-3],skin.sheet);}add(k+'Glove',k+'Upper',view[k].glove);}
 if(side||back||diagonal)arm('far');if(back)arm('near');if(!back)add('scarf','chest',view.scarf);add('coat','hip',view.coat);add('torso','chest',view.torso);if(back)add('scarf','chest',view.scarf);if(!side&&!back&&!diagonal)arm('far');add('head','chest',view.head,null,head);if(!back)arm('near');
 // Exact D02 authored guard source as a starting point; Bain scan is a smaller, distinct gesture.
 const tracks={};for(const [k,rows] of Object.entries(original.tracks)){const factor=k.startsWith('far')?.42:k==='head.r'?1.15:k==='chest.r'?.65:1;tracks[k]=rows.map(([t,x,...r])=>[t,x*factor,...r]);}
 // Weapon stays pointed down while scanning; suppress any exaggerated enquiry gesture.
 const stand={};for(const [k,a] of Object.entries(tracks)){const initial=a[0][1];stand[k]=[[0,initial],[400,initial+(k==='head.r'?sign*2:k==='chest.y'?-.3:0)],[800,initial],[1200,initial+(k==='head.r'?-sign*2:k==='chest.y'?-.3:0)],[1600,initial]];}
 const input={template:'custom',fps:25,parts,rig:{size:[96,116],bones,layers:parts.map(q=>q.id)},clips:{stand_guard:{duration:1600,loop:true,tracks:stand},scan_alert:{duration:original.duration,loop:false,tracks}}};
 const made=await command('new',{project,root:tmp,input});if(!made.ok)throw Error(JSON.stringify(made));const bound=await command('bind',{project,base:1});if(!bound.ok)throw Error(JSON.stringify(bound));
 const j=JSON.parse(fs.readFileSync(path.join(project,'project.json'))),images=Object.fromEntries(await Promise.all(j.parts.map(async a=>[a.id,await loadImage(path.join(project,a.texture))]))),sdk=review(j,images,createCanvas);if(sdk.issues.length)throw Error(JSON.stringify(sdk));
 const cv=createCanvas(...j.rig.size),ctx=cv.getContext('2d'),receipts={};frames[dir]={};
 for(const [name,c] of Object.entries(j.clips)){
  const first=sample(j,name,0),imgs=[],unique=new Set();let drift=0,grip=0,gap=Infinity;
  for(let t=0;t<c.duration;t+=40){const p=sample(j,name,t);for(const f of ['nearBoot','farBoot'])drift=Math.max(drift,Math.hypot(first.bones[f][0]-p.bones[f][0],first.bones[f][1]-p.bones[f][1]));
   const hand=point(p.bones.nearGlove,0,view.near.glove.height-view.near.glove.pivotY-3);grip=Math.max(grip,Math.hypot(hand[0]-p.bones.sword[0],hand[1]-p.bones.sword[1]));gap=Math.min(gap,94-point(p.bones.sword,0,-view.weapons.apprentice_sword.tipLength)[1]);
   draw(ctx,j,images,p);const b=cv.toBuffer('image/png');unique.add(sha(b));imgs.push(b.toString('base64'));
  }
  if(drift>1e-5||grip>1e-5||gap<0)throw Error(JSON.stringify({dir,name,drift,grip,gap}));
  frames[dir][name]={frames:imgs,duration:c.duration,fps:25};receipts[name]={frames:imgs.length,unique:unique.size,drift,grip,minTipGroundGap:gap};
 }
 results[dir]={sdk:sdk.metrics,sourceD02TrackSha:sha(Buffer.from(JSON.stringify(original.tracks))),clips:receipts};fs.rmSync(tmp,{recursive:true});
}
fs.writeFileSync(path.join(out,'.frames.json'),JSON.stringify(frames));fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({source:atlasPath,base:'47da8f0c1a74f5155777cb5a20b508cdb3e2a98d',reuses:'D02 guard_question track actual existing native source; no patrol rule change',directions:results},null,2)+'\n');console.log('D10 Bain 8 editable direction projects');
