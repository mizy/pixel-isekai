import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {createCanvas,loadImage} from '@napi-rs/canvas';import {runnerImport} from 'vite';
const root='art-source/chapter-one/A6',sourcePath='art-source/weapons/bows/reed-shortbow-v1/source/reed_shortbow-grip.png';
globalThis.document={createElement:()=>createCanvas(1,1)};
const m=async f=>(await runnerImport(path.resolve(f),{configFile:false})).module;
const {bindHero}=await m('src/assets/index.ts'),{sampleActorRig,drawSkin}=await m('src/animation/index.ts'),{WEAPON_BY_ID}=await m('src/data/index.ts'),{weaponBranch}=await m('tools/workbench/live/weapon-branches.js'),{weaponForm}=await m('tools/workbench/live/weapon-moves.js'),{templateClips}=await m('tools/workbench/live/sword-templates.js');
const hero=await loadImage('public/assets/web/dawn-hero.webp'),production=await loadImage('public/assets/actors/production.webp'),sheets={hero,skill:hero,skins:[bindHero(hero)],production};
const source=await loadImage(sourcePath);const cfg=JSON.parse(fs.readFileSync('art-source/weapons/bows/reed-shortbow-v1/source/bow-art.json'));
const heldArt={source,density:1,part:{x:0,y:0,width:source.width,height:source.height,pivotX:7,pivotY:24,u:0,v:0,tipLength:cfg.tipLength}};
const dir=['down','se','right','ne','up','nw','left','sw'],W=150,H=138,canvas=createCanvas(W*8,H*6),ctx=canvas.getContext('2d'),report=[];
for(const id of ['hunting_bow','reed_shortbow']){
 const def=WEAPON_BY_ID[id],clips=templateClips(weaponForm(def,weaponBranch(id).key,'base'),def.speed);
 for(const [i,d] of dir.entries())for(const [stage,c] of clips.entries()){
  const row={id,d,stage,originalLines:0,originalArrow:0,probeLines:0,probeArrow:0,grip:0,frames:0};
  for(const phase of [-1,-.69,-.4,-.2,0,.2,.6,1]){
   const pose={dir:'down',aimAngle:((2-i)*Math.PI)/4,weapon:id,stage,strike:phase,swordMotion:c.motion(d,phase),phase:0,moving:false,time:0};
   const origin={x:75,y:109},rig=sampleActorRig(sheets,0,pose,origin,2.35).live;
   const probe=sampleActorRig(sheets,0,{...pose,heldArt},origin,2.35).live;
   const count=(r,n)=>r.layers.filter(x=>x.name===n).length;
   row.originalLines+=count(rig,'bow-top')+count(rig,'bow-bottom');row.originalArrow+=count(rig,'shaft');
   row.probeLines+=count(probe,'bow-top')+count(probe,'bow-bottom');row.probeArrow+=count(probe,'shaft');
   assert.ok(probe.layers.some(l=>l.name==='near-blade'&&l.source===source));
   const blade=probe.layers.find(l=>l.name==='near-blade');row.grip=Math.max(row.grip,Math.hypot(blade.x-probe.nearHand.x,blade.y-probe.nearHand.y));row.frames++;
   if(id==='reed_shortbow'&&stage===0&&[-.4,0,.6].includes(phase)){
    const y=[-.4,0,.6].indexOf(phase)*2;
    for(const [z,r] of [rig,probe].entries()){ctx.save();ctx.translate(i*W,(y+z)*H);drawSkin(ctx,r);ctx.restore()}
   }
  }
  assert.equal(row.originalLines,16);assert.ok(row.originalArrow>0);assert.equal(row.probeLines,0);assert.equal(row.probeArrow,0);assert.equal(row.grip,0);report.push(row);
 }
}
fs.writeFileSync(path.join(root,'native-audit.png'),canvas.toBuffer('image/png'));fs.writeFileSync(path.join(root,'audit.json'),JSON.stringify({base:'044b3a342ed512b6daf0f3629c3009b348b70e58',probe:'Existing original user-project reed_shortbow-grip.png, used solely to test candidate heldArt API; no new sprite or generation',views:dir,W,H,rows:['original draw','heldArt draw same image','original release','heldArt release same image','original recovery','heldArt recovery same image'],report},null,2)+'\n');
console.log(report.length,'groups:',report.reduce((a,b)=>a+b.frames,0),'original samples and equal candidate-protocol probes');
