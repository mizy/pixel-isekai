import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { runnerImport } from 'vite';
import { command, review, sample, draw } from '../../../../mz-animate/sdk/index.mjs';
const out=path.dirname(fileURLToPath(import.meta.url));
const source='public/assets/actors/residents/3-parts.png';
const atlas=await loadImage(source);
const {bindResidentSkin}= (await runnerImport(path.resolve('src/assets/atlases/hero-parts.ts'),{configFile:false})).module;
globalThis.document={createElement:()=>createCanvas(1,1)};
const skin=bindResidentSkin(atlas,3);
const timings=[0,160,360,560,760,960,1200,1440,1680,1840];
const hash=b=>createHash('sha256').update(b).digest('hex');
const orig=await loadImage('public/assets/actors/residents/3.png');
const frameMeta=JSON.parse(fs.readFileSync('src/assets/atlases/resident3.json'));
const partial=process.argv.includes('--diagonals');
const report=partial?JSON.parse(fs.readFileSync(path.join(out,'report.json'))):{source,sha256:hash(fs.readFileSync(source)),action:'guard_question',fps:25,duration:1840,directions:{}};
const frameStore=partial?JSON.parse(fs.readFileSync(path.join(out,'.frames.json'))):{};
for(const dir of (partial?['se','ne','sw','nw']:['right','down','up','left','se','ne','sw','nw'])){
  const diagonal=['se','ne','sw','nw'].includes(dir), side=dir==='right'||dir==='left', back=dir==='up'||dir==='ne'||dir==='nw', mirror=['left','sw','nw'].includes(dir);
  const baseView=side?skin.side:back?skin.back:skin.front;
  let view=baseView, headSheet=atlas;
  if(diagonal){
    const diagHead=back?'ne-head.png':'se-head.png';
    headSheet=await loadImage(path.join(out,'diagonal',diagHead));
    const move=(p,dx,dy)=>({...p,u:p.u+dx,v:p.v+dy});
    // Three-quarter body with shortened far shoulder distance, staggered hips and original fabric.
    view={...baseView,head:{x:0,y:0,width:headSheet.width,height:headSheet.height,pivotX:Math.floor(headSheet.width/2),pivotY:headSheet.height-1,u:49,v:53},
      torso:move(baseView.torso,1,0),coat:move(baseView.coat,1,0),scarf:move(baseView.scarf,1,0),
      near:{upper:move(baseView.near.upper,-3,1),glove:move(baseView.near.glove,-3,1),thigh:move(baseView.near.thigh,-2,0),boot:move(baseView.near.boot,-1,0)},
      far:{upper:move(baseView.far.upper,4,-1),glove:move(baseView.far.glove,4,-1),thigh:move(baseView.far.thigh,2,0),boot:move(baseView.far.boot,1,0)}};
  }
  const root=path.join(out,'.source-'+dir); fs.mkdirSync(root,{recursive:true});
  const project=path.join(out,dir);
  if(fs.existsSync(project))throw Error('Existing project '+project+'; preserve old candidate and run in a fresh directory.');
  const bones={root:[null,48,94],hip:['root',48,67],chest:['hip',48,67]};
  const parts=[], bank={};
  function add(id, parent, part, at=null,sheet=atlas){
    const c=createCanvas(part.width+2,part.height+2),ctx=c.getContext('2d');
    ctx.imageSmoothingEnabled=false;
    if(mirror){ctx.translate(part.width+2,0);ctx.scale(-1,1);}
    ctx.drawImage(sheet,part.x,part.y,part.width,part.height,1,1,part.width,part.height);
    const px=1+(mirror?part.width-part.pivotX:part.pivotX);
    const [u,v]=at??[part.u,part.v]; bones[id]=[parent,mirror?96-u:u,v];
    const filename=id+'.png'; fs.writeFileSync(path.join(root,filename),c.toBuffer('image/png'));
    parts.push({id,path:filename,pivot:[px,1+part.pivotY],license:diagonal&&id==='head'?'Pixel Isekai original Roland, authored diagonal candidate from user-owned source':'Pixel Isekai own original Roland atlas'});
    bank[id]=c;
  }
  for(const k of ['far','near']){
    const offset=side?(k==='far'?-2.5:2.5):0;
    const thigh=view[k].thigh,boot=view[k].boot;
    add(k+'Thigh','root',thigh,[thigh.u+offset,thigh.v]);
    add(k+'Boot',k+'Thigh',boot,[boot.u+offset,boot.v]);
  }
  function arm(k){
    add(k+'Upper','chest',view[k].upper);
    if(k==='near'){
      const g=view[k].glove;
      // Sword native grip is at glove's original hand point, not elbow.
      add('sword',k+'Glove',view.weapons.apprentice_sword,[g.u,g.v+g.height-g.pivotY-3],skin.sheet);
    }
    add(k+'Glove',k+'Upper',view[k].glove);
  }
  if(side||back||diagonal)arm('far');
  if(back)arm('near');
  if(!back)add('scarf','chest',view.scarf);
  add('coat','hip',view.coat);
  add('torso','chest',view.torso);
  if(back)add('scarf','chest',view.scarf);
  if(!side&&!back&&!diagonal)arm('far');
  add('head','chest',view.head,null,headSheet);
  if(!back)arm('near');
  // Rigid original limb textures, articulated gesture. Feet remain in the same planted position.
  const sign=mirror?-1:1;
  const tracks={};
  const tr=(key,vs,rotate=true)=>tracks[key]=timings.map((t,i)=>[t,vs[i]*(rotate?sign:1)]);
  // Existing atlas near glove is weapon hand; far glove signals stop. The off-hand stays below the helmet.
  tr('chest.r', diagonal?[0,-1,-4,-3,-2,-4,-1,0,0,0]:side?[0,-2,-6,-4,-3,-5,-2,0,0,0]:[0,2,4,2,-1,2,0,-1,0,0]);
  tr('chest.y',[0,0,0,0,-.5,0,.2,0,0,0],false);
  tr('head.r',diagonal?[0,-2,1,5,2,4,0,-1,0,0]:side?[0,-2,2,7,2,5,0,-1,0,0]:[0,-2,-5,1,3,-2,1,0,0,0]);
  tr('scarf.r',[0,0,5,3,-3,1,-2,0,0,0]);
  tr('coat.r',[0,0,-1,0,1,0,0,0,0,0]);
  tr('farUpper.r',diagonal?[0,7,36,57,49,53,25,7,0,0]:side?[0,-8,-54,-73,-66,-69,-35,-9,0,0]:[0,8,43,55,51,44,21,7,0,0]);
  tr('farGlove.r',diagonal?[0,3,20,28,22,25,12,4,0,0]:side?[0,-4,-10,-17,-12,-16,-12,-5,0,0]:[0,4,25,35,29,31,18,4,0,0]);
  tr('nearUpper.r',diagonal?[-3,-3,2,5,2,3,-2,-3,-3,-3]:side?[7,8,14,17,13,15,9,7,7,7]:[-8,-9,-11,-13,-10,-11,-8,-8,-8,-8]);
  tr('nearGlove.r',diagonal?[3,3,-2,-5,-2,-3,2,3,3,3]:side?[-5,-8,-14,-17,-13,-15,-8,-5,-5,-5]:[8,9,11,13,10,11,8,8,8,8]);
  tr('sword.r',diagonal?[125,125,120,117,120,119,124,125,125,125]:side?[122,122,114,114,115,116,121,122,122,122]:[128,128,126,124,126,126,128,128,128,128]);
  const input={template:'custom',fps:25,parts,rig:{size:[96,116],bones,layers:parts.map(p=>p.id)},clips:{guard_question:{duration:1840,loop:false,tracks}}};
  const created=await command('new',{project,root,input}); if(!created.ok)throw Error(JSON.stringify(created));
  const bound=await command('bind',{project,base:1}); if(!bound.ok)throw Error(JSON.stringify(bound));
  const p=JSON.parse(fs.readFileSync(path.join(project,'project.json')));
  const images=Object.fromEntries(await Promise.all(p.parts.map(async x=>[x.id,await loadImage(path.join(project,x.texture))])));
  const verdict=review(p,images,createCanvas); if(verdict.issues.length||!verdict.metrics.frames)throw Error(JSON.stringify(verdict));
  const samples=[], unique=new Set(); let footDrift=0,gripDrift=0,minTipGroundGap=Infinity,firstFeet;const c=createCanvas(p.width,p.height),ctx=c.getContext('2d');
  for(let t=0;t<1840;t+=40){
    const s=sample(p,'guard_question',t);
    const feet=['farBoot','nearBoot'].map(k=>s.bones[k].slice(0,2));
    firstFeet??=feet;
    footDrift=Math.max(footDrift,...feet.map((v,i)=>Math.hypot(v[0]-firstFeet[i][0],v[1]-firstFeet[i][1])));
    const glove=s.bones.nearGlove,sword=s.bones.sword;
    const radians=glove[2]*Math.PI/180,handOffset=view.near.glove.height-view.near.glove.pivotY-3;
    gripDrift=Math.max(gripDrift,Math.hypot(sword[0]-(glove[0]-handOffset*Math.sin(radians)),sword[1]-(glove[1]+handOffset*Math.cos(radians))));
    const tip=sword[1]-view.weapons.apprentice_sword.tipLength*Math.cos(sword[2]*Math.PI/180);
    minTipGroundGap=Math.min(minTipGroundGap,94-tip);
    draw(ctx,p,images,s);
    const png=c.toBuffer('image/png'); unique.add(hash(png)); samples.push(png.toString('base64'));
  }
  const refDir=diagonal?(back?'up':'down'):(mirror?'right':dir); const frame=frameMeta.find(f=>f.dir===refDir&&f.index===0);
  const ref=createCanvas(96,116),rc=ref.getContext('2d'); if(mirror){rc.translate(96,0);rc.scale(-1,1);}rc.drawImage(orig,frame.x,frame.y,96,96,0,0,96,96);
  frameStore[dir]={frames:samples,reference:ref.toBuffer('image/png').toString('base64')};
  report.directions[dir]={sdk:verdict.metrics,uniqueFrames:unique.size,sourceView:diagonal?(back?'new northeast three-quarter':'new southeast three-quarter'):side?'side':back?'back':'front',referenceDir:refDir,mirrored:mirror,parts:p.parts.length,footDriftPx:footDrift,gripDriftPx:gripDrift,minTipGroundGapPx:minTipGroundGap};
  fs.rmSync(root,{recursive:true,force:true});
}
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
fs.writeFileSync(path.join(out,'.frames.json'),JSON.stringify(frameStore));
console.log(JSON.stringify(report,null,2));
