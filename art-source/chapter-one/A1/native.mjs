import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {createCanvas,loadImage} from '@napi-rs/canvas';import {runnerImport} from 'vite';
const root='art-source/chapter-one/A1',studio=async f=>(await runnerImport('./tools/workbench/live/'+f+'.js',{configFile:false})).module;
globalThis.document={createElement:()=>createCanvas(1,1)};
const {bindHero}=(await runnerImport(path.resolve('src/assets/index.ts'),{configFile:false})).module;
const {sampleActorRig,drawSkin}=(await runnerImport(path.resolve('src/animation/index.ts'),{configFile:false})).module;
const {WEAPON_BY_ID}=(await runnerImport(path.resolve('src/data/index.ts'),{configFile:false})).module;
const {weaponBranch}=await studio('weapon-branches'),{weaponForm}=await studio('weapon-moves'),{templateClips}=await studio('sword-templates');
const hero=await loadImage('public/assets/web/dawn-hero.webp'),production=await loadImage('public/assets/actors/production.webp'),sheets={hero,skill:hero,skins:[bindHero(hero)],production};
const def=WEAPON_BY_ID.iron_sword,form=weaponForm(def,weaponBranch(def.id).key,'base'),clips=templateClips(form,def.speed),dirs=['down','se','right','ne','up','nw','left','sw'],items=JSON.parse(fs.readFileSync(path.join(root,'studio.json'))),actions=['idle','walk','cut0','cut1','cut2','guard'];
const W=160,H=140,canvas=createCanvas(W,H),out=path.join(root,'.native');fs.mkdirSync(out,{recursive:true});const results=[],meta={};
for(const o of [{target:'original_iron_sword'},...items]){
 const id=o.target,heldArt=o.image?await (async()=>{const source=await loadImage(path.join(root,o.image)),{rect,density,tipLength}=JSON.parse(fs.readFileSync(path.join(root,o.file))),[x,y,width,height,pivotX,pivotY]=rect;return {source,density,part:{x,y,width,height,pivotX,pivotY,tipLength,u:0,v:0}}})():undefined;
 const per={id,frames:0,maxGrip:0,maxTip:0,bodyDrift:0,noSource:0,opaqueBounds:[W,H,0,0],clips:[]};meta[id]={};for(const action of actions){
  const split=action.startsWith('cut')?clips[Number(action.at(-1))]:null,duration=split?split.duration:action==='walk'?.8:1.2,count=Math.max(2,Math.ceil(duration*25)),atlas=createCanvas(W*count,H*8),ac=atlas.getContext('2d');meta[id][action]={file:id+'-'+action+'.webp',count,duration};const uniqueness=[];
  for(const [d,dir] of dirs.entries()){
   const unique=new Set();for(let f=0;f<count;f++){
    const t=f/Math.max(1,count-1),strike=split?.phase(t),pose={dir:'down',aimAngle:((2-d)*Math.PI)/4,weapon:'iron_sword',phase:0,moving:action==='walk',stride:t,time:t*duration,...(split?{stage:split.stage,strike,swordMotion:split.motion(dir,strike)}:{}),...(action==='guard'?{defense:{kind:'guard',progress:t}}:{})};
    const orig=sampleActorRig(sheets,0,pose,{x:80,y:115},2.35).live;
    const rig=sampleActorRig(sheets,0,{...pose,heldArt},{x:80,y:115},2.35).live;
    const blade=rig.layers.find(l=>l.name==='near-blade'),grip=Math.hypot(blade.x-rig.nearHand.x,blade.y-rig.nearHand.y),len=(blade.part.tipLength??blade.part.pivotY)*blade.scaleY;
    const expected={x:blade.x+Math.sin(blade.rotation)*len,y:blade.y-Math.cos(blade.rotation)*len};const tip=Math.hypot(expected.x-rig.tip.x,expected.y-rig.tip.y);
    const l0=orig.layers.filter(l=>!l.name.includes('blade')),l1=rig.layers.filter(l=>!l.name.includes('blade'));assert.equal(l0.length,l1.length);let bd=0;for(let i=0;i<l0.length;i++)bd=Math.max(bd,Math.hypot(l0[i].x-l1[i].x,l0[i].y-l1[i].y),Math.abs(l0[i].rotation-l1[i].rotation));
    assert.ok(grip<0.001&&tip<0.001&&bd<0.001,[id,action,dir,f,grip,tip,bd]);if(heldArt)assert.equal(blade.source,heldArt.source);
    per.maxGrip=Math.max(per.maxGrip,grip);per.maxTip=Math.max(per.maxTip,tip);per.bodyDrift=Math.max(per.bodyDrift,bd);
    const ctx=canvas.getContext('2d');ctx.clearRect(0,0,W,H);ctx.imageSmoothingEnabled=false;drawSkin(ctx,rig);const a=ctx.getImageData(0,0,W,H).data;let minx=W,miny=H,maxx=0,maxy=0;for(let j=3;j<a.length;j+=4)if(a[j]>16){const i=(j-3)/4,x=i%W,y=Math.floor(i/W);minx=Math.min(minx,x);miny=Math.min(miny,y);maxx=Math.max(maxx,x);maxy=Math.max(maxy,y)}
    // Record cropping rather than interpreting edge-clipped images as proof.
    per.opaqueBounds=[Math.min(per.opaqueBounds[0],minx),Math.min(per.opaqueBounds[1],miny),Math.max(per.opaqueBounds[2],maxx),Math.max(per.opaqueBounds[3],maxy)];
    unique.add(createHash('sha256').update(a).digest('hex'));ac.drawImage(canvas,f*W,d*H);per.frames++;
   }uniqueness.push(unique.size);
  }
  per.clips.push({action,count,duration,unique:uniqueness});if(split||action==='walk')assert.ok(uniqueness.every(n=>n>1),[id,action,uniqueness]);
  fs.writeFileSync(path.join(out,meta[id][action].file),atlas.toBuffer('image/webp',90));
 }
 results.push(per);console.log(id,per.frames,per.maxGrip,per.maxTip,per.bodyDrift,per.opaqueBounds);
}
fs.writeFileSync(path.join(root,'native-report.json'),JSON.stringify({base:'044b3a342ed512b6daf0f3629c3009b348b70e58',dirs,W,H,meta,results},null,2)+'\n');
