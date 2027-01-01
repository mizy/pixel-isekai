import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {runnerImport} from 'vite';
import {command,review,sample,draw} from '../../../../mz-animate/sdk/index.mjs';
const out=path.dirname(fileURLToPath(import.meta.url));
const src='public/assets/actors/residents/5-parts.png';
const atlas=await loadImage(src),targetAtlas=await loadImage('public/assets/monsters/slime.png');
const targetCell=createCanvas(72,96);targetCell.getContext('2d').drawImage(targetAtlas,0,0,72,96,0,0,72,96);
const td=targetCell.getContext('2d').getImageData(0,0,72,96).data;let bx=72,by=96,bX=0,bY=0;for(let y=0;y<96;y++)for(let x=0;x<72;x++)if(td[(y*72+x)*4+3]>24){bx=Math.min(bx,x);by=Math.min(by,y);bX=Math.max(bX,x);bY=Math.max(bY,y)}const targetImg=createCanvas(bX-bx+5,bY-by+5);targetImg.getContext('2d').drawImage(targetCell,bx,by,bX-bx+1,bY-by+1,2,2,bX-bx+1,bY-by+1);
const {bindResidentSkin}=(await runnerImport(path.resolve('src/assets/atlases/hero-parts.ts'),{configFile:false})).module;
globalThis.document={createElement:()=>createCanvas(1,1)};
const skin=bindResidentSkin(atlas,5),effectMeta=JSON.parse(fs.readFileSync(path.join(out,'parts-receipt.json')));
const dirs=['down','se','right','ne','up','nw','left','sw'];
const effectParts=['charge','projectile','tail','impact','embers','smoke'];
const v=(deg)=>[Math.cos(deg*Math.PI/180),Math.sin(deg*Math.PI/180)];
const hash=b=>createHash('sha256').update(b).digest('hex');
const results={},frames={},size=[384,384],base=[192,192],offset=[144,98];
const release=80,hit=520,maxFlightEnd=1230,hitClear=900;
function point(bone,offsetX,offsetY){const a=bone[2]*Math.PI/180;return [bone[0]+offsetX*Math.cos(a)-offsetY*Math.sin(a),bone[1]+offsetX*Math.sin(a)+offsetY*Math.cos(a)];}
for(let di=0;di<dirs.length;di++){
 const dir=dirs[di],diagonal=['se','ne','sw','nw'].includes(dir),side=['right','left'].includes(dir),back=['up','ne','nw'].includes(dir),mirror=['left','sw','nw'].includes(dir);
 const baseView=side?skin.side:back?skin.back:skin.front;
 let view=baseView,headSheet=atlas;
 if(diagonal){
  headSheet=await loadImage(path.join(out,'source',back?'head-ne.png':'head-se.png'));
  const move=(p,dx,dy)=>({...p,u:p.u+dx,v:p.v+dy});
  view={...baseView,head:{x:0,y:0,width:headSheet.width,height:headSheet.height,pivotX:28,pivotY:35,u:49,v:53},torso:move(baseView.torso,1,0),coat:move(baseView.coat,1,0),
   near:{upper:move(baseView.near.upper,-3,1),glove:move(baseView.near.glove,-3,1),thigh:move(baseView.near.thigh,-2,0),boot:move(baseView.near.boot,-1,0)},
   far:{upper:move(baseView.far.upper,3,-1),glove:move(baseView.far.glove,3,-1),thigh:move(baseView.far.thigh,2,0),boot:move(baseView.far.boot,1,0)}};
 }
 const tmp=path.join(out,'.source-'+dir),project=path.join(out,dir);fs.mkdirSync(tmp,{recursive:true});if(fs.existsSync(project))throw Error('project exists '+dir);
 const bones={root:[null,...base],hip:['root',192,166],chest:['hip',192,166]},parts=[];
 function add(id,parent,part,at=null,texture=atlas){
  const c=createCanvas(part.width+2,part.height+2),ctx=c.getContext('2d');ctx.imageSmoothingEnabled=false;
  if(mirror){ctx.translate(part.width+2,0);ctx.scale(-1,1);}
  ctx.drawImage(texture,part.x,part.y,part.width,part.height,1,1,part.width,part.height);
  const [u,w]=at??[part.u,part.v],px=1+(mirror?part.width-part.pivotX:part.pivotX);
  bones[id]=[parent,offset[0]+(mirror?96-u:u),offset[1]+w];
  fs.writeFileSync(path.join(tmp,id+'.png'),c.toBuffer('image/png'));
  parts.push({id,path:id+'.png',pivot:[px,1+part.pivotY],license:'Pixel Isekai own Luna parts'});
 }
 for(const k of ['far','near']){
  const d=side?(k==='far'?-2:2):0,th=view[k].thigh,boot=view[k].boot;
  add(k+'Thigh','root',th,[th.u+d,th.v]);add(k+'Boot',k+'Thigh',boot,[boot.u+d,boot.v]);
 }
 const handOffset=view.near.glove.height-view.near.glove.pivotY-3;
 const staffLength=view.starStaff.tipLength;
 function arm(k){
  add(k+'Upper','chest',view[k].upper);
  if(k==='near'){const g=view.near.glove;add('staff',k+'Glove',view.starStaff,[g.u,g.v+handOffset],skin.sheet);}
  add(k+'Glove',k+'Upper',view[k].glove);
 }
 if(side||back||diagonal)arm('far');
 if(back)arm('near');
 if(!back)add('scarf','chest',view.scarf);
 add('coat','hip',view.coat);add('torso','chest',view.torso);
 if(back)add('scarf','chest',view.scarf);
 if(!side&&!back&&!diagonal)arm('far');
 add('head','chest',view.head,null,headSheet);
 if(!back)arm('near');
 const sign=mirror?-1:1;
 // Angle for the projectile is real independent orientation; staff stays above ground and may point obliquely.
 const angle=[90,45,0,-45,-90,-135,180,135][di],desired=[140,112,80,36,5,-36,-80,-112][di];
 const canonical=mirror?-desired:desired;
 const actorTimes=[0,40,80,120,200,320];
 const actorValues={
  'chest.r':[0,sign*-2,sign*-4,sign*-2,0,0],
  'nearUpper.r':[sign*4,sign*-22,sign*-38,sign*-22,sign*4,sign*4],
  'nearGlove.r':[sign*-4,sign*-13,sign*-26,sign*-15,sign*-4,sign*-4],
  'farUpper.r':[0,sign*8,sign*14,sign*6,0,0],
  'farGlove.r':[0,sign*5,sign*9,sign*4,0,0],
  'head.r':[0,sign*-2,sign*3,sign*2,0,0],
  'scarf.r':[0,sign*2,sign*5,sign*-3,sign*1,0],
  'coat.r':[0,0,sign*-2,sign*1,0,0],
 };
 actorValues['staff.r']=actorTimes.map((_,i)=>{
  const aiming=[sign*18,desired*.55,desired,desired*.6,sign*18,sign*18][i];
  return aiming-actorValues['chest.r'][i]-actorValues['nearUpper.r'][i]-actorValues['nearGlove.r'][i];
 });
 // Analytic world-space staff tip, derived from the same parent chain and release keys.
 const solved={};
 for(const id of ['root','hip','chest','nearUpper','nearGlove','staff']){
  const [parent,x,y]=bones[id],bp=parent?bones[parent]:[null,0,0],p=parent?solved[parent]:[0,0,0];
  const [wx,wy]=point(p,x-bp[1],y-bp[2]);
  solved[id]=[wx,wy,p[2]+(actorValues[id+'.r']?.[2]??0)];
 }
 const start=point(solved.staff,0,-staffLength),[dx,dy]=v(angle);
 const target=[start[0]+dx*86,start[1]+dy*86],end=[start[0]+dx*123,start[1]+dy*123];
 bones.charge=['staff',bones.staff[1],bones.staff[2]-staffLength];
 bones.projectile=['root',...start];bones.tail=['projectile',start[0]-12,start[1]];
 bones.dummy=['root',...target];bones.impact=['root',...target];bones.embers=['root',...target];bones.smoke=['root',...target];
 fs.writeFileSync(path.join(tmp,'dummy.png'),targetImg.toBuffer('image/png'));
 parts.push({id:'dummy',path:'dummy.png',pivot:[targetImg.width/2,targetImg.height/2],license:'Pixel Isekai existing slime, stationary demo target only'});
 for(const id of effectParts){
  fs.copyFileSync(path.join(out,'source',id+'.png'),path.join(tmp,id+'.png'));
  parts.push({id,path:id+'.png',pivot:effectMeta[id].pivot,license:'Pixel Isekai original fire textured effect'});
 }
 const baseTracks=()=>Object.fromEntries(Object.entries(actorValues).map(([k,x])=>[k,actorTimes.map((t,i)=>[t,x[i]])]));
 function make(kind){
  const duration=kind==='hit'?960:kind==='miss'?1280:320;
  const tracks=baseTracks(),event=kind==='hit'?[{name:'release',tick:release},{name:'contact',tick:hit}]:kind==='miss'?[{name:'release',tick:release}]:[{name:'cancel',tick:40}];
  const set=(id,k,arr)=>tracks[id+'.'+k]=arr;
  const hold=(id,scale)=>{set(id,'scaleX',[[0,scale]]);set(id,'scaleY',[[0,scale]]);};
  for(const id of effectParts){hold(id,.25);set(id,'alpha',[[0,0]]);}
  hold('dummy',.68);
  set('dummy','alpha',[[0,kind==='hit'?1:0]]);
  if(kind==='hit'){
   set('dummy','x',[[0,0],[hit,0],[600,dx*2],[720,0]]);
   set('dummy','y',[[0,0],[hit,0],[600,dy*2],[720,0]]);
  }
  set('charge','alpha',kind==='cancel'?[[0,.45],[40,.75],[80,.0,'step']]:[[0,.42],[40,1,'step'],[80,0,'step']]);
  hold('charge',.25);set('charge','r',[[0,0],[80,24]]);
  set('projectile','r',[[0,angle]]);
  set('impact','r',[[0,angle]]);
  if(kind!=='cancel'){
   const landing=kind==='hit'?hit:maxFlightEnd,finish=kind==='hit'?target:end;
   set('projectile','x',[[0,0],[release,0,'linear'],[landing,finish[0]-start[0],'step']]);
   set('projectile','y',[[0,0],[release,0,'linear'],[landing,finish[1]-start[1],'step']]);
   set('projectile','alpha',kind==='hit'?[[0,0,'step'],[release,1,'step'],[hit,0,'step']]:[[0,0,'step'],[release,1],[1180,1],[maxFlightEnd,0,'step']]);
   set('tail','alpha',kind==='hit'?[[0,0,'step'],[release,0],[160,.72,'step'],[hit,0,'step']]:[[0,0,'step'],[release,0],[160,.72],[1180,.72],[maxFlightEnd,0,'step']]);
  }
  if(kind==='hit'){
   set('impact','alpha',[[0,0,'step'],[hit,1],[600,.84],[720,.13],[hitClear,0,'step']]);
   set('impact','scaleX',[[0,.20],[hit,.20],[600,.34],[720,.36],[hitClear,.40]]);
   set('impact','scaleY',[[0,.20],[hit,.20],[600,.34],[720,.36],[hitClear,.40]]);
   set('embers','alpha',[[0,0,'step'],[hit,.55],[620,.9],[760,.30],[hitClear,0,'step']]);
   set('embers','x',[[0,0],[hit,0],[hitClear,dx*7]]);set('embers','y',[[0,0],[hit,0],[hitClear,dy*7-4]]);
   set('smoke','alpha',[[0,0,'step'],[hit,0],[640,.45],[760,.25],[hitClear,0,'step']]);
   set('smoke','y',[[0,0],[hit,0],[hitClear,-8]]);
  }
  return {duration,loop:false,tracks,events:event};
 }
 const input={template:'custom',fps:25,parts,rig:{size,bones,layers:parts.map(p=>p.id)},clips:{fire_hit:make('hit'),fire_miss:make('miss'),fire_cancel:make('cancel')}};
 const created=await command('new',{project,root:tmp,input});if(!created.ok)throw Error(JSON.stringify(created));
 const bound=await command('bind',{project,base:1});if(!bound.ok)throw Error(JSON.stringify(bound));
 const p=JSON.parse(fs.readFileSync(path.join(project,'project.json'))),images=Object.fromEntries(await Promise.all(p.parts.map(async a=>[a.id,await loadImage(path.join(project,a.texture))])));
 const sdk=review(p,images,createCanvas);if(sdk.issues.length||!sdk.metrics.frames)throw Error(JSON.stringify(sdk));
 const at=sample(p,'fire_hit',release),tip=point(at.bones.staff,0,-staffLength),gap=Math.hypot(tip[0]-at.bones.projectile[0],tip[1]-at.bones.projectile[1]);
 if(gap>1e-5)throw Error('release anchor gap '+gap);
 frames[dir]={};
 const receipt={sdk:sdk.metrics,releaseGapPx:gap,tip,projectileDirection:angle,contact:target,clips:{}};
 const c=createCanvas(...size),ctx=c.getContext('2d');
 for(const [name,clip] of Object.entries(p.clips)){
  const imgs=[],unique=new Set(),counts={contact:0,release:0};
  for(const e of clip.events||[])if(e.name in counts)counts[e.name]++;
  const visible=(pose,id)=>pose.layers.some(l=>l.id===id&&l.color[3]>.001);
  for(let t=0;t<clip.duration;t+=40){
   const pose=sample(p,name,t);
   if(t<release&&visible(pose,'projectile'))throw Error('early release '+name+' '+t);
   if((name!=='fire_hit'||t<hit)&&['impact','embers','smoke'].some(id=>visible(pose,id)))throw Error('early/false impact '+name+' '+t);
   if(name==='fire_cancel'&&(visible(pose,'projectile')||visible(pose,'tail')))throw Error('canceled projectile');
   if(t>=hitClear&&name==='fire_hit'&&effectParts.some(id=>visible(pose,id)))throw Error('residual hit '+t);
   if(t>=1240&&name==='fire_miss'&&effectParts.some(id=>visible(pose,id)))throw Error('residual miss '+t);
   if(t>=80&&name==='fire_cancel'&&effectParts.some(id=>visible(pose,id)))throw Error('residual cancel '+t);
   draw(ctx,p,images,pose);
   // Full native project remains editable; proof only packs the actual rendered viewport.
   const png=c.toBuffer('image/png');unique.add(hash(png));imgs.push(png.toString('base64'));
  }
  const expected=name==='fire_hit'?{release:1,contact:1}:name==='fire_miss'?{release:1,contact:0}:{release:0,contact:0};
  if(counts.release!==expected.release||counts.contact!==expected.contact)throw Error('bad outcome events '+name);
  frames[dir][name]={frames:imgs,duration:clip.duration,fps:25};
  receipt.clips[name]={frames:imgs.length,unique:unique.size,events:counts};
 }
 results[dir]=receipt;
 fs.rmSync(tmp,{recursive:true,force:true});
}
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({source:src,sourceSha256:hash(fs.readFileSync(src)),fps:25,release,hitDemo:hit,maxFlightEnd,hitClear,targetSource:'public/assets/monsters/slime.png, first existing frame, display only; absent in miss/cancel',hitTiming:'demonstration contact, not damage clock',outcomes:results},null,2)+'\n');
fs.writeFileSync(path.join(out,'.frames.json'),JSON.stringify(frames));
console.log('B03 eight directions',Object.keys(results).length,Object.values(results).reduce((n,x)=>n+x.sdk.frames,0),'review frames');
