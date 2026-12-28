import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {createServer} from 'vite';
const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../..');
if (!process.argv[2]) throw Error('Pass a disposable output directory');
const out=path.resolve(process.argv[2]);fs.mkdirSync(out,{recursive:true});
const server=await createServer({root:repo,configFile:path.join(repo,'vite.config.ts'),server:{host:'127.0.0.1',port:0,hmr:false},clearScreen:false});
await server.listen();
const base=server.resolvedUrls.local[0];
const browser=await chromium.launch({...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'}),headless:true});
const page=await browser.newPage({viewport:{width:960,height:540},deviceScaleFactor:1});
const errors=[];
page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});page.on('requestfailed',r=>errors.push(r.url()+':'+r.failure()?.errorText));
try{
 await page.route(base+'__study.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#182336}canvas{display:block;width:100vw;height:100vh}</style><canvas width="960" height="540"></canvas>'}));
 await page.goto(base+'__study.html');
 const data=await page.evaluate(async()=>{
  const {loadAssets}=await import('/src/assets/index.ts');
  const {createWorld}=await import('/src/world/index.ts');
  const {TILE}=await import('/src/data/index.ts');
  const a=await loadAssets();
  if(!a.env||!a.tileset||!a.actors?.hero||!a.decor||!a.lanes||!a.guild||!a.paving)throw Error('Missing real overworld art');
  const w=createWorld(a.tileset,a.env,{decor:a.decor,lanes:a.lanes,guild:a.guild,paving:a.paving},'full');
  const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d');
  const draw=(cx,cy,actor)=>{
   const width=480,height=270,left=cx-width/2,top=cy-height/2;
   ctx.setTransform(2,0,0,2,0,0);ctx.fillStyle='#182336';ctx.fillRect(0,0,width,height);
   w.drawStatic(ctx,left,top,width,height);
   w.drawMotion(ctx,left,top,0,false,width,height);
   const actors=actor?[actor]:[];
   const layers=[...w.scenery(ctx,left,top,0,actors,width,height,0)];
   if(actor)layers.push({y:actor.y,draw:()=>{const x=actor.x-left,y=actor.y-top;ctx.fillStyle='#412f5266';ctx.beginPath();ctx.ellipse(x,y,6.5,2,0,0,Math.PI*2);ctx.fill();const size=45*.85;ctx.drawImage(a.actors.hero,0,96,96,96,x-size/2,y-size*94/96,size,size)}});
   layers.sort((u,v)=>u.y-v.y).forEach(l=>l.draw());
   return {camera:[left,top,width,height],cachedChunks:w.cachedChunks};
  };
  const center=(x,z)=>[x*TILE+TILE/2,z*TILE+TILE/2],free=(x,z)=>!w.circleBlocked(...center(x,z),6);
  const key=([x,z])=>x+','+z;
  function route(from,object){
   const goal=[object.x,object.y],start=[Math.floor(from.x/TILE),Math.floor(from.y/TILE)],q=[start],parent=new Map([[key(start),null]]);
   let end=null;
   for(let i=0;i<q.length;i++){
    const v=q[i],[x,z]=v,[px,py]=center(x,z);
    if(Math.hypot(px-goal[0],py-goal[1])<=16){end=v;break}
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const n=[x+dx,z+dz],[nx,nz]=n,k=key(n);
      if(nx<130||nx>190||nz<130||nz>180||parent.has(k)||!free(nx,nz))continue;
      parent.set(k,v);q.push(n)
    }
   }
   if(!end)throw Error('No nearby route for '+object.id);
   const points=[];for(let v=end;v;v=parent.get(key(v)))points.push(v);
   points.reverse();
   const centers=points.map(v=>center(...v));let samples=0,blockedSamples=0;
   for(let i=1;i<centers.length;i++){const [ax,ay]=centers[i-1],[bx,by]=centers[i],n=Math.ceil(Math.hypot(bx-ax,by-ay)/2);for(let j=0;j<=n;j++){const t=j/n;samples++;if(w.circleBlocked(ax+(bx-ax)*t,ay+(by-ay)*t,6))blockedSamples++;}}
   return {target:object.id,actualTarget:goal,steps:points.length-1,centers,cells:points,blockedCenters:points.filter(v=>!free(...v)).length,samples,blockedSamples,approachDistance:Math.hypot(...center(...end).map((x,i)=>x-goal[i])),interactRadius:object.r};
  }
  const objects=w.objectInteractables.filter(o=>['fountain','guild_door','smithy_door','herb_0','herb_1','herb_2','herb_garden'].includes(o.id)).map(o=>({id:o.id,x:o.x,y:o.y,r:o.r,label:o.label}));
  const routes=['guild_door','smithy_door'].map(id=>route(w.playerSpawn,objects.find(o=>o.id===id)));
  window.__study={draw,w,objects,routes,center,free};
  const coordinates=[[155,162],[157,164],[174,166],[175,165],[145,194],[146,194],[145,195],[150,188],[150,189],[151,188]].map(([x,z])=>({tile:[x,z],center:center(x,z),kind:w.tileKindAt(x,z),free:free(x,z)}));
  const herbNpcs=w.npcSpawns.filter(n=>['vera','nico'].includes(n.id)).map(n=>({id:n.id,name:n.name,tx:n.tx,tz:n.tz}));
  return {source:'createWorld full with actual loaded tileset/env/decor/lanes/guild/paving',tile:TILE,spawn:w.playerSpawn,objects,routes,coordinates,herbNpcs};
 });
 const views=[['fountain',data.spawn.x,data.spawn.y,data.spawn],...data.routes.map(r=>{const [x,y]=r.centers.at(-1);return [r.target,x,y,{x,y}]})];
 for(const [name,tx,tz] of [['fountain_north',155,162],['east_market_yard',174,166],['east_market_road',175,165],['herb_south_gate',145,195],['herb_east_gate',151,188]]){
  const x=tx*data.tile+data.tile/2,y=tz*data.tile+data.tile/2;
  const point=data.coordinates.find(o=>o.tile[0]===tx&&o.tile[1]===tz);
  if(!point?.free)throw Error('blocked actual observation point '+name);
  views.push([name,x,y,{x,y}]);
 }
 for(const [name,x,y,actor] of views){const view=await page.evaluate(({x,y,actor})=>window.__study.draw(x,y,actor),{x,y,actor});await page.screenshot({path:path.join(out,name+'.png')});data[name]=view}
 // Real minimap and collision evidence, not a runtime route marker.
 await page.evaluate(()=>{
  const {w,routes}=window.__study,cv=document.querySelector('canvas'),c=cv.getContext('2d');c.resetTransform();c.imageSmoothingEnabled=false;c.fillStyle='#182336';c.fillRect(0,0,960,540);
  const sx=136,sz=137,sw=48,sh=37,k=13,ox=160,oy=25;c.drawImage(w.miniCanvas,sx,sz,sw,sh,ox,oy,sw*k,sh*k);
  for(let n=0;n<routes.length;n++){const r=routes[n];c.beginPath();for(let i=0;i<r.cells.length;i++){const [x,z]=r.cells[i],px=ox+(x-sx+.5)*k,py=oy+(z-sz+.5)*k;i?c.lineTo(px,py):c.moveTo(px,py)}c.strokeStyle=n?'#ffbc72':'#86e0ff';c.lineWidth=4;c.stroke()}
  c.font='bold 18px sans-serif';c.fillStyle='#8be1ff';c.fillText('Guild',20,55);c.fillStyle='#ffbc72';c.fillText('Smithy',20,85);c.fillStyle='#d9e0e8';c.fillText('Actual terrain + collision query, not game UI',160,525);
 });
 await page.screenshot({path:path.join(out,'route-map.png')});
 data.errors=errors.slice();
 for(const r of data.routes){if(r.blockedSamples||r.approachDistance>r.interactRadius)throw Error('route sample blocked or beyond interaction radius '+r.target)}
 fs.writeFileSync(path.join(out,'route-query.json'),JSON.stringify(data,null,2)+'\n');if(errors.length)throw Error(errors.join('\n'));
 console.log(JSON.stringify({routes:data.routes.map(r=>({target:r.target,steps:r.steps,blocked:r.blockedCenters,approach:r.approachDistance})),errors}));
}finally{await browser.close();await server.close()}
