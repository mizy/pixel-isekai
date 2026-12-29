import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {paintPaperThreshold,paintPaperMotion,paperMotionRegionHash,paintPaperDoorCutaway} from '../studio-paper-motion.mjs';import path from 'node:path';import os from 'node:os';import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=process.env.PIXEL_REPO??path.resolve(here,'../../../..');
const {chromium}=await import(path.join(repo,'node_modules/playwright-core/index.mjs'));
const root=path.join(repo,'public/assets/environments/forgotten-studio'),extra=path.join(repo,'art-source/interior-isekai-v1/studies/atelier-props/baked');
const old=JSON.parse(fs.readFileSync(path.join(root,'studio-art.json'),'utf8')).assets,added=JSON.parse(fs.readFileSync(path.join(extra,'interior-art-extension.json'),'utf8')).assets;
const spec=JSON.parse(fs.readFileSync(path.join(here,'layout.json'),'utf8'));
const encode=file=>'data:image/png;base64,'+fs.readFileSync(file).toString('base64');
const rows=[...old.map(x=>({...x,data:encode(path.join(root,x.file)),paper:true})),...added.map(x=>({...x,data:encode(path.join(extra,x.file)),paper:false}))];
const hero='data:image/webp;base64,'+fs.readFileSync(path.join(repo,'public/assets/web/dawn-hero.webp')).toString('base64');
const motionDir=process.env.STUDIO_MOTION_DIR;
const html=`<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#171d2b;width:100%;height:100%;display:grid;place-items:center}canvas{width:min(100vw,calc(100vh * 16/9));height:auto;display:block}</style><canvas id="scene" width="1152" height="648"></canvas><script>
const rows=${JSON.stringify(rows)},source=${JSON.stringify(hero)},L=${JSON.stringify(spec)},C=document.getElementById('scene'),c=C.getContext('2d',{willReadFrequently:${Boolean(motionDir)}}),map={};
${paintPaperThreshold.toString()}
${paintPaperMotion.toString()}
${paperMotionRegionHash.toString()}
${paintPaperDoorCutaway.toString()}
let motionPhase=null;
const load=async src=>{const i=new Image();i.src=src;await i.decode();return i};
const B=(x,y,w,h,co)=>{c.fillStyle=co;c.fillRect(x,y,w,h)};
function tile(id,x,y){const a=map[id];c.drawImage(a.img,x,y,a.logicalWidth,a.logicalHeight)}
function at(id,x,y){const a=map[id];c.save();if(!a.paper)c.filter='saturate(0.53) brightness(0.86)';if(motionPhase===null||!paintPaperMotion(c,a,id,x,y,motionPhase))c.drawImage(a.img,x-a.anchor.x,y-a.anchor.y,a.logicalWidth,a.logicalHeight);c.restore()}
function heroAt(x,y){const w=45*.85;c.drawImage(H,0,96,96,96,x-w/2,y-w*94/96,w,w)}
function front(){if(motionPhase!==null){paintPaperThreshold(B,at,16,224,256,144,false);return;}B(16,224,104,11,'#383b50');B(168,224,104,11,'#383b50');B(16,224,104,2,'#616579');B(168,224,104,2,'#616579');at('door_trim',144,232);}
let H;function paint(view,phase=null){motionPhase=phase;
 c.setTransform(3,0,0,3,0,0);B(0,0,384,216,'#141827');c.translate(48,-28);c.imageSmoothingEnabled=false;
 for(let y=80;y<224;y+=16)for(let x=16;x<272;x+=16){const n=(x*19+y*13+x*y*3)%23;tile(n<3?'paper_pigment':n<9?'paper_crease':'paper_floor',x,y)}
 for(let x=16;x<272;x+=16)tile('wall',x,48);
 B(8,80,8,148,'#34384a');B(272,80,8,148,'#34384a');B(13,80,3,144,'#565a69');B(272,80,3,144,'#565a69');
 for(const p of L.wallHangs)at(...p);
 for(const p of L.decals)at(...p);
 const pos=view==='left'?L.leftView:view==='right'?L.rightView:L.entry;
 if(motionPhase!==null)paintPaperDoorCutaway(c,map.door_trim,144,231,Math.abs(pos[0]-144)<24&&224-pos[1]<32);
 const list=[...L.props.map(p=>({id:p[0],x:p[1],y:p[2]})),{hero:true,x:pos[0],y:pos[1]}].sort((a,b)=>a.y-b.y);
 for(const p of list)p.hero?heroAt(p.x,p.y):at(p.id,p.x,p.y);
 front();
 c.globalCompositeOperation='screen';
 for(const [x,y,r,col] of [[49,104,62,'rgba(105,154,219,.20)'],[242,105,59,'rgba(105,154,219,.16)'],[73,153,38,'rgba(222,160,100,.12)']]){const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)}
 c.globalCompositeOperation='source-over';c.setTransform(3,0,0,3,0,0);B(0,200,384,16,'#172337');c.fillStyle='#e5d7c5';c.textAlign='center';c.font='bold 9px sans-serif';c.fillText('遗忘画室首厅 · 原纸世界素材 + 专属画材 · 离线组合',192,211);c.textAlign='left';
}
(async()=>{for(const a of rows){a.img=await load(a.data);if(a.img.width!==a.logicalWidth*3||a.img.height!==a.logicalHeight*3)throw Error('wrong dimensions '+a.id);map[a.id]=a;}H=await load(source);window.__study={paint,center:()=>paperMotionRegionHash(c,[48+116,-28+100,56,90])};paint('entry');document.body.dataset.ready='1'})().catch(e=>{document.body.dataset.error=String(e);throw e});
</script>`;
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'studio-hall-study-')),file=path.join(tmp,'preview.html');fs.writeFileSync(file,html);
const errors=[],browser=await chromium.launch({...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'}),headless:true});
if(motionDir){
 fs.mkdirSync(motionDir,{recursive:true});const frames=[];
 try{for(const [w,h] of [[568,320],[844,390]]){
  const page=await browser.newPage({viewport:{width:w,height:h}});
  page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.goto('file://'+file);await page.waitForFunction(()=>document.body.dataset.ready==='1');
  await page.evaluate(()=>{for(let j=0;j<3;j++){window.__study.paint('entry',0);window.__study.center();}});
  for(let i=0;i<8;i++){
   const phase=i*.55;await page.evaluate(phase=>window.__study.paint('entry',phase),phase);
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
try{for(const [w,h] of [[844,390],[568,320]]){const page=await browser.newPage({viewport:{width:w,height:h}});page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});await page.goto('file://'+file);await page.waitForFunction(()=>document.body.dataset.ready==='1');for(const view of ['entry','left','right']){await page.evaluate(v=>window.__study.paint(v),view);await page.screenshot({path:path.join(here,view+'-'+w+'x'+h+'.png')});}await page.close()}}finally{await browser.close();fs.rmSync(tmp,{recursive:true,force:true})}
fs.writeFileSync(path.join(here,'render-receipt.json'),JSON.stringify({scope:spec.scope,paperKitAssets:old.length,atelierProps:added.length,shots:6,errors},null,2)+'\n');if(errors.length)throw Error(errors.join('\n'));
