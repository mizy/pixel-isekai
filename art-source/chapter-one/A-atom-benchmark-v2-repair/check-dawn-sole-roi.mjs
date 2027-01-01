import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync} from 'node:fs';
import {load} from '../../../tools/workbench/frames.mjs';
import {rasterizer,bounds,union} from '../../../.agents/skills/pixel-benchmark/scripts/atom-layers.mjs';
import {sourceMatch} from '../../../.agents/skills/pixel-benchmark/scripts/atom-registration.mjs';
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe}=await load('assets');
const {sampleActorRig,drawSkin}=await load('animation');
const image=p=>loadImage('public/assets/'+p),json=p=>JSON.parse(readFileSync('public/assets/'+p));
const hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,json);
const prev=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};
const skin=bindHero(hero);if(prev===undefined)delete globalThis.document;else globalThis.document=prev;
const skins=bindResidentLibrary(skin);skins[0]=skin;
const sheets={hero,skill:hero,production:await image('actors/production.webp'),assembly:lib,skins};
const native=['down','se','right','ne','up','ne','right','se'],dirs=['down','se','right','ne','up','nw','left','sw'],actual=['down','right','right','right','up','left','left','left'];
const size=768,scale=12,raster=rasterizer(drawSkin,size),c=createCanvas(size,size),ctx=c.getContext('2d');
const hosts=['male','female','sturdy'].map(body=>({cell:+Object.keys(lib.cells).find(k=>+k>1&&lib.cells[k].body===body),body}));
const variants=['dawn','dot-ranger-shoes','dot-rena-shoes'];
for(const id of variants)await lib.prepare({shoes:id});
const root='art-source/chapter-one/A-atom-benchmark-v2-repair/', before=process.argv.includes('--before');
const f=JSON.parse(readFileSync(root+'mixed-footwear-fit.json')).targets['shoes/dawn'];
for(const [d,parts] of Object.entries(f))for(const [bone,v] of Object.entries(parts)){
 const p=lib.items[d].shoes.dawn[bone];p.box=before?v.beforeSoleFit:v.after;
}

function sample(cell,slots,i){return sampleActorRig({...sheets,assembly:withRecipe(lib,cell,{...lib.cells[cell],slots})},cell,{dir:actual[i],aimAngle:(2-i)*Math.PI/4,moving:true,sprint:true,phase:0,stride:.25,time:0},{x:384,y:656},scale).live;}
const band=[.2,.75,.8,.98];
function localPoint(p,l){const dx=p%size+.5-l.x,dy=Math.floor(p/size)+.5-l.y,a=Math.cos(l.rotation),b=Math.sin(l.rotation);return [(a*dx+b*dy)/l.scaleX+l.part.pivotX,(-b*dx+a*dy)/l.scaleY+l.part.pivotY];}
function roi(mask,coords){
 const ps=[...mask].map(p=>({p,q:coords(p)}));const x=ps.map(x=>x.q[0]),y=ps.map(x=>x.q[1]),box=[Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)];
 return ps.filter(({q:[u,v]})=>{const xx=(u-box[0])/(box[2]-box[0]),yy=(v-box[1])/(box[3]-box[1]);return xx>=band[0]&&xx<=band[2]&&yy>=band[1]&&yy<=band[3];}).map(x=>x.p);
}
function pixels(rig){ctx.clearRect(0,0,size,size);drawSkin(ctx,rig);return c;}
const board=createCanvas(4*210+185,6*190),g=board.getContext('2d');g.fillStyle='#20304a';g.fillRect(0,0,board.width,board.height);g.font='13px sans-serif';g.fillStyle='white';
const rows=[];let row=0;
for(const host of hosts)for(let i=0;i<8;i++){
 const control=raster(sample(host.cell,{},i));
 for(const id of variants){const rig=sample(host.cell,{shoes:id},i),frame=raster(rig);
 for(const [bone,piece] of Object.entries(lib.items[native[i]].shoes[id])){
  const layer=control.layers.find(l=>l.group===bone);if(!layer?.mask.size)throw Error('no control '+bone);
  const target=new Set();for(const l of frame.layers)if(sourceMatch(l.layer,piece,bone))for(const p of l.mask)target.add(p);
  const global=roi(layer.mask,p=>[p%size+.5,Math.floor(p/size)+.5]),local=roi(layer.mask,p=>localPoint(p,layer.layer));
  const gap=points=>100*(1-points.filter(p=>target.has(p)).length/Math.max(1,points.length));
  const datum={body:host.body,direction:dirs[i],bone,id,rotation:layer.layer.rotation,globalMiss:gap(global),localMiss:gap(local),globalCount:global.length,localCount:local.length,controlScale:[layer.layer.scaleX,layer.layer.scaleY],sourceOverlap:100*[...layer.mask].filter(p=>target.has(p)).length/layer.mask.size};rows.push(datum);
  if(host.body==='female'&&((dirs[i]==='ne'&&bone==='farBoot')||(dirs[i]==='se'&&bone==='nearBoot'))){
   const y=row*190,b=bounds(layer.mask,size),r=160,center=[b.x+b.w/2,b.y+b.h/2],x0=Math.round(center[0]-r/2),y0=Math.round(center[1]-r/2);g.fillText(id,5,y+35);g.fillText(dirs[i]+'/'+bone,5,y+55);g.fillText('global miss '+datum.globalMiss.toFixed(1)+'%',5,y+80);g.fillText('local miss '+datum.localMiss.toFixed(1)+'%',5,y+100);
   g.drawImage(pixels(control.rig),x0,y0,r,r,185,y,175,175);g.drawImage(pixels(rig),x0,y0,r,r,395,y,175,175);
   for(const [k,points] of [global,local].entries()){
    const x=605+k*210;
    g.drawImage(pixels(rig),x0,y0,r,r,x,y,175,175);
    for(const p of points){const xx=p%size-x0,yy=Math.floor(p/size)-y0;if(xx>=0&&xx<r&&yy>=0&&yy<r){g.fillStyle=target.has(p)?'rgba(0,255,140,.7)':'rgba(255,45,45,.8)';g.fillRect(x+xx*175/r,y+yy*175/r,1.1,1.1);}}
    g.fillStyle='white';g.fillText(k?'bone-local ROI':'axis-aligned ROI',x+10,y+186);
   }
   row++;
  }
 }
 }
}
writeFileSync('.verify/dot-v2-shoe-roi-'+(before?'before':'after')+'.json',JSON.stringify(rows,null,2)+'\n');
writeFileSync(root+'preview/dawn-sole-roi-'+(before?'before':'after')+'.png',board.toBuffer('image/png'));
for(const id of variants){let a=rows.filter(r=>r.id===id);console.log(id,'globalAvg',a.reduce((n,r)=>n+r.globalMiss,0)/a.length,'localAvg',a.reduce((n,r)=>n+r.localMiss,0)/a.length,'female ne far',a.find(r=>r.body==='female'&&r.direction==='ne'&&r.bone==='farBoot'))}

for(const [d,parts] of Object.entries(f))for(const [bone,v] of Object.entries(parts))lib.items[d].shoes.dawn[bone].box=v.after;
