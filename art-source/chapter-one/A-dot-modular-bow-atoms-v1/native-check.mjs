// Visual game art only: substitute the bow sprite layer AFTER the real game
// pose sampled its existing bow string and arrow overlays. No runtime edit.
import assert from 'node:assert/strict';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {runnerImport} from 'vite';
import {resolve} from 'node:path';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {inspectMotion} from 'mz-animate';
import {bowCandidate} from '../../../tools/workbench/live/bow-candidate.js';
const d='art-source/chapter-one/A-dot-modular-bow-atoms-v1/',manifest=JSON.parse(readFileSync(d+'asset-manifest.json')),load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {bindHero}=await load('src/assets/index.ts'),{sampleActorRig,drawSkin}=await load('src/animation/index.ts'),{WEAPONS}=await load('src/data/index.ts'),{weaponForm}=await load('art-source/animation/combat/weapon-moves.mjs'),{templateClips}=await load('tools/workbench/live/sword-templates.js');
const hero=await loadImage('public/assets/web/dawn-hero.webp'),production=await loadImage('public/assets/actors/production.webp'),before=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};let skin;try{skin=bindHero(hero)}finally{if(before===undefined)delete globalThis.document;else globalThis.document=before;}
const sheets={hero,skill:hero,skins:[skin],production},dirs=['right','se','down','sw','left','nw','up','ne'],phases=[{id:'start',strike:-.68},{id:'held',strike:0},{id:'after',strike:.16}],W=192,H=192,origin={x:96,y:160};
const def=WEAPONS.find(w=>w.id==='reed_shortbow'),clips=templateClips(weaponForm(def,'bow','base'),def.speed),rows=[],combos=manifest.combinations,board=createCanvas(8*W,combos.length*H),g=board.getContext('2d'),single=createCanvas(W,H),sc=single.getContext('2d');
g.fillStyle='#20304a';g.fillRect(0,0,board.width,board.height);g.fillStyle='white';g.font='13px sans-serif';
const picture=rig=>{const c=createCanvas(W,H),ctx=c.getContext('2d');drawSkin(ctx,rig);return c};
const endpoint=line=>({x:line.x-Math.sin(line.rotation)*line.scaleY,y:line.y+Math.cos(line.rotation)*line.scaleY});
function artDistance(rig,layer,point){sc.clearRect(0,0,W,H);drawSkin(sc,{...rig,layers:[layer],trail:0,flash:0,echoes:[]});const l=Math.floor(point.x)-4,t=Math.floor(point.y)-4;if(l<0||t<0||l+9>W||t+9>H)return null;const a=sc.getImageData(l,t,9,9).data;let min=Infinity;for(let y=0;y<9;y++)for(let x=0;x<9;x++)if(a[(y*9+x)*4+3]>=60)min=Math.min(min,Math.hypot(l+x+.5-point.x,t+y+.5-point.y));return Number.isFinite(min)?min:null;}
function replacement(rig,sprite,density){const original=rig.layers.find(l=>l.name==='near-blade');assert(original);const part={...original.part,x:0,y:0,width:15*density,height:46*density,pivotX:7*density,pivotY:24*density};const next=bowCandidate(rig,{source:sprite,density,part});return {rig:next,layer:next.layers.find(l=>l.name==='near-blade')};}
for(const [ci,combo] of combos.entries())for(const density of manifest.densities){const sprite=await loadImage(d+combo.files[density+'x']);let maxGrip=0,maxTips=0,missing=0,mzIssues=0,bodies=0,overlayCount=0,afterNoArrow=0,frames=0;const samples=[];
 for(const clip of clips)for(const [i,dir] of dirs.entries())for(const phase of phases){const pose={dir:'down',aimAngle:i*Math.PI/4,weapon:def.id,phase:0,time:0,stage:clip.stage,strike:phase.strike,swordMotion:clip.motion(dir,phase.strike)};
 const base=sampleActorRig(sheets,0,pose,origin,2.6).live;assert(base);const {rig,layer}=replacement(base,sprite,density);const old=base.layers.filter(l=>l.name!=='near-blade'),other=rig.layers.filter(l=>l.name!=='near-blade');assert(old.every((l,i)=>other[i]===l)&&old.length===other.length);bodies++;
 const top=other.find(l=>l.name==='bow-top'),bottom=other.find(l=>l.name==='bow-bottom');assert(top&&bottom);const shaft=other.some(l=>l.name==='shaft');assert.equal(shaft,phase.id!=='after');overlayCount+=top&&bottom?1:0;afterNoArrow+=phase.id==='after'&&!shaft?1:0;
 const pts=[rig.nearHand,endpoint(top),endpoint(bottom)],dist=pts.map(p=>artDistance(rig,layer,p));if(dist.some(x=>x===null))missing++;else{maxGrip=Math.max(maxGrip,dist[0]);maxTips=Math.max(maxTips,dist[1],dist[2]);}
 const capture={bones:{hand:[rig.nearHand.x,rig.nearHand.y,0]},points:{grip:[layer.x,layer.y]},layers:[]};const issues=inspectMotion({chains:[],bones:{},parts:[],clips:{[phase.id]:{}}},phase.id,0,capture,{sockets:{grip:'hand'},tolerance:1e-5});mzIssues+=issues.length;
 const c=picture(rig);frames++;assert(c.getContext('2d').getImageData(0,0,W,H).data.some((v,k)=>k%4===3&&v>0));samples.push({stage:clip.stage,dir,phase:phase.id,dist,hash:createHash('sha256').update(c.toBuffer('image/png')).digest('hex')});
 if(density===4&&clip.stage===0&&phase.id==='held'){g.drawImage(c,i*W,ci*H);g.fillText(combo.id+' '+dir,i*W+4,ci*H+15);}
 }
 rows.push({combo:combo.id,density,frames,maxGrip,maxTips,missing,mzIssues,bodies,overlayCount,afterNoArrow,samples});
}
const density=4,sprite=await loadImage(d+combos[0].files['4x']),clip=clips[0],pose={dir:'down',aimAngle:0,weapon:def.id,phase:0,time:0,stage:clip.stage,strike:0,swordMotion:clip.motion('right',0)},base=sampleActorRig(sheets,0,pose,origin,2.6).live;
const good=replacement(base,sprite,density),erase=createCanvas(sprite.width,sprite.height),eg=erase.getContext('2d');eg.drawImage(sprite,0,0);eg.clearRect(0,0,15*density,16*density);const bad=replacement(base,erase,density),pt=endpoint(base.layers.find(l=>l.name==='bow-top'));const normal=artDistance(good.rig,good.layer,pt),broken=artDistance(bad.rig,bad.layer,pt);
const erasedGrip=createCanvas(sprite.width,sprite.height),gg=erasedGrip.getContext('2d');gg.drawImage(sprite,0,0);gg.clearRect(3*density,20*density,8*density,8*density);const bg=replacement(base,erasedGrip,density),normalGrip=artDistance(good.rig,good.layer,base.nearHand),brokenGrip=artDistance(bg.rig,bg.layer,base.nearHand);
const result={scope:'Native default reed shortbow pose, replacing only displayed bow art after existing animated overlay sampling, not an official heldArt integration or weapon mechanics. Eight actual directions, three existing authored clips, three phases. Same unmodified bow/string/arrow runtime.',frames:rows.reduce((n,r)=>n+r.frames,0),maxGrip:Math.max(...rows.map(r=>r.maxGrip)),maxTips:Math.max(...rows.map(r=>r.maxTips)),missing:rows.reduce((n,r)=>n+r.missing,0),mzIssues:rows.reduce((n,r)=>n+r.mzIssues,0),overlayCount:rows.reduce((n,r)=>n+r.overlayCount,0),bodies:rows.reduce((n,r)=>n+r.bodies,0),afterNoArrow:rows.reduce((n,r)=>n+r.afterNoArrow,0),negative:{normal,broken,normalGrip,brokenGrip,detected:(normal!==null&&normal<=1.5&&(broken===null||broken>1.5))&&(normalGrip!==null&&normalGrip<=1.5&&(brokenGrip===null||brokenGrip>1.5))},rows};
result.pass=result.maxGrip<=1.5&&result.maxTips<=1.5&&!result.missing&&!result.mzIssues&&result.negative.detected;
writeFileSync(d+'preview/native-motion.json',JSON.stringify(result,null,2)+'\n');writeFileSync(d+'preview/native-motion.png',board.toBuffer('image/png'));console.log({...result,rows:undefined});if(!result.pass)process.exitCode=1;
