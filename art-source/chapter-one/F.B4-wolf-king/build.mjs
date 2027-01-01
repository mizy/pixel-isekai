import {creatureSources} from '../../creatures/source.mjs';
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';import {runnerImport} from 'vite';import {createCanvas,loadImage} from '@napi-rs/canvas';
const root=path.dirname(fileURLToPath(import.meta.url)),load=async p=>(await runnerImport(path.resolve(p),{configFile:false})).module,{sampleCreature,paintCreature,creaturePose}=await load('src/animation/skeletal/creature.ts'),{sampleRigKey}=await load('src/animation/skeletal/tracks.ts'),a=creatureSources().wolf_king,orig=a.rig,file='art-source/creatures/'+a.file,image=await loadImage(file),newImg=await loadImage(path.join(root,'wolf-atlas.png')),sha=b=>createHash('sha256').update(b).digest('hex'),parts=JSON.parse(fs.readFileSync(path.join(root,'atlas-parts.json')));assert.equal(sha(fs.readFileSync(file)),a.hash);
function diag(back){
 const d=back?'ne':'se',v=orig.views.right.map(b=>({...b})),by=Object.fromEntries(v.map(b=>[b.id,b])),sign=back?-1:1;
 const set=(id,x,y,angle,z,part)=>Object.assign(by[id],{x,y,angle,z,...(part?{part}: {})});
 set('pelvis',-4.15,back?1.35:-1.0,sign*7,back?7:2,d+'_pelvis');
 set('shoulder',3.05,back?-1.25:.65,sign*5,back?4:5,d+'_shoulder');
 set('loin',-.3,0,sign*16,1,'right_loin');
 set('head',3.4,back?-1.65:-.65,sign*1,back?3:12,d+'_head');
 // Diagonal-specific head includes its two original anatomical ears in the source sheet.
 delete by.earL.part;delete by.earR.part;
 set('tailBase',-3.35,back?1.8:-1.6,back?-31:11,back?8:1,'right_tailBase');
 set('tailTip',-4.5,back?.9:-1.1,back?-12:5,back?9:0,'right_tailTip');
 // Separate near/far four paws in depth, genuine foreshortening; body/heads are newly authored views.
 set('FLU',-1.8,2.15,-9,back?-7:0,'right_foreU_far');
 set('FLL',0,3.55,3,back?-6.9:.1,'right_foreL_far');
 set('FRU',1.65,3.15,3,back?1:8,'right_foreU');
 set('FRL',0,4.10,-3,back?1.1:8.1,'right_foreL');
 set('HLU',-1.9,1.45,6,back?2:-7,'right_hindU_far');
 set('HLL',0,3.60,-6,back?2.1:-6.9,'right_hindL_far');
 set('HRU',1.35,2.9,8,back?10:6,'right_hindU');
 set('HRL',0,4.10,-7,back?10.1:6.1,'right_hindL');
 set('ruff',1.5,back?-1.4:.45,sign*6,back?4:9,back?'up_ruff':'right_ruff');
 set('maneL',-2.1,-1.8,-9,back?7:5,back?'up_maneL':'right_maneL');
 set('maneR',2.0,-1.4,10,back?8:6,back?'up_maneR':'right_maneR');
 set('maneCrest',-.2,-3.4,sign*7,back?9:8,back?'up_maneCrest':'right_maneCrest');
 set('maneChest',.8,back?-1.0:1.0,sign*3,back?5:9,back?'up_maneChest':'right_maneChest');
 return v;
}
const se=diag(false),ne=diag(true),mirror=v=>v.map(b=>({...b,x:-b.x,angle:-b.angle,flip:!b.flip})),views={se,ne,sw:mirror(se),nw:mirror(ne)},dirs=['down','se','right','ne','up','nw','left','sw'],clipNames=orig.clips.map(x=>x.id),revised=['first_recover','second_windup'],card=['down','right','up'];
function tweak(name,bone,view,frame,frames){
 const h=Math.sin(Math.PI*frame/(frames-1))**1.4,side=view==='right',front=view==='down',x=0,y=0,r=0;
 let dx=x,dy=y,angle=r;const pitch=side?1:front?.2:.25;
 if(name==='first_recover'){
  if(bone==='shoulder')dy=1.15*h;if(bone==='pelvis')dy=.45*h;
  if(bone==='head'){dy=1.2*h;angle=11*pitch*h;if(side)dx=.5*h;}
  if(['FLU','FRU'].includes(bone)){dy=-.72*h;angle=(bone==='FLU'?-6:6)*pitch*h;}
  if(['HLU','HRU'].includes(bone))dy=-.25*h;
  if(bone==='maneChest')dy=.65*h;if(bone==='maneCrest')angle=7*pitch*h;
 }else if(name==='second_windup'){
  if(bone==='shoulder')dy=-.65*h;if(bone==='pelvis')dy=1.2*h;
  if(bone==='head'){dy=-1.25*h;angle=-11*pitch*h;if(side)dx=-.55*h;}
  if(['FLU','FRU'].includes(bone))dy=.35*h;if(['HLU','HRU'].includes(bone)){dy=-.62*h;angle=(bone==='HLU'?-7:7)*pitch*h;}
  if(bone==='maneCrest')dy=-.6*h;if(bone==='tailBase')angle=12*pitch*h;
 }
 return {x:dx,y:dy,angle};
}
function local(c,bone,f,v){
 const q=sampleRigKey(c,bone,f,v),t=revised.includes(c.id)?tweak(c.id,bone,v,f,c.frames):{x:0,y:0,angle:0};return {x:q.x+t.x,y:q.y+t.y,angle:q.angle+t.angle};
}
function blended(c,bone,f,v){
 const back=v==='ne',r=local(c,bone,f,'right'),a=local(c,bone,f,back?'up':'down'),sign=back?-1:1;
 const x=r.x*.77+a.x*.23,y=r.y*.70+a.y*.30+(bone==='body'||bone==='head'||bone==='pelvis'||bone==='shoulder'?sign*r.x*.26:0),angle=r.angle*.72+a.angle*.28;
 return {x,y,angle};
}
const motionBones=orig.views.right.map(b=>b.id),clips=orig.clips.map(c=>{
 const keys=c.keys.filter(k=>!revised.includes(c.id)||!k.view).map(k=>({...k}));
 // Old cardinal key values remain byte-for-byte for untouched clips; only two weak phases gain local posture curves.
 if(revised.includes(c.id))for(const v of card)for(const bone of motionBones){if(bone==='root')continue;for(let f=0;f<c.frames;f++){const n=local(c,bone,f,v);keys.push({bone,frame:f,view:v,...n});}}
 for(const v of ['se','ne','sw','nw'])for(const bone of motionBones){if(bone==='root')continue;const west=v.endsWith('w'),east=west?(v==='sw'?'se':'ne'):v;for(let f=0;f<c.frames;f++){const n=blended(c,bone,f,east),s=sampleRigKey(c,bone,f);const q=west?{x:-n.x-2*s.x,y:n.y,angle:-n.angle-2*s.angle}:n;keys.push({bone,frame:f,view:v,...q});}}
 return {...c,keys};
});
const cfg={parts,views,clips},rig={...orig,parts,views:{...orig.views,...views},clips},skin={kind:'wolf_king',rig,image:newImg},old={kind:'wolf_king',rig:orig,image};
const pose=(d,id,f)=>({clip:id,frame:f,dir:['sw','nw'].includes(d)?'left':['se','ne'].includes(d)?'right':d,diagonal:['se','sw'].includes(d)?'se':['ne','nw'].includes(d)?'ne':undefined});
const W=236,H=180,cv=createCanvas(W,H),ctx=cv.getContext('2d');function render(s,d,id,f){ctx.clearRect(0,0,W,H);paintCreature(ctx,s,pose(d,id,f),118,137,3.8);return cv.toBuffer('image/png');}
function sheet(ids,out){const c=createCanvas(8*190,ids.length*160),cc=c.getContext('2d');cc.fillStyle='#223548';cc.fillRect(0,0,c.width,c.height);cc.font='13px sans-serif';cc.fillStyle='#edf8ff';for(const [j,id]of ids.entries())for(const [i,d]of dirs.entries()){const clip=rig.clips.find(x=>x.id===id);paintCreature(cc,skin,pose(d,id,Math.floor((clip.frames-1)/2)),i*190+95,j*160+121,3.8);cc.fillText(id+' '+d,i*190+7,j*160+15);}fs.writeFileSync(path.join(root,out),c.toBuffer('image/png'));}
sheet(['idle','first_recover','second_windup','second_attack'],'native-preview.png');
if(process.env.PREVIEW==='1'){console.log('preview');process.exit(0);}
const takes={},data={},results=[],newRaw={},originalPixels={untouched:0,changed:0,targetEndpoints:0,targetEndpointMismatches:0},bounds={},rootM=0;let rootMax=0;
for(const d of dirs){takes[d]={};data[d]={};for(const c of rig.clips){const f=[],unique=new Set(),bb=[W,H,0,0];let headY0=0,headYMid=0,pawRange=[Infinity,-Infinity];
 for(let n=0;n<c.frames;n++){const q=pose(d,c.id,n),state=sampleCreature(rig,q),rr=state.find(x=>x.bone.id==='root'),head=state.find(x=>x.bone.id==='head');rootMax=Math.max(rootMax,Math.hypot(rr.x,rr.y));if(n===0)headY0=head.y;if(n===Math.floor((c.frames-1)/2))headYMid=head.y;for(const b of state.filter(x=>['FLL','FRL','HLL','HRL'].includes(x.bone.id))){pawRange[0]=Math.min(pawRange[0],b.y);pawRange[1]=Math.max(pawRange[1],b.y);}
  const b=render(skin,d,c.id,n),raw=ctx.getImageData(0,0,W,H).data;for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(raw[(y*W+x)*4+3]>1){bb[0]=Math.min(bb[0],x);bb[1]=Math.min(bb[1],y);bb[2]=Math.max(bb[2],x+1);bb[3]=Math.max(bb[3],y+1);}f.push(b.toString('base64'));unique.add(sha(b));
  if(['down','right','up','left'].includes(d)){if(!revised.includes(c.id)){originalPixels.untouched++;if(!render(old,d,c.id,n).equals(b))originalPixels.changed++;}else if(n===0||n===c.frames-1){originalPixels.targetEndpoints++;if(!render(old,d,c.id,n).equals(b))originalPixels.targetEndpointMismatches++;}}
 }
 assert(unique.size>=3,[d,c.id,unique.size]);assert(bb[0]>1&&bb[1]>1&&bb[2]<W-1&&bb[3]<H-1,[d,c.id,bb]);takes[d][c.id]={frames:c.frames,fps:c.fps,unique:unique.size,mid:sha(Buffer.from(f[Math.floor((f.length-1)/2)],'base64')),bbox:bb,headY0,headYMid,pawRange};data[d][c.id]={frames:f,fps:c.fps,count:f.length};
 }}
 assert.equal(rootMax,0);assert.equal(originalPixels.changed,0);assert.equal(originalPixels.targetEndpointMismatches,0,JSON.stringify(originalPixels));
 for(const c of orig.clips){const n=rig.clips.find(v=>v.id===c.id);assert.deepEqual([n.frames,n.fps,n.loop],[c.frames,c.fps,c.loop]);assert.equal(new Set(dirs.map(d=>takes[d][c.id].mid)).size,8,[c.id,dirs.map(d=>takes[d][c.id].mid)]);}
 for(const d of dirs){const first=takes[d].first_recover.headYMid,second=takes[d].second_windup.headYMid;assert(first-second>.7,[d,first,second]);results.push({dir:d,headPostureDifference:first-second});}
const states={first_recover:{wildReaction:'first_landing',reactionAge:.1},long_pant:{wildReaction:'settle',reactionAge:.1},windup:{castT:.2},attack:{attackT:.1},second_windup:{castT:.2,secondPounce:true},second_attack:{attackT:.1,secondPounce:true}},selectors={};
const base={kind:'forest_wolf',wolfKing:true,x:0,y:0,targetX:30,targetY:30,dir:'right',castT:0,attackT:0,hurtT:0,moving:false,animT:0};
for(const [name,s]of Object.entries(states)){const m={...base,...s},p=creaturePose(rig,m,0);assert.equal(p.clip,name,[name,p]);selectors[name]=p;if(s.castT||s.attackT)for(const [d,x,y]of [['se',30,30],['ne',30,-30],['sw',-30,30],['nw',-30,-30]]){const p=creaturePose(rig,{...m,targetX:x,targetY:y},0);assert.equal(p.diagonal,d.endsWith('w')?(d==='sw'?'se':'ne'):d);assert.equal(p.dir,x<0?'left':'right');}}
const comp=createCanvas(1100,600),cc=comp.getContext('2d');cc.fillStyle='#233549';cc.fillRect(0,0,comp.width,comp.height);cc.fillStyle='#f2f6fa';cc.font='13px sans-serif';
for(const [i,id]of revised.entries()){const c=rig.clips.find(z=>z.id===id);for(const [j,t]of [0,.25,.5,.75,1].entries()){const f=Math.round((c.frames-1)*t);for(const [k,s]of [old,skin].entries()){const row=i*2+k;paintCreature(cc,s,pose('right',id,f),110+j*220,123+row*150,4.25);cc.fillText((k?'New':'Old')+' '+id+' '+f,6+j*220,15+row*150);}}}
fs.writeFileSync(path.join(root,'native-comparison.png'),comp.toBuffer('image/png'));fs.writeFileSync(path.join(root,'candidate.json'),JSON.stringify(cfg,null,2)+'\n');fs.writeFileSync(path.join(root,'.frames.json'),JSON.stringify(data));fs.writeFileSync(path.join(root,'report.json'),JSON.stringify({base:'044b3a342ed512b6daf0f3629c3009b348b70e58',source:file,sha:a.hash,atlas:sha(fs.readFileSync(path.join(root,'wolf-atlas.png'))),rootMax,originalPixels,takes,posture:results,selectors,scope:'New authored three-quarter head shoulder pelvis parts; all twelve original motions mapped to diagonal, two cardinal weaker phases refined with source timings preserved. Source creaturePose awards diagonal only to attacks/windup with active lock, resting/recovery remains cardinal until unified integration. Not real game integration.'},null,2)+'\n');
fs.writeFileSync(path.join(root,'studio.json'),JSON.stringify([{factory:'actor',target:'wolf_king',name:'F.B4 银鬃狼王 · 两扑蓄势与落地真实八向',kind:'creature',version:'wolf-king-eight-v1',file:'candidate.json',image:'wolf-atlas.png'}],null,2)+'\n');console.log('PASS',clipNames,originalPixels,rootMax,results,selectors);
