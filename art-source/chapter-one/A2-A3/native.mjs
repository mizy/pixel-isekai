import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {createCanvas,loadImage} from '@napi-rs/canvas';import {runnerImport} from 'vite';
const root='art-source/chapter-one/A2-A3',studio=async f=>(await runnerImport('./tools/workbench/live/'+f+'.js',{configFile:false})).module;
globalThis.document={createElement:()=>createCanvas(1,1)};
const {bindHero}=(await runnerImport(path.resolve('src/assets/index.ts'),{configFile:false})).module;
const {sampleActorRig,drawSkin}=(await runnerImport(path.resolve('src/animation/index.ts'),{configFile:false})).module;
const {WEAPON_BY_ID}=(await runnerImport(path.resolve('src/data/index.ts'),{configFile:false})).module;
const {weaponBranch}=await studio('weapon-branches'),{weaponForm}=await studio('weapon-moves'),{templateClips}=await studio('sword-templates');
const hero=await loadImage('public/assets/web/dawn-hero.webp'),production=await loadImage('public/assets/actors/production.webp'),sheets={hero,skill:hero,skins:[bindHero(hero)],production};
const dirs=['down','se','right','ne','up','nw','left','sw'],items=JSON.parse(fs.readFileSync(path.join(root,'studio.json'))),actions=['idle','walk','run','cut0','cut1','cut2','cancel'];
const W=320,H=250,origin={x:160,y:187},canvas=createCanvas(W,H),out=path.join(root,'.native');fs.mkdirSync(out,{recursive:true});const results=[],meta={};
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
for(const o of [...new Set(items.map(o=>o.base))].map(base=>({base,target:'original_'+base})).concat(items)){
 const id=o.target,base=o.base,def=WEAPON_BY_ID[base],form=weaponForm(def,weaponBranch(def.id).key,'base'),clips=templateClips(form,def.speed);
 const heldArt=o.image?await(async()=>{const source=await loadImage(path.join(root,o.image)),{rect,density,tipLength}=JSON.parse(fs.readFileSync(path.join(root,o.file))),[x,y,width,height,pivotX,pivotY]=rect;return {source,density,part:{x,y,width,height,pivotX,pivotY,tipLength,u:0,v:0}}})():undefined;
 const alpha=heldArt?(()=>{const c=createCanvas(heldArt.source.width,heldArt.source.height),ctx=c.getContext('2d');ctx.drawImage(heldArt.source,0,0);return ctx.getImageData(0,0,c.width,c.height).data})():null;
 const per={id,base,frames:0,maxGrip:0,maxTip:0,maxRearLine:0,maxRearOffset:0,rearOutsideTexture:0,maxBodyDrift:0,maxWeaponBelowGround:0,opaqueBounds:[W,H,0,0],clips:[],contacts:[]};meta[id]={};
 for(const action of actions){
  const split=action.startsWith('cut')?clips[+action.at(-1)]:null,duration=split?split.duration:action==='walk'||action==='run'?.8:action==='cancel'?.75:1.2,count=Math.max(2,Math.ceil(duration*25)),atlas=createCanvas(W*count,H*8),ac=atlas.getContext('2d');meta[id][action]={file:id+'-'+action+'.webp',count,duration};const uniqueness=[];
  for(const [d,dir] of dirs.entries()){
   const unique=new Set();
   const take=(t,render,f)=>{
    const use=action==='cancel'&&t<.22?clips[0]:split,strike=use?.phase(action==='cancel'?t*.45:t);
    const pose={dir:'down',aimAngle:((2-d)*Math.PI)/4,weapon:base,phase:0,moving:action==='walk'||action==='run',sprint:action==='run',stride:t,time:t*duration,...(use?{stage:use.stage,strike,swordMotion:use.motion(dir,strike)}:{})};
    const orig=sampleActorRig(sheets,0,pose,origin,2.35).live,rig=sampleActorRig(sheets,0,{...pose,heldArt},origin,2.35).live;
    const blade=rig.layers.find(l=>l.name==='near-blade'),grip=dist(blade,rig.nearHand),len=(blade.part.tipLength??blade.part.pivotY)*blade.scaleY;
    const expected={x:blade.x+Math.sin(blade.rotation)*len,y:blade.y-Math.cos(blade.rotation)*len};const tip=dist(expected,rig.tip);
    assert.ok(grip<.001&&tip<.001,[id,action,dir,f,grip,tip]);if(heldArt)assert.equal(blade.source,heldArt.source);
    let rear=0,offset=0,edge=0;
    if(base==='gale_dualblade'){
      const off=rig.layers.find(l=>l.name==='far-blade');assert.ok(off);rear=dist(off,rig.farHand);if(heldArt)assert.equal(off.source,heldArt.source);
      const offLen=(off.part.tipLength??off.part.pivotY)*off.scaleY;
      edge=Math.max(expected.y,off.y-Math.cos(off.rotation)*offLen)-origin.y;
      assert.ok(dist(rig.nearHand,rig.farHand)>.001,[id,action,dir,f]);
    }else{
      const dx=rig.farHand.x-blade.x,dy=rig.farHand.y-blade.y;rear=Math.abs(dx*Math.cos(blade.rotation)+dy*Math.sin(blade.rotation));offset=(-dx*Math.sin(blade.rotation)+dy*Math.cos(blade.rotation))/blade.scaleY;
      if(alpha){const x=blade.part.pivotX,y=Math.round(blade.part.pivotY+offset),read=(xx,yy)=>alpha[(yy*heldArt.source.width+xx)*4+3]||0;if(y<0||y>=heldArt.source.height||Math.max(read(x,y),read(x-1,y),read(x+1,y))<100)per.rearOutsideTexture++;
      let bounds=0;for(let y=0;y<heldArt.source.height;y++)for(let x=0;x<heldArt.source.width;x++)if(alpha[(y*heldArt.source.width+x)*4+3]>=100)bounds=y; const butt=(bounds-blade.part.pivotY)*blade.scaleY;edge=Math.max(expected.y,blade.y+Math.cos(blade.rotation)*butt)-origin.y;}
    }
    assert.ok(rear<.001,[id,action,dir,f,rear]);
    const bodyFilter=l=>!/(blade|Arm|Hand|sleeve|glove|fist)/.test(l.name);
    const l0=orig.layers.filter(bodyFilter),l1=rig.layers.filter(bodyFilter);assert.equal(l0.length,l1.length);let bd=0;for(let i=0;i<l0.length;i++){assert.equal(l0[i].name,l1[i].name);bd=Math.max(bd,dist(l0[i],l1[i]),Math.abs(l0[i].rotation-l1[i].rotation))}
    per.maxGrip=Math.max(per.maxGrip,grip);per.maxTip=Math.max(per.maxTip,tip);per.maxRearLine=Math.max(per.maxRearLine,rear);per.maxRearOffset=Math.max(per.maxRearOffset,offset);per.maxBodyDrift=Math.max(per.maxBodyDrift,bd);per.maxWeaponBelowGround=Math.max(per.maxWeaponBelowGround,edge);
    assert.ok(bd<.001,[id,action,dir,f,bd]);
    if(!render){per.contacts.push({dir,action,phase:strike,near:rig.nearHand,far:rig.farHand,tip:rig.tip,shaftOffset:offset});return}
    const ctx=canvas.getContext('2d');ctx.clearRect(0,0,W,H);ctx.imageSmoothingEnabled=false;drawSkin(ctx,rig);const a=ctx.getImageData(0,0,W,H).data;let minx=W,miny=H,maxx=0,maxy=0;for(let j=3;j<a.length;j+=4)if(a[j]>16){const i=(j-3)/4,x=i%W,y=Math.floor(i/W);minx=Math.min(minx,x);miny=Math.min(miny,y);maxx=Math.max(maxx,x);maxy=Math.max(maxy,y)}
    per.opaqueBounds=[Math.min(per.opaqueBounds[0],minx),Math.min(per.opaqueBounds[1],miny),Math.max(per.opaqueBounds[2],maxx),Math.max(per.opaqueBounds[3],maxy)];unique.add(createHash('sha256').update(a).digest('hex'));ac.drawImage(canvas,f*W,d*H);per.frames++;
   };
   for(let f=0;f<count;f++)take(f/(count-1),true,f);
   if(split)take(split.hitAt/(split.dur+split.trait.hold),false,'hit');
   uniqueness.push(unique.size);
  }
  per.clips.push({action,count,duration,unique:uniqueness});if(split||action==='walk'||action==='run')assert.ok(uniqueness.every(n=>n>1),[id,action,uniqueness]);
  fs.writeFileSync(path.join(out,meta[id][action].file),atlas.toBuffer('image/webp',90));
 }
 assert.equal(per.rearOutsideTexture,0,[id,'rear grip outside texture']);
 results.push(per);console.log(id,per.frames,'grip',per.maxGrip,'tip',per.maxTip,'rear',per.maxRearLine,'offset',per.maxRearOffset,'body',per.maxBodyDrift,'below ground',per.maxWeaponBelowGround,'bounds',per.opaqueBounds);
}
fs.writeFileSync(path.join(root,'native-report.json'),JSON.stringify({base:'044b3a342ed512b6daf0f3629c3009b348b70e58',dirs,W,H,meta,results},null,2)+'\n');
