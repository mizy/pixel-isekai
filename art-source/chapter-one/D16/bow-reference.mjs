import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';import {createCanvas,loadImage} from '@napi-rs/canvas';import {runnerImport} from 'vite';
const root='art-source/chapter-one/D16',studio=async f=>(await runnerImport('./tools/workbench/live/'+f+'.js',{configFile:false})).module;
globalThis.document={createElement:()=>createCanvas(1,1)};
const {bindResidentSkin}=(await runnerImport(path.resolve('src/assets/index.ts'),{configFile:false})).module,{sampleActorRig,drawSkin}=(await runnerImport(path.resolve('src/animation/index.ts'),{configFile:false})).module,{WEAPON_BY_ID}=(await runnerImport(path.resolve('src/data/index.ts'),{configFile:false})).module;
const {weaponBranch}=await studio('weapon-branches'),{weaponForm}=await studio('weapon-moves'),{templateClips}=await studio('sword-templates');
const cast=await loadImage('public/assets/web/dawn-cast.webp'),castBack=await loadImage('public/assets/web/dawn-cast-back.webp'),source=await loadImage('public/assets/actors/residents/11-parts.png'),skins=[];skins[11]=bindResidentSkin(source,11);const sheets={cast,castBack,skins};
const newParts=JSON.parse(fs.readFileSync(path.join(root,'parts-receipt.json'))),headImages={se:await loadImage(path.join(root,'source/ranger-se.png')),ne:await loadImage(path.join(root,'source/ranger-ne.png'))};
const def=WEAPON_BY_ID.hunting_bow,form=weaponForm(def,weaponBranch(def.id).key,'base'),clips=templateClips(form,def.speed);const dirs=['down','se','right','ne','up','nw','left','sw'],size=[384,384],cv=createCanvas(...size),ctx=cv.getContext('2d'),report={},frameData=JSON.parse(fs.readFileSync(path.join(root,'ranger/.frames.json')));
for(const [i,d] of dirs.entries()){
 const clip=clips[0],duration=Math.ceil(clip.duration*25)*40,frames=[],unique=new Set();let grip=0,stringNock=0,starts=0,end=0,arrowFrames=0;
 // This is direct existing shared weapon sampler and registered hunting bow, not a custom duplicate.
 for(let ms=0;ms<duration;ms+=40){const t=Math.min(.999999,ms/duration),strike=clip.phase(t),pose={dir:'down',aimAngle:((2-i)*Math.PI)/4,weapon:def.id,stage:clip.stage,strike,swordMotion:clip.motion(d,strike),phase:0,moving:false,time:t*clip.duration},rig=sampleActorRig(sheets,11,pose,{x:192,y:192},2.35).live;
  const bow=rig.layers.find(l=>l.name==='near-blade'),upper=rig.layers.find(l=>l.name==='bow-top'),lower=rig.layers.find(l=>l.name==='bow-bottom'),shaft=rig.layers.find(l=>l.name==='shaft');assert.ok(bow&&upper&&lower&&rig.tip);
  grip=Math.max(grip,Math.hypot(bow.x-rig.nearHand.x,bow.y-rig.nearHand.y));stringNock=Math.max(stringNock,Math.hypot(upper.x-lower.x,upper.y-lower.y));if(shaft)arrowFrames++;if(t<.01)starts=shaft?1:0;if(t>.9)end=shaft?1:0;
  const diagonal=({se:'se',sw:'se',ne:'ne',nw:'ne'})[d],image=diagonal&&headImages[diagonal];let visual=rig;if(image){const v=newParts['ranger-'+diagonal],layer=rig.layers.find(l=>l.name==='head');assert(layer);visual={...rig,layers:rig.layers.map(l=>l===layer?{...l,source:image,part:{...l.part,x:0,y:0,width:image.width,height:image.height,pivotX:v.pivot[0],pivotY:v.pivot[1]}}:l)};}ctx.clearRect(0,0,...size);ctx.imageSmoothingEnabled=false;drawSkin(ctx,visual);const b=cv.toBuffer('image/png');unique.add(createHash('sha256').update(b).digest('hex'));frames.push(b.toString('base64'));
 }
 assert.equal(grip,0);assert.equal(stringNock,0);assert.ok(arrowFrames>0&&starts===0&&end===0&&unique.size>5,[d,arrowFrames,starts,end,unique.size]);
 frameData[d].bow_draw_reference={frames,duration,fps:25};
 report[d]={frames:frames.length,unique:unique.size,grip,stringNock,arrowFrames,startArrow:starts,endArrow:end,diagonalHead:['se','sw','ne','nw'].includes(d)};
}
fs.writeFileSync(path.join(root,'ranger/.frames.json'),JSON.stringify(frameData));
fs.writeFileSync(path.join(root,'bow-report.json'),JSON.stringify({base:'044b3a342ed512b6daf0f3629c3009b348b70e58',source:'registered hunting_bow and ranger resident11 shared renderer; no new weapon or shared motion, original cardinal head angles plus D16 new diagonal texture only',scope:'direct original shared pose plus independent D16 diagonal texture only, not candidate applied to game',report},null,2)+'\n');console.log('original bow reference',Object.fromEntries(Object.entries(report).map(([k,v])=>[k,v.frames])));
