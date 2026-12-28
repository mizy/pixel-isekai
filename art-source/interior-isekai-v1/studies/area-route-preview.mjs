import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=process.env.PIXEL_REPO??path.resolve(here,'../../../..');
const {chromium}=await import(path.join(repo,'node_modules/playwright-core/index.mjs'));
const {createServer}=await import(path.join(repo,'node_modules/vite/dist/node/index.js'));
const server=await createServer({root:repo,configFile:path.join(repo,'vite.config.ts'),server:{host:'127.0.0.1',port:0,hmr:false},clearScreen:false});await server.listen();
const base=server.resolvedUrls.local[0],browser=await chromium.launch({...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'}),headless:true});
const page=await browser.newPage({viewport:{width:960,height:540},deviceScaleFactor:1});
const errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});page.on('requestfailed',r=>errors.push(r.url()+':'+r.failure()?.errorText));
try{
 await page.route(base+'__area-review.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#10182b}canvas{display:block;width:100vw;height:100vh}</style><canvas width="960" height="540"></canvas>'}));
 await page.goto(base+'__area-review.html');
 const result=await page.evaluate(async()=>{
 const {loadAssets}=await import('/src/assets/index.ts');
 const {createDungeon}=await import('/src/world/index.ts');
 const {drawDungeonLevel}=await import('/src/scenes/index.ts');
 const {TILE}=await import('/src/data/index.ts');
 const a=await loadAssets(),d=createDungeon();
 const c=document.querySelector('canvas').getContext('2d');
 const center=(x,y)=>[x*TILE+8,y*TILE+8];
 function stand(q,tx,tz){const [x,y]=center(tx,tz);if(q.circleBlocked(x,y,6))throw Error('blocked '+tx+','+tz);return {x,y,tx,tz}}
 const dpoints=[{name:'entry',...stand(d,5,10)},{name:'exit-near',...stand(d,4,10)},{name:'hall-mouth',...stand(d,10,10)},{name:'prison-mouth',...stand(d,14,10)},{name:'prison-north',...stand(d,17,5)},{name:'prison-south',...stand(d,17,14)},{name:'prison-end',...stand(d,21,10)}];
 function drawHero(x,y,camX,camY){const size=45*.85;c.drawImage(a.actors.hero,0,96,96,96,x-camX-size/2,y-camY-size*94/96,size,size)}
 function dungeon(point){
  const viewW=320,viewH=180,camX=point.x-viewW/2,camY=point.y-viewH/2;
  c.setTransform(3,0,0,3,0,0);c.fillStyle='#101025';c.fillRect(0,0,viewW,viewH);
  drawDungeonLevel(c,{camX,camY,viewW,viewH,width:d.width,height:d.height,portrait:false,time:0,overlay:false,staticCanvas:()=>d.staticCanvas,lamps:d.lamps,player:{x:point.x,y:point.y,barrierT:0},boss:null,monsters:[],sprites:a.sprites},()=>drawHero(point.x,point.y,camX,camY));
  return {camera:[camX,camY,viewW,viewH],room:d.roomAt(point.x,point.y)};
 }
 const key=([x,y])=>x+','+y;
 function route(from,to){const a=[from.tx,from.tz],b=[to.tx,to.tz],q=[a],parents=new Map([[key(a),null]]);let found=false;
 for(let i=0;i<q.length;i++){const v=q[i];if(key(v)===key(b)){found=true;break}for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const n=[v[0]+dx,v[1]+dy],k=key(n);if(n[0]<0||n[1]<0||n[0]>=d.width/TILE||n[1]>=d.height/TILE||parents.has(k)||d.circleBlocked(...center(...n),6))continue;parents.set(k,v);q.push(n);}}
 if(!found)throw Error('route absent '+from.name+' '+to.name);
 const cells=[];for(let x=b;x;x=parents.get(key(x)))cells.push(x);cells.reverse();let samples=0,blocked=0;
 for(let i=1;i<cells.length;i++){const [x,y]=center(...cells[i-1]),[xx,yy]=center(...cells[i]);const n=Math.ceil(Math.hypot(xx-x,yy-y)/2);for(let j=0;j<=n;j++){samples++;if(d.circleBlocked(x+(xx-x)*j/n,y+(yy-y)*j/n,6))blocked++;}}
 return {from:from.name,to:to.name,cells,steps:cells.length-1,samples,blocked};
 }
 const routes=[route(dpoints[0],dpoints[1]),route(dpoints[0],dpoints[2]),route(dpoints[2],dpoints[3]),route(dpoints[3],dpoints[4]),route(dpoints[4],dpoints[5]),route(dpoints[5],dpoints[6])];
 window.__area={dungeon,dpoints};return {dpoints,routes,dungeon:{spawn:d.spawn,exit:d.exit,rooms:d.rooms,bossSpawn:d.bossSpawn,monsterSpawns:d.monsterSpawns}};
 });
 for(const p of result.dpoints){p.view=await page.evaluate(p=>window.__area.dungeon(p),p);await page.screenshot({path:path.join(here,'dungeon-'+p.name+'.png')});}
 result.scope='Actual source dungeon static art and original lighting through public entrypoints; hero stand-in only, no gameplay or changed session';result.errors=errors;fs.writeFileSync(path.join(here,'dungeon-replay-receipt.json'),JSON.stringify(result,null,2)+'\n');if(errors.length)throw Error(errors.join('\n'));console.log('dungeon',result.routes.map(r=>[r.from,r.to,r.steps,r.blocked]));
}finally{await browser.close();await server.close()}
