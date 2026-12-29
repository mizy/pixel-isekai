import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {paintPaperThreshold,paintPaperMotion,paperMotionRegionHash} from '../studio-paper-motion.mjs';import path from 'node:path';import os from 'node:os';import {fileURLToPath} from 'node:url';import assert from 'node:assert/strict';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=process.env.PIXEL_REPO??path.resolve(here,'../../../..');
const {chromium}=await import(path.join(repo,'node_modules/playwright-core/index.mjs'));
const root=path.join(repo,'public/assets/environments/forgotten-studio'),extra=path.join(repo,'art-source/interior-isekai-v1/studies/atelier-props/baked');
const old=JSON.parse(fs.readFileSync(path.join(root,'studio-art.json'),'utf8')).assets,added=JSON.parse(fs.readFileSync(path.join(extra,'interior-art-extension.json'),'utf8')).assets;
const L=JSON.parse(fs.readFileSync(path.join(here,'layout.json'),'utf8'));
const encode=file=>'data:image/png;base64,'+fs.readFileSync(file).toString('base64');
const rows=[...old.map(x=>({...x,data:encode(path.join(root,x.file)),paper:true})),...added.map(x=>({...x,data:encode(path.join(extra,x.file)),paper:false}))];
const map=new Map(rows.map(x=>[x.id,x]));
const rect=([id,x,y])=>{const a=map.get(id);assert.ok(a,id);return {id,x:x-a.anchor.x,y:y-a.anchor.y,w:a.logicalWidth,h:a.logicalHeight}};
const [cx,cy,cw,ch]=L.visualCombatClearRect;
const intersect=(r)=>r.x<cx+cw&&r.x+r.w>cx&&r.y<cy+ch&&r.y+r.h>cy;
const props=L.props.map(rect);assert.ok(props.every(p=>!intersect(p)),'A tall asset crosses the reserved visual combat rectangle');
const hero='data:image/webp;base64,'+fs.readFileSync(path.join(repo,'public/assets/web/dawn-hero.webp')).toString('base64');
const motionDir=process.env.STUDIO_MOTION_DIR;
const html=`<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#141927;width:100%;height:100%;display:grid;place-items:center}canvas{width:min(100vw,calc(100vh * 16/9));height:auto;display:block}</style><canvas id="scene" width="1440" height="810"></canvas><script>
const rows=${JSON.stringify(rows)},source=${JSON.stringify(hero)},L=${JSON.stringify(L)},C=document.getElementById('scene'),c=C.getContext('2d',{willReadFrequently:true}),map={};
${paintPaperThreshold.toString()}
${paintPaperMotion.toString()}
${paperMotionRegionHash.toString()}
let motionPhase=null;
const load=async src=>{const i=new Image();i.src=src;await i.decode();return i};
const B=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)};
function tile(id,x,y){const a=map[id];c.drawImage(a.img,x,y,a.logicalWidth,a.logicalHeight)}
function at(id,x,y,state){const a=map[id];c.save();
 if(state==='cold')c.filter=a.paper?'saturate(0.24) brightness(0.86)':'saturate(0.10) brightness(0.79)';
 else c.filter=id==='large_canvas'?'saturate(1.12) brightness(1.09)':a.paper?'saturate(0.62) brightness(0.88)':'saturate(0.65) brightness(0.87)';
 if(motionPhase===null||!paintPaperMotion(c,a,id,x,y,motionPhase))c.drawImage(a.img,x-a.anchor.x,y-a.anchor.y,a.logicalWidth,a.logicalHeight);c.restore();}
function heroAt(x,y){const w=45*.85;c.drawImage(H,0,96,96,96,x-w/2,y-w*94/96,w,w)}
function glow(x,y,rx,ry,color){c.save();c.translate(x,y);c.scale(1,ry/rx);const g=c.createRadialGradient(0,0,0,0,0,rx);g.addColorStop(0,color);g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.fillRect(-rx,-rx,rx*2,rx*2);c.restore()}
let H;function paint(state,time,view,phase=null){motionPhase=phase;
 const [x0,y0,w,h]=L.floor,[dx,dy]=L.proposedSouthThreshold.at; const night=time==='night';
 c.setTransform(3,0,0,3,0,0);c.imageSmoothingEnabled=false;B(0,0,480,270,'#141927');
 for(let y=y0;y<y0+h;y+=16)for(let x=x0;x<x0+w;x+=16){
  const n=((x/16)*13+(y/16)*7+(x/16)*(y/16)*5)%29;
  const edge=x<160||x>=320||y<104||y>=224;
  tile(edge&&n<3?'paper_pigment':n<(edge?9:3)?'paper_crease':'paper_floor',x,y)
 }
 // Thin paper-crease treatment and muted apron bands: all flush with the floor.
 c.save();c.beginPath();c.rect(x0,y0,w,h);c.clip();
 B(x0,y0,96,h,'rgba(35,41,62,.14)');B(x0+w-96,y0,96,h,'rgba(35,41,62,.14)');
 B(x0+4,y0+4,w-8,1,'rgba(219,224,227,.12)');B(x0+4,y0+h-5,w-8,1,'rgba(24,28,43,.16)');
 for(const xx of [160,320]){B(xx-1,y0,1,h,'rgba(34,39,59,.12)');B(xx,y0,1,h,'rgba(220,224,234,.11)')}
 // The center stays softly textured; unlike a rug, permanent floor marks are low-contrast and not circular.
 for(let yy=112;yy<224;yy+=32){const start=160+((yy/16)%3)*12;B(start,yy,160-(start-160)-14,1,'rgba(205,210,222,.07)')}
 c.restore();
 for(let x=x0;x<x0+w;x+=16)tile('wall',x,y0-32);
 // A recessed painting surface, decorative wall framing only; not a platform or collision.
 B(174,y0-32,132,31,'rgba(23,26,47,.34)');B(174,y0-32,2,31,'#606478');B(304,y0-32,2,31,'#606478');B(174,y0-32,132,2,'#77798c');
 B(x0,y0-32,w,2,'#575c71');B(x0,y0-1,w,2,'#3a4052');B(x0,y0-7,w,1,'rgba(188,199,214,.13)');
 for(const xx of [64,160,320,415]){B(xx-2,y0-32,4,32,'#41465b');B(xx-1,y0-32,1,32,'#777b8e')}
 B(x0-8,y0,8,h+4,'#303647');B(x0+w,y0,8,h+4,'#303647');B(x0-3,y0,3,h,'#555967');B(x0+w,y0,3,h,'#555967');
 for(const p of L.wallHangs)at(...p,state);for(const p of L.decals)at(...p,state);
 if(motionPhase!==null)at('door_trim',dx,dy+7,state);
 const pos=L[view];const list=[...L.props.map(p=>({id:p[0],x:p[1],y:p[2]})),{hero:true,x:pos[0],y:pos[1]}].sort((a,b)=>a.y-b.y);
 for(const p of list){
  if(p.hero)heroAt(p.x,p.y);else{at(p.id,p.x,p.y,state);if(p.id==='drawing_table')for(const surface of L.surfaceProps)at(...surface,state);}
 }
 paintPaperThreshold(B,(id,x,y)=>at(id,x,y,state),x0,dy,w,dx,motionPhase===null);
 // Environmental light is distinct from attack telegraphs, deliberately never circular hard-edged.
 c.save();c.beginPath();c.rect(x0-8,y0-32,w+16,h+42);c.clip();
 if(night)B(x0-8,y0-32,w+16,h+42,'rgba(16,19,49,.22)');
 // Low-contrast edge vignettes distinguish the final chamber without markings on combat ground.
 const leftShade=c.createLinearGradient(x0,y0,x0+96,y0);leftShade.addColorStop(0,'rgba(20,25,44,.20)');leftShade.addColorStop(1,'rgba(20,25,44,0)');c.fillStyle=leftShade;c.fillRect(x0,y0,96,h);
 const rightShade=c.createLinearGradient(x0+w,y0,x0+w-96,y0);rightShade.addColorStop(0,'rgba(20,25,44,.20)');rightShade.addColorStop(1,'rgba(20,25,44,0)');c.fillStyle=rightShade;c.fillRect(x0+w-96,y0,96,h);
 c.globalCompositeOperation='screen';
 glow(95,90,48,60,night?'rgba(93,125,192,.08)':'rgba(138,166,213,.13)');
 glow(383,90,48,60,night?'rgba(93,125,192,.08)':'rgba(138,166,213,.13)');
 // Focus light is the original unfinished canvas, never a circle on the arena floor.
 glow(240,52,64,48,state==='restored'?(night?'rgba(164,187,231,.24)':'rgba(170,191,222,.30)'):(night?'rgba(138,158,190,.11)':'rgba(138,158,190,.16)'));
 if(state==='restored'){glow(112,150,46,30,'rgba(207,146,81,.08)');glow(380,144,38,50,'rgba(162,137,203,.08)');}
 c.restore();
 const stats=([x,y,w,h])=>{const data=c.getImageData(x*3,y*3,w*3,h*3).data;let s=0,v=0,n=0;for(let i=0;i<data.length;i+=4){let a=Math.max(data[i],data[i+1],data[i+2]),b=Math.min(data[i],data[i+1],data[i+2]);s+=a?(a-b)/a:0;v+=a/255;n++}return{meanSaturation:s/n,meanValue:v/n,pixels:n}};
 const info={center:stats(L.visualCombatClearRect),left:stats([64,64,96,176]),right:stats([320,64,96,176]),canvasFocus:stats([206,36,68,60])};
 c.globalCompositeOperation='source-over';B(0,256,480,14,'#172337');c.fillStyle='#e5d7c5';c.textAlign='center';c.font='bold 8px sans-serif';c.fillText('遗忘画室最终画布 · '+(state==='cold'?'失色':'复色')+' · '+(night?'夜光':'日光')+' · 同空间离线候选',240,266);c.textAlign='left';
 return info;
}
(async()=>{for(const a of rows){a.img=await load(a.data);if(a.img.width!==a.logicalWidth*3||a.img.height!==a.logicalHeight*3)throw Error('wrong asset dimensions: '+a.id);map[a.id]=a}H=await load(source);window.__study={paint,center:()=>paperMotionRegionHash(c,L.visualCombatClearRect)};paint('cold','day','entry');document.body.dataset.ready='1'})().catch(e=>{document.body.dataset.error=String(e);throw e});
</script>`;
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'paper-deep-study-')),file=path.join(tmp,'preview.html');fs.writeFileSync(file,html);
const errors=[],shots=[],browser=await chromium.launch({...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'}),headless:true});
if(motionDir){
 fs.mkdirSync(motionDir,{recursive:true});const frames=[];
 try{for(const [w,h] of [[568,320],[844,390]]){
  const page=await browser.newPage({viewport:{width:w,height:h}});
  page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.goto('file://'+file);await page.waitForFunction(()=>document.body.dataset.ready==='1');
  await page.evaluate(()=>{for(let j=0;j<3;j++){window.__study.paint('restored','night','entry',0);window.__study.center();}});
  for(let i=0;i<8;i++){
   const phase=i*.55;await page.evaluate(phase=>window.__study.paint('restored','night','entry',phase),phase);
   const centerHash=await page.evaluate(()=>window.__study.center());
   const name='motion-'+w+'x'+h+'-'+i+'.png',png=await page.screenshot({path:path.join(motionDir,name)});
   frames.push({w,h,i,phase,centerHash,sha256:createHash('sha256').update(png).digest('hex'),name});
  }
  await page.close();
 }}finally{await browser.close();fs.rmSync(tmp,{recursive:true,force:true});}
 fs.writeFileSync(path.join(motionDir,'motion-receipt.json'),JSON.stringify({scope:'offline art candidate only, not a playable room',frames,errors},null,2)+'\n');
 for(const w of [568,844]){
  const f=frames.filter(v=>v.w===w);if(new Set(f.map(v=>v.sha256)).size<3||new Set(f.map(v=>v.centerHash)).size!==1)throw Error('motion or clear zone boundary failed '+w);
 }
 if(errors.length)throw Error(errors.join('\n'));

 process.exit(0);
}
try{
 for(const [w,h] of [[844,390],[568,320]]){
  const p=await browser.newPage({viewport:{width:w,height:h}});p.on('pageerror',e=>errors.push(String(e)));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});await p.goto('file://'+file);await p.waitForFunction(()=>document.body.dataset.ready==='1');
  for(const state of ['cold','restored'])for(const time of ['day','night']){
    const info=await p.evaluate(([s,t])=>window.__study.paint(s,t,'entry'),[state,time]);const name=state+'-'+time+'-entry-'+w+'x'+h+'.png';await p.screenshot({path:path.join(here,name)});shots.push({name,state,time,view:'entry',...info});
  }
  if(w===844)for(const view of ['west','east']){
    const info=await p.evaluate(v=>window.__study.paint('restored','day',v),view);const name='restored-day-'+view+'-'+w+'x'+h+'.png';await p.screenshot({path:path.join(here,name)});shots.push({name,state:'restored',time:'day',view,...info});
  }
  await p.close();
 }
}finally{await browser.close();fs.rmSync(tmp,{recursive:true,force:true})}
assert.equal(shots.length,10);assert.deepEqual(errors,[]);
const dayCold=shots.find(s=>s.name==='cold-day-entry-844x390.png'),dayRestore=shots.find(s=>s.name==='restored-day-entry-844x390.png');
assert.ok(dayRestore.canvasFocus.meanSaturation>dayCold.canvasFocus.meanSaturation+0.025,'Restoration change not visible on original canvas');
assert.ok(Math.abs(dayRestore.center.meanSaturation-dayCold.center.meanSaturation)<0.04,'Unexpected central combat color change');
fs.writeFileSync(path.join(here,'render-receipt.json'),JSON.stringify({scope:L.scope,originalKit:old.length,extraArt:added.length,visualClearRect:L.visualCombatClearRect,tallArtRects:props,assertion:'No art bounding rectangle intersects reserved center; this is a visual check, not runtime collision.',shots,errors},null,2)+'\n');
