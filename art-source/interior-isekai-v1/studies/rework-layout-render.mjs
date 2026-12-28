import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import { compactIsekaiHTML } from '../../../scripts/interior-isekai-compact-preview.mjs';
import { chromium } from 'playwright-core';
export async function renderStudy(dir) {
const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../..');
const layout=JSON.parse(fs.readFileSync(path.join(dir,'layout.json'),'utf8'));
const root=path.join(repo,'art-source/interior-isekai-v1/baked');
const spec=JSON.parse(fs.readFileSync(path.join(root,'interior-art.json'),'utf8'));
const extras=layout.atelierProps?JSON.parse(fs.readFileSync(path.join(repo,'art-source/interior-isekai-v1/studies/atelier-props/baked/interior-art-extension.json'),'utf8')).assets:[];
const assetRows=[...spec.assets.map(a=>({...a,dir:root})),...extras.map(a=>({...a,dir:path.join(repo,'art-source/interior-isekai-v1/studies/atelier-props/baked')}))];
const lookup=new Map(assetRows.map(a=>[a.id,a]));
assert.equal(lookup.size,assetRows.length,'duplicate asset ID');
const [fx,fy,fw,fh]=layout.floor;
assert.equal(layout.walls.reduce((a,[,w])=>a+w,0),fw);
for(const p of layout.props){const a=lookup.get(p.id);assert(a,p.id);assert(p.at[0]>=fx&&p.at[0]<=fx+fw&&p.at[1]>=fy&&p.at[1]<=fy+fh,p.id);for(const t of p.top??[])assert(lookup.has(t.id),t.id);}
if(layout.visualAisle)for(const p of layout.props){const a=lookup.get(p.id),left=p.at[0]-a.anchor.x+a.pad,right=left+a.artWidth;assert(right<=layout.visualAisle[0]||left>=layout.visualAisle[1],'visual central aisle blocked: '+p.id);}
for(const marker of [layout.entry,layout.bedside,layout.writing])assert(marker[0]>=fx&&marker[0]<=fx+fw&&marker[1]>=fy&&marker[1]<=fy+fh,'viewpoint outside floor');
for(const p of layout.floorPatches??[]){const [x,y,w,h]=p.rect;assert(lookup.has(p.material)&&x>=fx&&y>=fy&&x+w<=fx+fw&&y+h<=fy+fh,'floor patch outside floor');}
for(const p of layout.floorMarks??[]){const [x,y]=p.at;const r=p.radius;assert(r>5&&x-r>=fx&&x+r<=fx+fw&&y-r>=fy&&y+r<=fy+fh,'floor mark outside floor');}
const all=assetRows.map(({dir,...a})=>({...a,data:'data:image/png;base64,'+fs.readFileSync(path.join(dir,a.file)).toString('base64')}));
let html=compactIsekaiHTML(root,repo,'ground');
html=html.replace(/const assets=\[.*?\],sources=/s,'const assets='+JSON.stringify(all)+',sources=');
html=html.replace("const modes={ground:", "const modes={refinedEntry:'入口',refinedBed:'功能区',refinedWriting:'书桌',ground:");
const draw=`
const refined=${JSON.stringify(layout)};
function drawRefined(mode){
 const [x,y,w,h]=refined.floor, space={x,y,w,h,material:refined.floorMaterial,door:{x:refined.door.at[0],y:refined.door.at[1],width:refined.door.width}};
 build(1,false,space,refined.walls);
 for(const patch of refined.floorPatches??[])tile(patch.material,...patch.rect);
 for(const mark of refined.floorMarks??[]){const [x,y]=mark.at;const r=mark.radius;c.save();c.strokeStyle=mark.color;c.lineWidth=1;for(const rr of [r,r-5]){c.beginPath();c.arc(x,y,rr,0,2*Math.PI);c.stroke()}for(let i=0;i<8;i++){const a=i*Math.PI/4;c.beginPath();c.moveTo(x+Math.cos(a)*(r-13),y+Math.sin(a)*(r-13));c.lineTo(x+Math.cos(a)*(r-5),y+Math.sin(a)*(r-5));c.stroke()}c.restore();}
 for(const g of refined.rugs)rug(...g.rect,g.color);
 for(const p of refined.wallHangs)put(p.id,...p.at,p.scale??1);
 const pos=mode==='refinedEntry'?refined.entry:mode==='refinedBed'?refined.bedside:refined.writing;
 const entries=[...refined.props.map(p=>({...p,x:p.at[0],y:p.at[1]})),{actor:'hero',x:pos[0],y:pos[1],dir:'up'}].sort((a,b)=>a.y-b.y);
 for(const e of entries){if(e.actor)person(e.x,e.y,e.dir);else{prop(e.id,e.x,e.y);for(const p of e.top??[])put(p.id,...p.at)}}
 front(space);
 if(refined.desaturate){c.save();c.globalCompositeOperation='saturation';c.globalAlpha=refined.desaturate;c.fillStyle='#888';c.fillRect(0,0,480,252);c.restore()}
 if(refined.atmosphere){c.fillStyle=refined.atmosphere;c.fillRect(0,0,480,252)}
 c.globalCompositeOperation='screen';
 for(const l of refined.lights){const [x,y]=l.at,r=l.radius,g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,l.color);g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)}
 c.globalCompositeOperation='source-over';
 B(0,253,480,17,'#172637');c.font='bold 9px sans-serif';c.fillStyle='#e2d7b8';c.textAlign='center';c.fillText(refined.caption,240,264);c.textAlign='left';
}
`;
html=html.replace('function compactPaint(mode){',draw+'\nfunction compactPaint(mode){');
html=html.replace("B(0,0,480,270,'#111b2b');","B(0,0,480,270,'#111b2b');if(mode.startsWith('refined')){drawRefined(mode);return}");
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pixel-room-study-'));
const out=path.join(tmp,'preview.html');fs.writeFileSync(out,html);
const errors=[];
const browser=await chromium.launch({...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'}),headless:true});
try {
for(const [w,h] of [[844,390],[568,320]]){
 const page=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:1});
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 for(const mode of ['refinedEntry','refinedBed','refinedWriting']){
  await page.goto('file://'+out+'?full=1&view='+mode);
  await page.waitForFunction(()=>document.body.dataset.ready==='1',{},{timeout:30000});
  await page.screenshot({path:path.join(dir,mode+'-'+w+'x'+h+'.png')});
 }
 await page.close();
}
} finally {
await browser.close();
fs.rmSync(tmp,{recursive:true,force:true});
}
fs.writeFileSync(path.join(dir,'render-receipt.json'),JSON.stringify({scope:layout.scope,screenshots:6,assets:all.length,originalAssets:spec.assets.length,extensionAssets:extras.length,errors},null,2)+'\n');
if(errors.length)throw Error(errors.join('\n'));
}
