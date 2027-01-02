import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {load} from '../../../tools/workbench/frames.mjs';
import {actionPose} from '../../../.agents/skills/pixel-benchmark/scripts/atom-motion-quality.mjs';
import {silhouette} from '../../../.agents/skills/pixel-benchmark/scripts/atom-metrics.mjs';
import {sourceMatch} from '../../../.agents/skills/pixel-benchmark/scripts/atom-registration.mjs';
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe,assemblyBase}=await load('assets'),{sampleActorRig,drawSkin}=await load('animation'),image=p=>loadImage('public/assets/'+p),json=p=>JSON.parse(readFileSync('public/assets/'+p));
const hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,json);globalThis.document={createElement:()=>createCanvas(1,1)};const skins=bindResidentLibrary(bindHero(hero)),sheets={skins,assembly:lib,production:await image('actors/production.webp')};
const D='art-source/characters/dot-mineral-appraiser/preview/wardrobe-fit/',ids=['vera','aila','bain','geln'],variants={baseline:{},coat:{coat:'dot-mineral-appraiser-coat-wardrobe'},socks:{socks:'dot-mineral-appraiser-socks-wardrobe'},both:{coat:'dot-mineral-appraiser-coat-wardrobe',socks:'dot-mineral-appraiser-socks-wardrobe'}};
const dirs=['down','se','right','ne','up','nw','left','sw'],actual=['down','right','right','right','up','left','left','left'],native=['down','se','right','ne','up','ne','right','se'];
const actions={idle:[0,.5,.875],walk:[.125,.375,.75],run:[.125,.375,.75],attack:[0,.5,1],cast:[.15,.5,.85]},out=createCanvas(1920,490),g=out.getContext('2d');g.fillStyle='#24394c';g.fillRect(0,0,out.width,out.height);g.font='15px sans-serif';g.fillStyle='white';
const c=createCanvas(192,192),ctx=c.getContext('2d'),rows=[],summary=[];
function layers(l){return l.layers.map(z=>[z.name,z.x,z.y,z.rotation,z.scaleX,z.scaleY,z.alpha,z.part]);}
function draw(cell,r,i,act,phase){
 const n=lib.bases[assemblyBase(r.body)].views[native[i]].frames[act]?.length;if(!n)throw Error('missing native motion '+r.id+'/'+act);
 const l=sampleActorRig({...sheets,assembly:withRecipe(lib,cell,r)},cell,{dir:actual[i],aimAngle:(2-i)*Math.PI/4,...actionPose(act,phase,n)},{x:96,y:176},5.4).live;
 ctx.clearRect(0,0,192,192);drawSkin(ctx,l);const pixels=ctx.getImageData(0,0,192,192).data,s=silhouette(pixels,192);
 return {l,pixels,s};
}
for(const [h,id]of ids.entries()){
 const cell=+Object.keys(lib.cells).find(k=>lib.cells[k].id===id),base=lib.cells[cell];await lib.prepare(base.slots);
 const baselines=new Map();
 for(const [v,slots]of Object.entries(variants)){
  const recipe={...base,slots:{...base.slots,...slots}};await lib.prepare(recipe.slots);
  const group=[];
  for(let i=0;i<8;i++)for(const [act,phases]of Object.entries(actions))for(const phase of phases){
   const key=dirs[i]+'/'+act+'/'+phase,r=draw(cell,recipe,i,act,phase);
   if(v==='baseline')baselines.set(key,r);
   const b=baselines.get(key),field=lib.items[native[i]],matches=Object.fromEntries(Object.entries(slots).map(([slot,p])=>[slot, Object.values(field[slot][p]).some(part=>r.l.layers.some(l=>sourceMatch(l,part)||l.source===part.source))]));
   let delta=Math.max(0,r.s.detached-b.s.detached),changed=r.pixels.some((x,k)=>x!==b.pixels[k]);const nonfinite=r.l.layers.some(l=>![l.x,l.y,l.rotation,l.scaleX,l.scaleY].every(Number.isFinite));
   const head=z=>layers(z).filter(x=>['head','hair','hat','nod'].includes(x[0]));
   const upperStable=JSON.stringify(head(r.l))===JSON.stringify(head(b.l));
   group.push({host:id,body:recipe.body,variant:v,dir:dirs[i],action:act,phase,detached:r.s.detached,baseDetached:b.s.detached,newDetachedPercent:delta*100,matches,changed,nonfinite,upperStable,empty:!r.s.area});
   const si=Object.keys(variants).indexOf(v);
   if((i===0||i===2)&&act==='idle'&&phase===.5){g.fillStyle='white';g.fillText(id+' '+v,h*480+si*120+5,17+(i===2?245:0));g.drawImage(c,0,0,192,192,h*480+si*120,24+(i===2?245:0),120,120);}
  }
  rows.push(...group);
  summary.push({host:id,body:recipe.body,variant:v,samples:group.length,matched:group.filter(r=>Object.values(r.matches).every(Boolean)).length,headStable:group.filter(r=>r.upperStable).length,empty:group.filter(r=>r.empty).length,nonfinite:group.filter(r=>r.nonfinite).length,changed:group.filter(r=>r.changed).length,newDetachedOver1Percent:group.filter(r=>r.newDetachedPercent>1).length,worstNewDetachedPercent:Math.max(...group.map(r=>r.newDetachedPercent)),worst:group.sort((a,b)=>b.newDetachedPercent-a.newDetachedPercent).slice(0,2)});
 }
}
mkdirSync(D,{recursive:true});writeFileSync(D+'native-mix.png',out.toBuffer('image/png'));const supported=summary.filter(r=>r.body==='male'||r.body==='female'),experimental=summary.filter(r=>r.body==='sturdy');
const pass=supported.every(r=>!r.empty&&!r.nonfinite&&r.headStable===r.samples&&r.matched===r.samples&&r.newDetachedOver1Percent===0);
writeFileSync(D+'native-mix.json',JSON.stringify({rows,summary,supportedScope:['male','female'],experimentalScope:['sturdy'],pass,experimentalPending:experimental.some(r=>r.headStable!==r.samples||r.newDetachedOver1Percent)},null,2)+'\n');
console.log(summary.map(({worst,...r})=>r));
if(!pass)process.exitCode=1;
