import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';import {runnerImport} from 'vite';import {createCanvas,loadImage} from '@napi-rs/canvas';import assert from 'node:assert/strict';
const root='art-source/chapter-one/F.B3-F.B4-audit',load=async p=>(await runnerImport(path.resolve(p),{configFile:false})).module,{sampleCreature,paintCreature}=await load('src/animation/skeletal/creature.ts'),all=JSON.parse(fs.readFileSync('src/assets/atlases/creatures.json')),sha=x=>createHash('sha256').update(x).digest('hex');
const dirs=[['down','down'],['se','right','se'],['right','right'],['ne','right','ne'],['up','up'],['nw','left','ne'],['left','left'],['sw','left','se']];
const boss={'slime_king':['crown_bounce','land_spread'],'wolf_king':['second_windup','first_recover','long_pant'],'goblin_king':['slam_windup','charge_stop','volley_release','phase_roar'],'moon_water_demon':['mirror_tide','ebb_recoil'],'stone_guardian':['ring_windup','slam_attack','stone_recover'],'broken_thread_knight':['miss','parried','front_guard','rear_hit'],'faceless_puppet':['observe','copy_prepare','true_pause','false_dissolve'],'chroma_devourer':['absorb_color','expel_color','stagger_expose'],'unfinished_self':['copy_normal','brush_mark','paper_loss','restore_settle']};
const result={base:'044b3a342ed512b6daf0f3629c3009b348b70e58',scope:'actual original native sampler, authored directions and fallback detection; not gameplay or proof of completion',rows:[]};
const cv=createCanvas(240,216),ctx=cv.getContext('2d'),scale=2.45,center=[120,161];
for(const [id,e]of Object.entries(all)){
 const rig=e.rig,file='public/assets/monsters/rigs/'+e.file;assert.equal(sha(fs.readFileSync(file)),e.hash);
 const skin={kind:id,rig,image:await loadImage(file)},clips=rig.clips.filter(c=>!(c.id==='idle'||c.id==='walk'||c.id==='run')),row={id,source:file,sha:e.hash,views:Object.keys(rig.views),boss:boss[id]??null,clips:[]};
 for(const c of clips){
  const frames=[...new Set([0,Math.round((c.frames-1)*.25),Math.round((c.frames-1)*.5),Math.round((c.frames-1)*.75),c.frames-1])],take={clip:c.id,frames:c.frames,fps:c.fps,loop:c.loop,samples:frames,views:{}};
  for(const [d,dir,diagonal]of dirs){
   const hashes=[],extent=[];let rootMax=0,clipped=0;
   for(const n of frames){const pose={dir,diagonal,clip:c.id,frame:n},nodes=sampleCreature(rig,pose),r=nodes.find(x=>x.bone.id==='root');assert(nodes.every(n=>Number.isFinite(n.x)&&Number.isFinite(n.y)&&Number.isFinite(n.rotation)));rootMax=Math.max(rootMax,Math.hypot(r.x,r.y));
    ctx.clearRect(0,0,cv.width,cv.height);paintCreature(ctx,skin,pose,...center,scale);const data=ctx.getImageData(0,0,cv.width,cv.height).data;hashes.push(sha(data));
    let l=cv.width,t=cv.height,rgt=-1,b=-1;for(let y=0;y<cv.height;y++)for(let x=0;x<cv.width;x++)if(data[(y*cv.width+x)*4+3]>20){l=Math.min(l,x);t=Math.min(t,y);rgt=Math.max(rgt,x);b=Math.max(b,y)}
    extent.push([l,t,rgt,b]);if(l===0||t===0||rgt===cv.width-1||b===cv.height-1)clipped++;
   }
   take.views[d]={hashes,unique:new Set(hashes).size,rootMax,extent,clipped};
  }
  take.diagonalFallback={se:take.views.se.hashes.every((h,i)=>h===take.views.right.hashes[i]),ne:take.views.ne.hashes.every((h,i)=>h===take.views.right.hashes[i]),nw:take.views.nw.hashes.every((h,i)=>h===take.views.left.hashes[i]),sw:take.views.sw.hashes.every((h,i)=>h===take.views.left.hashes[i])};
  row.clips.push(take);
 }
 row.missingBase=['windup','attack','hurt','death'].filter(c=>!rig.clips.some(x=>x.id===c));row.missingBoss=(boss[id]??[]).filter(c=>!rig.clips.some(x=>x.id===c));
 // Each original designated boss take shown on a single fixed camera. For ordinary monsters show 3 selected base takes.
 const shown=boss[id]??['windup','attack','hurt'];const sheet=createCanvas(780,shown.length*140),cc=sheet.getContext('2d');cc.fillStyle='#213446';cc.fillRect(0,0,sheet.width,sheet.height);cc.fillStyle='#e2edf3';cc.font='12px sans-serif';
 for(const [i,name]of shown.entries()){const c=rig.clips.find(a=>a.id===name);if(!c)continue;cc.fillText(name,5,i*140+13);for(const [j,pct]of [0,.25,.5,.75,1].entries()){const at=Math.round((c.frames-1)*pct);paintCreature(cc,skin,{dir:'right',clip:name,frame:at},78+j*155,i*140+113,1.9);cc.fillText('f'+at,119+j*155,i*140+13);}}
 fs.writeFileSync(path.join(root,id+'-native.png'),sheet.toBuffer('image/png'));result.rows.push(row);console.log(id,row.clips.length,row.missingBase,row.missingBoss);
}
assert.equal(result.rows.length,35);fs.writeFileSync(path.join(root,'report.json'),JSON.stringify(result,null,2)+'\n');
console.log('total native samples',result.rows.flatMap(r=>r.clips).reduce((n,c)=>n+c.samples.length*8,0));
