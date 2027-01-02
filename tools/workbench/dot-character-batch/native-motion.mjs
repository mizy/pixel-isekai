import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {load} from '../frames.mjs';
import {sourceMatch} from '../../../.agents/skills/pixel-benchmark/scripts/atom-registration.mjs';
import {actionPose} from '../../../.agents/skills/pixel-benchmark/scripts/atom-motion-quality.mjs';
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe,assemblyBase}=await load('assets');
const {sampleActorRig,drawSkin}=await load('animation');
const image=p=>loadImage('public/assets/'+p),json=p=>JSON.parse(readFileSync('public/assets/'+p));
const hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,json);
const previous=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};
let skin;try{skin=bindHero(hero);}finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
const skins=bindResidentLibrary(skin);skins[0]=skin;
const sheets={hero,skill:hero,production:await image('actors/production.webp'),assembly:lib,skins};
const D=process.argv[2]?.replace(/\/$/,'')+'/',cfg=JSON.parse(readFileSync(D+'character.json')),hostId=process.env.DOT_ACTOR_HOST??cfg.host,mix=process.env.DOT_ACTOR_MIX??'full',out=D+'preview'+(hostId===cfg.host?'':'/second-host-'+mix);mkdirSync(out,{recursive:true});
const dirNames=['down','se','right','ne','up','nw','left','sw'],actual=['down','right','right','right','up','left','left','left'],native=['down','se','right','ne','up','ne','right','se'];
const actions={idle:[0,.5,.875],walk:[.125,.375,.75],run:[.125,.375,.75],attack:[0,.5,1],cast:[.15,.5,.85]};
const originalCell=+Object.keys(lib.cells).find(k=>lib.cells[k].id===hostId),host=lib.cells[originalCell];
const all=Object.fromEntries(['face','hair','coat','skirt','socks','shoes',...(cfg.hasHat?['hat']:[])].map(s=>[s,cfg.id+'-'+s]));
const slots=mix==='baseline'?host.slots:mix==='full'?all:{...host.slots,...Object.fromEntries(Object.entries(all).filter(([slot])=>(mix==='upper')===['face','hair','coat'].includes(slot)))};
const recipe={...host,slots};
const candidateLib=cfg.compareOriginal?{...lib,originalCast:{...(lib.originalCast??lib.cast),[host.id]:recipe}}:lib;
withRecipe(lib,originalCell,recipe);await lib.prepare(recipe.slots);await lib.prepare(host.slots);
const W=440,H=720,sha=d=>createHash('sha256').update(d).digest('hex'),canvas=createCanvas(W,H),ctx=canvas.getContext('2d'),castBefore=sha(readFileSync('public/assets/actors/cast.json'));
const records=[];
function render(cell,r,d,action,phase,target=canvas){
 const n=lib.bases[assemblyBase(r.body)].views[native[d]].frames[action]?.length;assert(n);
 const pose={dir:actual[d],aimAngle:(2-d)*Math.PI/4,phase:0,...actionPose(action,phase,n)};
 const live=sampleActorRig({...sheets,assembly:withRecipe(r===recipe?candidateLib:lib,cell,r)},cell,pose,{x:220,y:675},12).live;
 assert(live&&live.layers.length);
 const g=target.getContext('2d');g.clearRect(0,0,W,H);drawSkin(g,live);
 const data=g.getImageData(0,0,W,H).data;let x0=W,y0=H,x1=-1,y1=-1,pixels=0,border=0;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(data[(y*W+x)*4+3]>=128){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);pixels++;if(x===0||y===0||x===W-1||y===H-1)border++;}
 let seen=new Uint8Array(W*H),comps=[];for(let k=0;k<W*H;k++){if(seen[k]||data[k*4+3]<128)continue;seen[k]=1;let q=[k];for(let j=0;j<q.length;j++){let n=q[j],x=n%W,y=Math.floor(n/W);for(let yy=Math.max(0,y-1);yy<=Math.min(H-1,y+1);yy++)for(let xx=Math.max(0,x-1);xx<=Math.min(W-1,x+1);xx++){const z=yy*W+xx;if(!seen[z]&&data[z*4+3]>=128){seen[z]=1;q.push(z)}}}comps.push(q.length);}
 return{live,bounds:[x0,y0,x1,y1],pixels,border,components:comps.sort((a,b)=>b-a),hash:sha(data)};
}
let missing=0,clipped=0,nonfinite=0,otherSlotsStable=0,frames=0;const sheet=createCanvas(8*200,4*230),g=sheet.getContext('2d');g.fillStyle='#203347';g.fillRect(0,0,sheet.width,sheet.height);g.fillStyle='#f4eee2';g.font='15px sans-serif';const oldSheet=createCanvas(8*200,4*230),og=oldSheet.getContext('2d');og.fillStyle='#203347';og.fillRect(0,0,oldSheet.width,oldSheet.height);og.fillStyle='#f4eee2';og.font='15px sans-serif';
const snapshots=[['idle',.5],['walk',.375],['run',.375],['cast',.5]];
for(let dir=0;dir<8;dir++)for(const [action,phases]of Object.entries(actions)){
 let hashes=[];
 for(const phase of phases){
  const a=render(originalCell,recipe,dir,action,phase);frames++;hashes.push(a.hash);clipped+=a.border>0?1:0;nonfinite+=a.live.layers.some(l=>![l.x,l.y,l.rotation,l.scaleX,l.scaleY].every(Number.isFinite))?1:0;
  const items=lib.items[native[dir]];
  const matches=Object.entries(recipe.slots).filter(([slot,id])=>id?.startsWith(cfg.id)).map(([slot,id])=>Object.values(items[slot][id]).some(p=>a.live.layers.some(l=>sourceMatch(l,p)||l.source===p.source)));missing+=matches.some(m=>!m)?1:0;
  if(a.components.slice(1).some(n=>n>=20)){
   mkdirSync(out+'/motion-failures',{recursive:true});
   writeFileSync(out+'/motion-failures/'+dirNames[dir]+'-'+action+'-'+String(phase).replace('.','_')+'.png',canvas.toBuffer('image/png'));
  }
  const row=snapshots.findIndex(([act,p])=>act===action&&p===phase);
  if(row>=0){g.fillStyle='#f4eee2';g.fillText(dirNames[dir]+' / '+action,dir*200+6,row*230+18);g.drawImage(canvas,0,235,440,455,dir*200+3,row*230+25,194,200.61);if(dir===0&&action==='idle')writeFileSync(out+'/front.png',canvas.toBuffer('image/png'));}
  const b=render(originalCell,{...recipe,slots:{...recipe.slots,face:host.slots.face,hair:host.slots.hair,coat:host.slots.coat}},dir,action,phase);
  const layers=z=>z.live.layers.filter(l=>['skirt','nearBoot','farBoot','near','far'].includes(l.name)).map(l=>[l.name,l.x,l.y,l.rotation,l.scaleX,l.scaleY,l.part]);
  if(JSON.stringify(layers(a))===JSON.stringify(layers(b)))otherSlotsStable++;
  let before=null;
  if(cfg.compareOriginal){const old=render(originalCell,host,dir,action,phase);before={components:old.components,pixels:old.pixels,hash:old.hash,border:old.border};if(row>=0){og.fillStyle='#f4eee2';og.fillText(dirNames[dir]+' / '+action,dir*200+6,row*230+18);og.drawImage(canvas,0,235,440,455,dir*200+3,row*230+25,194,200.61);}}
  records.push({dir:dirNames[dir],action,phase,bounds:a.bounds,pixels:a.pixels,mayClip:a.border,matches,components:a.components,hash:a.hash,...(before?{before}:{} )});
 }
 assert(new Set(hashes).size>1,'static '+dirNames[dir]+' '+action);
}
writeFileSync(out+'/native-eight.png',sheet.toBuffer('image/png'));
if(cfg.compareOriginal)writeFileSync(out+'/old-native-eight.png',oldSheet.toBuffer('image/png'));
const summary={candidate:{...recipe,id:cfg.id},host:host.id,frames,controls:frames,missing,clipped,nonfinite,otherSlotsStable,originalFullControlFrames:cfg.compareOriginal?frames:0,originalDetachedFrames:cfg.compareOriginal?records.filter(r=>r.before?.components.slice(1).some(x=>x>=20)).length:undefined,castUnchanged:castBefore===sha(readFileSync('public/assets/actors/cast.json')),records};
writeFileSync(out+'/native-report.json',JSON.stringify(summary,null,2)+'\n');
writeFileSync(out+'/outfit.json',JSON.stringify({...recipe,id:cfg.id},null,2)+'\n');
const detached=records.filter(r=>r.components.slice(1).some(x=>x>=20)).length;console.log({...summary,records:undefined,detached});assert(!missing&&!clipped&&!nonfinite&&summary.castUnchanged&&!detached);
// Export actual native 8-way synchronized walk frames, not interpolated sprites.
const anim=createCanvas(960,540),ag=anim.getContext('2d');const videoOut='.verify/'+cfg.id+'/motion-frames';mkdirSync(videoOut,{recursive:true});const walkAudit=[];
for(let f=0;hostId===cfg.host&&f<32;f++){
 ag.fillStyle='#203347';ag.fillRect(0,0,960,540);ag.fillStyle='white';ag.font='17px sans-serif';
 for(let i=0;i<8;i++){const x=i%4*240,y=Math.floor(i/4)*270;const sample=render(originalCell,recipe,i,'walk',f/32);walkAudit.push({dir:dirNames[i],phase:f/32,border:sample.border,largestSecondary:sample.components[1]??0,components:sample.components.slice(0,5)});ag.fillText(dirNames[i],x+12,y+24);ag.drawImage(canvas,0,230,440,460,x+24,y+32,192,200.72);}
 writeFileSync(videoOut+'/'+String(f).padStart(3,'0')+'.png',anim.toBuffer('image/png'));
}

if(walkAudit.length){const flags=walkAudit.filter(r=>r.border>0||r.largestSecondary>=20);writeFileSync(out+'/native-walk-audit.json',JSON.stringify({scope:'advisory; actual exported GIF walk samples, visually inspect flags',samples:walkAudit.length,flags,records:walkAudit},null,2)+'\n');console.log('Actual walk GIF audit:',walkAudit.length,'frames;',flags.length,'advisories');}
