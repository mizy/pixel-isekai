// An art-only candidate using the existing paper-world kit and new atlas.
// The ephemeral Canvas harness is for visual validation, not a runtime room.
import assert from 'node:assert/strict';
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';
import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';
import {paintPaperThreshold,paintPaperDoorCutaway,paperMotionRegionHash} from '../studio-paper-motion.mjs';
import {paintGallerySprite} from './gallery-motion.mjs';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=process.env.PIXEL_REPO??path.resolve(here,'../../../..');
const out=process.env.STUDIO_GALLERY_OUTPUT??path.join(repo,'.verify/studio-gallery-corridor');fs.mkdirSync(out,{recursive:true});
const {chromium}=await import(path.join(repo,'node_modules/playwright-core/index.mjs'));
const original=path.join(repo,'public/assets/environments/forgotten-studio'),custom=path.join(here,'baked');
const L=JSON.parse(fs.readFileSync(path.join(here,'layout.json'),'utf8'));
const src=JSON.parse(fs.readFileSync(path.join(original,'studio-art.json'),'utf8')).assets,added=JSON.parse(fs.readFileSync(path.join(custom,'manifest.json'),'utf8')).assets;
const data=(p,mime='image/png')=>'data:'+mime+';base64,'+fs.readFileSync(p).toString('base64');
const rows=[...src.map(a=>({...a,data:data(path.join(original,a.file))})),...added.map(a=>({...a,data:data(path.join(custom,a.file))}))];
const index=new Map(rows.map(a=>[a.id,a]));
const rectangle=([id,x,y])=>{const a=index.get(id);assert.ok(a,id);return {id,x:x-a.anchor.x,y:y-a.anchor.y,w:a.logicalWidth,h:a.logicalHeight};};
const tall=L.props.map(rectangle);
for(const r of tall)for(const [x,y,w,h] of L.clearRouteRects)assert.ok(!(r.x<x+w&&r.x+r.w>x&&r.y<y+h&&r.y+r.h>y),'visual clear route intersected by '+r.id);
const hero=data(path.join(repo,'public/assets/web/dawn-hero.webp'),'image/webp'),puppet=data(path.join(repo,'public/assets/monsters/joint_puppet.png'));
const [canvasW,canvasH]=L.canvas;
const html=`<!doctype html><meta charset="utf-8"><style>html,body{width:100%;height:100%;margin:0;display:grid;place-items:center;background:#151a26}canvas{width:min(100vw,calc(100vh * ${canvasW}/${canvasH}));height:auto;display:block}</style><canvas id="scene" width="${canvasW*3}" height="${canvasH*3}"></canvas><script>
const L=${JSON.stringify(L)},rows=${JSON.stringify(rows)},HERO=${JSON.stringify(hero)},PUPPET=${JSON.stringify(puppet)},C=document.getElementById('scene'),c=C.getContext('2d',{willReadFrequently:true}),map={};
${paintPaperThreshold.toString()}
${paintPaperDoorCutaway.toString()}
${paperMotionRegionHash.toString()}
${paintGallerySprite.toString()}
const load=async src=>{const i=new Image();i.src=src;await i.decode();return i;};
const B=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h);};
const tile=(id,x,y)=>{const a=map[id];c.drawImage(a.img,x,y,a.logicalWidth,a.logicalHeight);};
function object(id,x,y,phase){paintGallerySprite(c,map[id],id,x,y,phase);}
let H,P;
function heroAt(x,y){const w=38.25;c.drawImage(H,0,96,96,96,x-w/2,y-w*94/96,w,w);}
function puppetAt(x,y){c.drawImage(P,0,0,72,96,x-12,y-30,24,32);}
function paint(view='entry',phase=0,qa=false){
 c.setTransform(3,0,0,3,0,0);c.imageSmoothingEnabled=false;B(0,0,${canvasW},${canvasH},'#151a27');
 for(const [x0,y0,w,h] of L.floorRects)for(let y=y0;y<y0+h;y+=16)for(let x=x0;x<x0+w;x+=16){
  const n=((x/16)*13+(y/16)*7+(x/16)*(y/16)*5)%29,edge=x<80||x>=288||y<96||y>=224;
  tile(edge&&n<3?'paper_pigment':n<(edge?11:3)?'paper_crease':'paper_floor',x,y);
 }
 // Soft wall-side shadow and broken paper creases belong to the floor;
 // the open path retains the same paper tile and no hazard-like markings.
 B(48,64,4,176,'rgba(31,37,56,.17)');B(48,64,288,4,'rgba(30,35,53,.14)');
 B(172,144,4,96,'rgba(35,40,62,.19)');B(176,140,160,4,'rgba(31,37,56,.18)');
 B(332,64,4,80,'rgba(31,37,56,.16)');
 for(const [x,y,w] of [[55,92,13],[56,135,7],[52,202,12],[156,184,13],[153,235,14],[207,139,15],[229,139,9],[304,139,13],[317,91,10]]){
  B(x,y,w,1,'rgba(183,182,190,.14)');B(x+2,y+1,Math.max(2,w-4),1,'rgba(35,40,56,.13)');
 }
 for(let x=48;x<336;x+=16)tile('wall',x,32);
 B(48,32,288,2,'#606377');B(48,61,288,1,'rgba(188,188,201,.16)');B(48,63,288,2,'#3c4052');
 for(const x of [48,176,336]){B(x-2,32,4,32,'#3b4054');B(x-1,32,1,32,'#72768a');}
 B(40,64,8,180,'#303647');B(45,64,3,176,'#545b70');
 B(336,64,8,84,'#303647');B(336,64,3,80,'#545b70');
 B(176,144,8,100,'#303647');B(176,144,3,96,'#55596e');
 B(176,144,160,10,'#33394c');B(176,144,160,2,'#5b6072');
 B(176,145,8,6,'#53586f');B(178,146,4,1,'#8a8894');B(178,148,3,1,'#666a7b');
 B(332,67,4,1,'rgba(168,168,187,.23)');B(333,69,3,1,'rgba(168,168,187,.19)');
 B(179,152,3,1,'rgba(176,172,188,.18)');B(179,154,2,1,'rgba(167,165,172,.16)');
 // Small contact shadows connect objects to the old paper ground.
 for(const [x,y,w] of [[67,187,26],[161,164,17],[195,96,31],[266,99,39]]){
  B(x-w/2,y-2,w,3,'rgba(25,30,48,.19)');B(x-w/2+3,y+1,w-6,1,'rgba(25,30,48,.10)');
 }
 for(const item of L.wallHangs)object(...item,phase);
 for(const item of L.decals)object(...item,phase);
 const pos=L[view];paintPaperDoorCutaway(c,map.door_trim,112,247,view==='entry');
 const nodes=L.props.map(([id,x,y])=>({id,x,y}));nodes.push({hero:true,x:pos[0],y:pos[1]});
 if(qa)nodes.push({puppet:true,x:222,y:124});
 nodes.sort((a,b)=>a.y-b.y);
 for(const a of nodes)a.hero?heroAt(a.x,a.y):a.puppet?puppetAt(a.x,a.y):object(a.id,a.x,a.y,phase);
 paintPaperThreshold(B,()=>{},48,240,128,112,false);
 c.save();c.globalCompositeOperation='screen';const g=c.createRadialGradient(309,65,0,309,65,32);g.addColorStop(0,'rgba(136,150,184,.16)');g.addColorStop(1,'rgba(136,150,184,0)');c.fillStyle=g;c.fillRect(277,33,64,64);c.restore();
 const hashes=L.clearRouteRects.map(r=>paperMotionRegionHash(c,r));
 B(0,256,${canvasW},14,'#172337');c.fillStyle='#e5d7c5';c.textAlign='center';c.font='bold 8px sans-serif';
 c.fillText(qa?'纸世界展廊 · 角色与原画偶轮廓比较（非游戏）':'遗忘画室过道 · L 形展廊 · 离线美术候选',${canvasW}/2,266);c.textAlign='left';
 return hashes;
}
(async()=>{for(const a of rows){a.img=await load(a.data);if(a.img.width!==a.logicalWidth*3||a.img.height!==a.logicalHeight*3)throw Error('wrong '+a.id);map[a.id]=a;}H=await load(HERO);P=await load(PUPPET);window.__study={paint};paint();document.body.dataset.ready='1'})().catch(e=>{document.body.dataset.error=String(e);throw e});
</script>`;
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pixel-gallery-')),file=path.join(tmp,'preview.html');fs.writeFileSync(file,html);
const browser=await chromium.launch({...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--no-sandbox']}:{channel:'chrome'}),headless:true}),errors=[],frames=[],sha=b=>createHash('sha256').update(b).digest('hex');
try{
 for(const [width,height] of [[568,320],[844,390]]){
  const p=await browser.newPage({viewport:{width,height}});
  p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));
  await p.goto('file://'+file);await p.waitForFunction(()=>document.body.dataset.ready==='1');
  await p.evaluate(()=>{for(let i=0;i<3;i++)window.__study.paint('turn',0,false);});
  for(const view of ['entry','turn','gallery']){
   const hashes=await p.evaluate(v=>window.__study.paint(v,0,false),view),name=width+'-'+view+'.png';
   const png=await p.screenshot({path:path.join(out,name)});frames.push({width,height,view,phase:0,qa:false,hashes,name,sha256:sha(png)});
  }
  for(let i=0;i<8;i++){
   const phase=i*.55,hashes=await p.evaluate(t=>window.__study.paint('turn',t,false),phase),name=width+'-motion-'+i+'.png';
   const png=await p.screenshot({path:path.join(out,name)});frames.push({width,height,view:'turn',phase,qa:false,hashes,name,sha256:sha(png)});
  }
  const hashes=await p.evaluate(()=>window.__study.paint('gallery',0,true)),name=width+'-qa-puppet.png';
  const png=await p.screenshot({path:path.join(out,name)});frames.push({width,height,view:'gallery',phase:0,qa:true,hashes,name,sha256:sha(png)});
  await p.close();
 }
}finally{await browser.close();fs.rmSync(tmp,{recursive:true,force:true});}
fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify({scope:L.scope,frames,errors,tall,clearRects:L.clearRouteRects,sourceAtlas:added.map(x=>x.id)},null,2)+'\n');
assert.deepEqual(errors,[]);
for(const width of [568,844]){
 const f=frames.filter(r=>r.width===width&&r.name.includes('motion'));
 assert.ok(new Set(f.map(r=>r.sha256)).size>=3,'candidate animation unchanged');assert.equal(new Set(f.map(r=>JSON.stringify(r.hashes))).size,1,'clear route pixel hash changed');
}
console.log('PASS corridor candidate 2 sizes, 3 poses, 8 motion phases, original puppet comparison, unchanged clear route pixels');
