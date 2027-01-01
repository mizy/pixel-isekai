import {flightClearance} from "./female-run.mjs";
import {compare,verifyProportions} from "./compare.mjs";
import {qualify} from "./quality.mjs";
import {standingArt,restPose} from "./standing.mjs";
import {dialogue,portraitFile} from './portrait.mjs';
import {verifyCandidate} from './verify.mjs';
import {materialize,loadBrief} from './create.mjs';
import {animalMotions,animalRig} from './quadruped.mjs';
import {ground} from "./floor.mjs";
import {createCanvas} from '@napi-rs/canvas';
import {command,sample,draw} from 'mz-animate';
import {existsSync,readFileSync,writeFileSync,mkdirSync,mkdtempSync,copyFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
import {library} from '../../../../tools/art/hero-four/library.mjs';
import {motions} from './motion.mjs';

if(process.argv.includes('--prompts')){
  assert(process.argv.length===4&&process.argv[3]==='--prompts','用法 art:resident <id 或 profile.json> --prompts');
  const key=process.argv[2];
  const external=key.endsWith('.json');
  assert(external||/^[a-z][a-z0-9_-]+$/.test(key),'无效角色 ID');
  const p=JSON.parse(readFileSync(external?key:join('art-source/characters',key,'profile.json')));
  const {validate,prompt}=await import('./templates.mjs');
  const {artPrompts}=await import('./art-prompts.mjs');
  validate(p);
  if(!external)assert.equal(p.id,key);
  console.log(JSON.stringify(p.body==='quadruped'?{sheet:prompt(p)}:artPrompts(p),null,2));
  process.exit(0);
}
const staticOnly=process.argv.includes('--stance-only');
if(staticOnly)assert(!process.argv.includes('--fresh')&&!process.argv.includes('--publish'),'静态检查仅使用已有分件');
if(process.argv.includes("--fresh")){
  const {produce}=await import("./fresh.mjs");
  await produce(process.argv[2],process.argv.includes("--publish"));
  process.exit(0);
}
const arg=process.argv[2]??'mira';
const verifyOnly=process.argv.includes('--verify-only');
const batch=process.env.RESIDENT_BATCH_SOURCE;
if(!arg.endsWith('.json')){
  assert(/^[a-z][a-z0-9_-]+$/.test(arg));
  assert(existsSync(join('art-source/characters',arg,'profile.json')),'请先提供人设和五向站姿，不能从旧分件复建');
}
assert(!process.argv.some(a=>a.startsWith('--test-form=')),'体型由人设与原画确定');
const profile=loadBrief(arg);
const {id}=profile;
assert(!process.argv.includes('--publish'),'接入须通过 --fresh --publish 的完整验收');
const animal=profile?.body==='quadruped';
assert(/^[a-z][a-z0-9_-]+$/.test(id));
const root=process.env.RESIDENT_BATCH_SOURCE||resolve('art-source/characters',id);
const read=file=>JSON.parse(readFileSync(file));
if(batch&&!animal){
  const current=read(join(root,'profile.json'));
  assert(current.id===id&&current.body===profile.body&&current.standing,'批次缺少同身份站姿');
  Object.assign(profile,current);
}
const standing=!animal&&existsSync(join(root,'standing','pieces.json'));
if(standing)assert(profile?.standing,'缺少站姿原图摘要');
if(!animal&&!standing&&!batch&&!verifyOnly&&!staticOnly&&!profile?.standing&&
  process.argv.includes('--create')&&process.env.RESIDENT_IMAGE_COMMAND){
  const {produce}=await import('./fresh.mjs');
  await produce(arg);
  process.exit(0);
}
assert(animal||standing,'人形需要完整全身原画与五向站姿，使用 --fresh 生产。');
mkdirSync('.verify',{recursive:true});
const out=mkdtempSync(resolve('.verify',id+'-hd-'));
if(staticOnly)assert(!animal,'仅人形支持站姿检查');
const art=standing?await standingArt(join(root,"standing"),profile,out):null;
const {source,rects,views}=art??await materialize(root,profile,out);
if(staticOnly){
  if(standing){
    const {bindingProof}=await import('./standing-production.mjs');
    bindingProof(art,out);
  }
  console.log(out);process.exit(0);
}
if(standing){
  mkdirSync(join(out,'originals'));
  for(const key of ['concept','front','back','under']){
    if(!profile.standing[key])continue;
    copyFileSync(join(root,'standing',key+'.png'),join(out,'originals',key+'.png'));
  }
}
const face=await dialogue(root,profile,out);
if(standing)copyFileSync(portraitFile(root),join(out,'originals','dialogue.png'));
const hero=animal?null:library();
const camera=createCanvas(512,512);
const atlas=createCanvas(2048,2048),brush=atlas.getContext('2d');
const parts=[],clips={},checks={};
let x=2,y=2,row=0;
function pack(id,img){
  const w=Math.ceil(img.width/2),h=Math.ceil(img.height/2);
  if(x+w+2>2048){x=2;y+=row+4;row=0}
  assert(y+h+2<=2048,'atlas overflow');
  brush.drawImage(img,x,y,w,h);
  const index=parts.push({id,slot:'',variants:[[x,y,w,h]]})-1;
  x+=w+4;row=Math.max(row,h);
  return index;
}
const board=createCanvas(1100,5*295),ctx=board.getContext('2d');
ctx.fillStyle='#223447';ctx.fillRect(0,0,board.width,board.height);
const dirs=['down','se','right','ne','up'];
for(const [line,dir] of dirs.entries()){
  const folder=join(out,dir);mkdirSync(folder);
  const {rig,parts:files,images}=animal?animalRig(dir,source[dir]):source[dir];
  const input={template:'custom',fps:25,parts:files,rig,clips:animal?animalMotions(dir):motions(dir,hero.rigs[dir].rig.bones,rig,profile.body,views[dir].runHeadLift)};
  if(standing)restPose(input.clips);
  const floor=ground(input,images,profile.body==="female"&&images.nearBoot?flightClearance:null);
  const indices={};
  for(const [key,im] of Object.entries(images)){
    writeFileSync(join(folder,key+'.png'),im.toBuffer('image/png'));
    indices[key]=pack(key,im);
  }
  const skirt=parts[indices.skirt]?.variants[0];
  const bands=animal?[]:Array.from({length:6},(_,j)=>{
    const [sx,sy,w,h]=skirt;
    const a=Math.floor(j*h/6),b=Math.ceil((j+1)*h/6);
    return parts.push({id:'skirt'+j,slot:'',variants:[[sx,sy+a,w,b-a]]})-1;
  });
  writeFileSync(join(folder,'input.json'),JSON.stringify(input));
  const runtime=join(folder,'runtime');
  for(const [op,args] of [['new',{root:folder,input}],['bind',{base:1}],['validate',{revision:2}],['export',{revision:2,format:'runtime',out:runtime}]]){
    const result=await command(op,{project:join(folder,'edit'),...args});
    assert(result.ok,dir+' '+op+' '+JSON.stringify(result).slice(0,430));
  }
  const project=read(join(runtime,'runtime.json'));
  const round=n=>Math.round(n*1000)/1000;
  function rows(pose){
    const rows=[];
    for(const layer of pose.layers){
      const {id,m,px,py,matrix:[a,b,c,d],xy,color}=layer;
      assert(!b&&!c&&a>0&&d>0);
      if(xy){
        assert.equal(id,'skirt');
        for(let j=0;j<6;j++){
          const [u,v]=xy[j*2], [u2,v2]=xy[j*2+2];
          const h=parts[bands[j]].variants[0][3];
          rows.push([bands[j],u,v,m[2],1,(Math.hypot(u2-u,v2-v)+2)/(2*h),0,0,color[3]]);
        }
      }else rows.push([indices[id],...m,a,d,px/2,py/2,color[3]]);
    }
    return rows.map(r=>r.map(n=>{assert(Number.isFinite(n));return round(n)}));
  }
  let frames=0;
  for(const [action,anim] of Object.entries(project.clips)){
    const seq=[];
    for(let tick=0;tick<anim.duration;tick+=40){
      const pose=sample(project,action,tick);
      assert(!pose.errors.length);
      floor.check(action,pose,tick);
      assert(pose.layers.every(l=>l.m.every(Number.isFinite)));
      seq.push(rows(pose));frames++;
    }
    if(action.startsWith('cut') || action==='jump'){
      const order=seq[0].map(r=>r[0]);
      for(const frame of seq)assert.deepEqual(frame.map(r=>r[0]),order,dir+' '+action);
    }
    clips[dir+'-'+action]=seq;
  }
  checks[dir]={soleError:floor.error,parts:files.length,frames,clips:Object.keys(project.clips).length};
  if(!animal)images.skirt.pixels=images.skirt.getContext("2d").getImageData(0,0,images.skirt.width,images.skirt.height).data;
  const scene=createCanvas(1152,1408);
  for(const [i,action] of ['idle','walk','run','greet','bow'].entries()){
    const pose=sample(project,action,[0,80,280,680,600][i]);
    draw(scene.getContext('2d'),project,images,pose);
    if(!line&&!i){
      const span=animal?490:images.head.width+110;
      const top=animal?710:rig.bones.head[2]-files.find(p=>p.id==="head").pivot[1]-30;
      camera.getContext('2d').drawImage(scene,576-span/2,top,span,span,0,0,512,512);
    }
    ctx.drawImage(scene,0,0,1152,1408,i*220-34,line*295-42,288,352);
  }
}
writeFileSync(join(out,'portrait.png'),camera.toBuffer('image/png'));
writeFileSync(join(out,'proof.png'),board.toBuffer('image/png'));
writeFileSync(join(out,'report.json'),JSON.stringify({id,face,rects,views,checks},null,2));
writeFileSync(join(out,id+'.webp'),atlas.toBuffer('image/webp',98));
writeFileSync(join(out,id+'.json'),JSON.stringify({id,body:profile.body,cell:profile.cell,parts,clips}));
if(!animal)await verifyProportions(out,id,profile.body);
if(standing){
  try{await compare(out,id,art);const {exportCloset}=await import('./closet.mjs');await exportCloset(out,profile,art)}
  catch(error){
    if(batch&&error.code==='ERR_ASSERTION')console.error('RESIDENT_BINDING_REJECTED '+error.message);
    throw error;
  }
  if(!batch)await qualify(out,profile);
}
if(!verifyOnly)await verifyCandidate(profile,out);
console.log(out,checks);
