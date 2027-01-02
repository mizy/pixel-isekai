import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {load} from './frames.mjs';
import {actionPose} from '../../.agents/skills/pixel-benchmark/scripts/atom-motion-quality.mjs';
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe,assemblyBase}=await load('assets');
const {sampleActorRig,drawSkin}=await load('animation');
const image=p=>loadImage('public/assets/'+p),json=p=>JSON.parse(readFileSync('public/assets/'+p));
const hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,json);
globalThis.document={createElement:()=>createCanvas(1,1)};
const skin=bindHero(hero),skins=bindResidentLibrary(skin);skins[0]=skin;
const sheets={hero,skill:hero,production:await image('actors/production.webp'),assembly:lib,skins};
const dirs=['down','se','right','ne','up','nw','left','sw'],actual=['down','right','right','right','up','left','left','left'],native=['down','se','right','ne','up','ne','right','se'];
const targets={male:3.5,female:3.5,sturdy:3.5,child:2.75,tall:4};
const W=410,H=640,canvas=createCanvas(W,H),ctx=canvas.getContext('2d'),headC=createCanvas(W,H),hc=headC.getContext('2d');
const rows=[],out='.verify/dot-resident-review-20270102/';mkdirSync(out,{recursive:true});
const entries=Object.entries(lib.cells).sort((a,b)=>+a[0]-+b[0]);
const board=createCanvas(8*140+160,entries.length*160),g=board.getContext('2d');g.fillStyle='#203447';g.fillRect(0,0,board.width,board.height);g.fillStyle='#eaf2ff';g.font='12px sans-serif';
const stand=createCanvas(8*140+160,entries.length*160),sg=stand.getContext('2d');sg.fillStyle='#203447';sg.fillRect(0,0,stand.width,stand.height);sg.fillStyle='#eaf2ff';sg.font='12px sans-serif';
const bounds=(c)=>{const a=c.getContext('2d').getImageData(0,0,W,H).data;let x0=W,y0=H,x1=-1,y1=-1,n=0,border=0;const mask=new Uint8Array(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=y*W+x;if(a[i*4+3]<128)continue;mask[i]=1;x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);n++;border+=x===0||y===0||x===W-1||y===H-1?1:0;}return{box:n?[x0,y0,x1,y1]:null,n,border,mask};};
function components(mask){let nums=[];for(let k=0;k<mask.length;k++){if(!mask[k])continue;mask[k]=0;const q=[k];for(let j=0;j<q.length;j++){const n=q[j],x=n%W,y=Math.floor(n/W);for(let yy=Math.max(0,y-1);yy<=Math.min(H-1,y+1);yy++)for(let xx=Math.max(0,x-1);xx<=Math.min(W-1,x+1);xx++){const z=yy*W+xx;if(mask[z]){mask[z]=0;q.push(z)}}}nums.push(q.length);}return nums.sort((a,b)=>b-a);}
const fill=(live,c,filter)=>{const a=c.getContext('2d');a.clearRect(0,0,W,H);drawSkin(a,filter?{...live,layers:live.layers.filter(filter)}:live);return bounds(c);};
function render(cell,r,d,action,phase){const n=lib.bases[assemblyBase(r.body)].views[native[d]].frames[action]?.length;
 const p={dir:actual[d],aimAngle:(2-d)*Math.PI/4,phase:0,...actionPose(action,phase,n)};
 const live=sampleActorRig({...sheets,assembly:withRecipe(lib,cell,r)},cell,p,{x:205,y:600},10).live;if(!live)throw Error('no live '+r.id);
 const full=fill(live,canvas);let bad=components(full.mask);
 const skull=fill(live,headC,l=>l.name==='head');
 const head=fill(live,headC,l=>/^(head|hair|hat|hairBack|hairFront)$/.test(l.name));
 const bodyH=skull.box&&full.box?(full.box[3]-skull.box[1]+1)/(skull.box[3]-skull.box[1]+1):null;
 const visualH=head.box&&full.box?(full.box[3]-head.box[1]+1)/(head.box[3]-head.box[1]+1):null;
 return {r:{dir:dirs[d],action,phase,pixels:full.n,border:full.border,bounds:full.box,skull:skull.box,head:head.box,bareRatio:bodyH,visualRatio:visualH,detached:bad.slice(1).filter(x=>x>=20),detachedFraction:1-(bad[0]??0)/Math.max(1,full.n),nonfinite:live.layers.some(l=>![l.x,l.y,l.rotation,l.scaleX,l.scaleY].every(Number.isFinite)),layers:live.layers.map(l=>l.name)},live};
}
for(let i=0;i<entries.length;i++){const [cell0,r]=entries[i],cell=+cell0;await lib.prepare(r.slots);const records=[],flagged=[];
 const actions={idle:[.5],walk:[.125,.375,.75],run:[.125,.375,.75],cast:[.15,.5,.85],attack:[0,.5,1]};
 const local=createCanvas(8*140,4*160),lg=local.getContext('2d');lg.fillStyle='#203447';lg.fillRect(0,0,local.width,local.height);lg.fillStyle='white';lg.font='11px sans-serif';
 const show=['idle','walk','run','cast'];
 for(let d=0;d<8;d++)for(const [action,phases] of Object.entries(actions))for(let j=0;j<phases.length;j++){
  const phase=phases[j],x=render(cell,r,d,action,phase),m=x.r;records.push(m);
  const row=show.indexOf(action);
  if(row>=0&&(j===1||phases.length===1)){lg.fillText(dirs[d]+' '+action,d*140+4,row*160+11);lg.drawImage(canvas,0,140,W,490,d*140+4,row*160+14,131,156.5);}
  if(action==='idle'){sg.drawImage(canvas,0,140,W,490,160+d*140,i*160+4,130,155.4);}
  if(action==='run'&&j===1){g.drawImage(canvas,0,140,W,490,160+d*140,i*160+4,130,155.4);}
  if(m.detachedFraction>.01||m.border||m.nonfinite||!m.pixels){flagged.push(m);if(flagged.length<=4){mkdirSync(out+r.id,{recursive:true});writeFileSync(out+r.id+'/'+m.dir+'-'+action+'-'+phase+'.png',canvas.toBuffer('image/png'));}}
 }
 const idle=records.filter(x=>x.action==='idle'),range=(k)=>[Math.min(...idle.map(x=>x[k]??0)),Math.max(...idle.map(x=>x[k]??0))];
 const rec={id:r.id,body:r.body,target:targets[r.body],slots:r.slots,proportions:r.proportions,frames:records.length,ratioFront:idle[0].bareRatio,ratioRange:range('bareRatio'),visualRange:range('visualRatio'),ratioReview:Math.abs(idle[0].bareRatio-targets[r.body])>.08,detachedFrames:flagged.filter(x=>x.detachedFraction>.01).length,flags:flagged,records};
 rows.push(rec);for(const a of [g,sg]){a.fillText(r.id,5,i*160+22);a.fillText(r.body+' '+(rec.ratioFront??0).toFixed(2)+' / '+rec.target,5,i*160+40);a.fillText('detach '+rec.detachedFrames+'/'+rec.frames,5,i*160+58);}
 writeFileSync(out+r.id+'-sheet.png',local.toBuffer('image/png'));console.log(r.id,rec.ratioFront?.toFixed(3),rec.detachedFrames,rec.frames);
}
writeFileSync(out+'standing.png',stand.toBuffer('image/png'));writeFileSync(out+'run.png',board.toBuffer('image/png'));
writeFileSync(out+'audit.json',JSON.stringify({revision:execFileSync('git',['rev-parse','origin/main']).toString().trim(),scope:'actual existing cast only, head layer bare ratio with clothed feet; diagnostics not canonical barefoot standard or aesthetic approval; mirrored views labeled; no new cast registered',rows},null,2)+'\n');
