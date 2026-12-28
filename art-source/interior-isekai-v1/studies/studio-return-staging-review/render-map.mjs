import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import assert from 'node:assert/strict';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=process.env.PIXEL_REPO??path.resolve(here,'../../../../..');
const {chromium}=await import(path.join(repo,'node_modules/playwright-core/index.mjs'));
const {createServer}=await import(path.join(repo,'node_modules/vite/dist/node/index.js'));
const scan=JSON.parse(fs.readFileSync(path.join(here,'staging-scan.json'),'utf8'));
const server=await createServer({root:repo,configFile:path.join(repo,'vite.config.ts'),server:{host:'127.0.0.1',port:0,hmr:false},clearScreen:false});await server.listen();
const base=server.resolvedUrls.local[0],browser=await chromium.launch({...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'}),headless:true});
const page=await browser.newPage({viewport:{width:960,height:540},deviceScaleFactor:1});
const errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});page.on('requestfailed',r=>errors.push(r.url()));
const shots=[];
try{
 await page.route(base+'__studio-return-review.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#10182b}canvas{display:block;width:100vw;height:100vh}</style><canvas width="960" height="540"></canvas>'}));
 await page.goto(base+'__studio-return-review.html');
 await page.evaluate(async(scan)=>{
  const {loadAssets}=await import('/src/assets/index.ts'),{createValleyWorld}=await import('/src/world/index.ts'),{TILE}=await import('/src/data/index.ts');
  const assets=await loadAssets(),canvas=document.querySelector('canvas'),c=canvas.getContext('2d'),worlds=[false,true].map(r=>createValleyWorld(assets.tileset,r,assets.paving));
  const center=([x,y])=>[(x+.5)*TILE,(y+.5)*TILE];
  function draw({bridge,zoom}){
   const v=worlds[bridge?1:0],s=scan.states.find(x=>x.bridgeRestored===bridge);
   const scale=zoom?3:0.875,viewW=960/scale,viewH=540/scale,camX=zoom?1056:440,camY=zoom?700:460;
   c.setTransform(scale,0,0,scale,0,0);c.imageSmoothingEnabled=false;c.fillStyle='#162637';c.fillRect(0,0,viewW,viewH);
   v.surface.drawStatic(c,camX,camY,viewW,viewH);v.surface.drawMotion(c,camX,camY,0,false,viewW,viewH);
   const rel=([x,y])=>[x-camX,y-camY];
   function line(cells,col,dash){c.save();c.strokeStyle=col;c.setLineDash(dash);c.lineWidth=2/scale;c.beginPath();cells.forEach((p,i)=>{const [x,y]=rel(center(p));i?c.lineTo(x,y):c.moveTo(x,y)});c.stroke();c.restore()}
   function mark(point,label,col,ox=8,oy=-7){const [x,y]=rel(center(point));c.save();c.fillStyle=col;c.beginPath();c.arc(x,y,4/scale,0,Math.PI*2);c.fill();c.font='bold '+(14/scale)+'px sans-serif';c.lineWidth=3/scale;c.strokeStyle='#172235';c.strokeText(label,x+ox/scale,y+oy/scale);c.fillStyle=col;c.fillText(label,x+ox/scale,y+oy/scale);c.restore()}
   const old=s.paths.find(x=>x.tile.join()==='75,53').normal,newer=s.viaEastGrass;
   c.save();c.strokeStyle='#a6d4b7';c.setLineDash([5/scale,3/scale]);c.lineWidth=2/scale;c.strokeRect(70*TILE-camX,48*TILE-camY,7*TILE,6*TILE);c.restore();
   const hunt=scan.hunts.find(h=>h.kind==='broken_mask');const [hx,hy]=rel(hunt.position);
   c.save();c.strokeStyle='#e6ab6b';c.lineWidth=2/scale;c.setLineDash([7/scale,5/scale]);c.beginPath();c.arc(hx,hy,224,0,Math.PI*2);c.stroke();c.restore();
   line(old.cells,'#edbc75',[4/scale,4/scale]);line(newer.cells,'#98f0b8',[]);
   const [nx,ny]=rel(center([71,48]));c.save();c.strokeStyle='#98f0b8';c.lineWidth=2/scale;c.strokeRect(nx-24,ny-16,48,32);c.restore();
   mark([71,48],'候选 (71,48)','#98f0b8',-120,-16);mark([75,48],'(75,48)','#d0dbe4',12,-10);mark([75,53],'旧候选 (75,53)','#edbc75',10,16);mark([78,33],'原渡口','#e8e1c8',12,-5);mark(hunt.tile,'破面幽灵原出生点','#edbc75',8,-8);
   c.setTransform(1,0,0,1,0,0);c.fillStyle='rgba(17,27,40,.95)';c.fillRect(0,0,960,51);c.fillRect(0,505,960,35);
   c.fillStyle='#f4e9d6';c.font='bold 18px sans-serif';c.fillText('D1 画室回程勘察（评审标注，非游戏交互）  ·  '+(bridge?'北桥修复':'北桥未修复'),14,24);
   c.font='12px sans-serif';c.fillText('原地图  ·  绿线 = 东侧草地22步候选路线 / 绿框 = 假设脚点区域 / 橙虚线 = 既有可选猎物 224px 登记半径',14,42);
   c.fillStyle='#e8e1ca';c.font='13px sans-serif';c.fillText('71,48：0 阻、0 登记采样，最小余量 11.29px；75,48 余量仅 0.14px。实际门尺寸、残线骑士与回程仍须实测。',14,527);
   return {bridge,zoom,camera:[camX,camY,viewW,viewH],newRouteSteps:newer.steps,newRouteEnrollment:newer.enrollment};
  }
  window.__returnReview={draw}
 },scan);
 for(const [bridge,zoom] of [[false,false],[true,false],[true,true]]){
  const receipt=await page.evaluate(v=>window.__returnReview.draw(v),{bridge,zoom});
  const name='bridge-'+(bridge?'restored':'broken')+(zoom?'-near':'-overview')+'.png';
  await page.screenshot({path:path.join(here,name)});shots.push({name,...receipt});
 }
 assert.deepEqual(errors,[]);
 fs.writeFileSync(path.join(here,'render-receipt.json'),JSON.stringify({scope:'Actual original source terrain with offline review-only annotation, no simulated actor or door.',shots,errors},null,2)+'\n');
}finally{await browser.close();await server.close()}
