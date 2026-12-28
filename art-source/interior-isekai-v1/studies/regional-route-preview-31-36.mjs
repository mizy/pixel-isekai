import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
const repo=process.env.PIXEL_REPO??path.resolve(here,'../../..');
const {chromium}=await import(path.join(repo,'node_modules/playwright-core/index.mjs'));
const {createServer}=await import(path.join(repo,'node_modules/vite/dist/node/index.js'));
const out=process.argv[2]?path.resolve(process.argv[2]):here;
const plans=JSON.parse(fs.readFileSync(path.join(here,'regional-plan-31-36.json'),'utf8'));
const plan=process.env.REGION_ONLY?{[process.env.REGION_ONLY]:plans[process.env.REGION_ONLY]}:plans;
const server=await createServer({root:repo,configFile:path.join(repo,'vite.config.ts'),server:{host:'127.0.0.1',port:0,hmr:false},clearScreen:false});
await server.listen();
const base=server.resolvedUrls.local[0];
const browser=await chromium.launch({...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'}),headless:true});
const page=await browser.newPage({viewport:{width:960,height:540},deviceScaleFactor:1});
const errors=[];
page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});page.on('requestfailed',r=>errors.push(r.url()+':'+r.failure()?.errorText));
try{
 await page.route(base+'__regions.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#10192b}canvas{display:block;width:100vw;height:100vh}</style><canvas width="960" height="540"></canvas>'}));
 await page.goto(base+'__regions.html');
 const info=await page.evaluate(async(plan)=>{
  const {loadAssets}=await import('/src/assets/index.ts');const {createWorld,nightFactorAt,drawPoiSprite}=await import('/src/world/index.ts');
  const {TILE,POIS}=await import('/src/data/index.ts');const {paintNightAmbient,paintNightGlow,paintNightFireflies}=await import('/src/effects/index.ts');
  const a=await loadAssets();if(!a.env||!a.tileset||!a.actors?.hero||!a.decor||!a.lanes||!a.guild||!a.paving)throw Error('Missing original world art');
  const w=createWorld(a.tileset,a.env,{decor:a.decor,lanes:a.lanes,guild:a.guild,paving:a.paving},'full');
  const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d');
  const c=(x,z)=>[x*TILE+TILE/2,z*TILE+TILE/2],free=(x,z)=>!w.circleBlocked(...c(x,z),6);
  function draw(point,night){
   const width=480,height=270,[cx,cy]=point.center,left=cx-width/2,top=cy-height/2,actor={x:cx,y:cy};
   ctx.setTransform(2,0,0,2,0,0);ctx.fillStyle='#182336';ctx.fillRect(0,0,width,height);
   w.drawStatic(ctx,left,top,width,height);w.drawMotion(ctx,left,top,0,false,width,height);
   const hours=night?22:12,sun=Math.cos(hours*Math.PI/12+Math.PI/2);
   const layers=[...w.scenery(ctx,left,top,sun,[actor],width,height,0)];
   for(const poi of POIS){const o=w.objectInteractables.find(o=>o.id==='poi_'+poi.id);if(!o||o.x<left-30||o.x>left+width+30||o.y<top-30||o.y>top+height+30)continue;layers.push({y:o.y,draw:()=>drawPoiSprite(ctx,poi.kind,o.x-left,o.y-top+8,false,0)});}
   layers.push({y:cy,draw:()=>{const x=cx-left,y=cy-top;ctx.fillStyle='#412f5266';ctx.beginPath();ctx.ellipse(x,y,6.5,2,0,0,Math.PI*2);ctx.fill();const size=45*.85;ctx.drawImage(a.actors.hero,0,96,96,96,x-size/2,y-size*94/96,size,size)}});
   layers.sort((u,v)=>u.y-v.y).forEach(l=>l.draw());
   if(night){const view={time:0,hours,night:nightFactorAt(hours),camX:left,camY:top,viewW:width,viewH:height,lowDetail:false,decor:true,firstPageFinalized:false,player:actor,portal:w.portal,lamps:w.lamps};paintNightAmbient(ctx,view);paintNightGlow(ctx,view);paintNightFireflies(ctx,view);}
   return [left,top,width,height];
  }
  const key=([x,z])=>x+','+z;
  function route(from,to,rect){
   const start=from.actualTile,end=to.actualTile,[rx,rz,rw,rh]=rect,q=[start],parent=new Map([[key(start),null]]);
   let found=false;
   for(let i=0;i<q.length;i++){const v=q[i];if(key(v)===key(end)){found=true;break;}const [x,z]=v;
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const n=[x+dx,z+dz],k=key(n);if(n[0]<rx||n[0]>=rx+rw||n[1]<rz||n[1]>=rz+rh||parent.has(k)||!free(...n))continue;parent.set(k,v);q.push(n)}
   }
   if(!found)return {from:from.name,to:to.name,found:false};
   const cells=[];for(let v=end;v;v=parent.get(key(v)))cells.push(v);cells.reverse();
   let samples=0,blocked=0;for(let i=1;i<cells.length;i++){const [ax,ay]=c(...cells[i-1]),[bx,by]=c(...cells[i]),n=Math.ceil(Math.hypot(bx-ax,by-ay)/2);for(let j=0;j<=n;j++){const t=j/n;samples++;if(w.circleBlocked(ax+(bx-ax)*t,ay+(by-ay)*t,6))blocked++}}
   return {from:from.name,to:to.name,found:true,cells,steps:cells.length-1,samples,blockedSamples:blocked};
  }
  const result={};
  for(const [name,region] of Object.entries(plan)){
   const [x,z,rw,rh]=region.rect;
   const points=region.points.map(([name,tx,tz])=>{if(!free(tx,tz))throw Error('Blocked planned viewpoint '+name);return {name,actualTile:[tx,tz],center:c(tx,tz),kind:w.tileKindAt(tx,tz),free:true}});
   const routes=region.routes.map(([u,v])=>route(points.find(p=>p.name===u),points.find(p=>p.name===v),region.rect));
   const inRect=(px,pz)=>px>=x&&px<x+rw&&pz>=z&&pz<z+rh;
   const objects=w.objectInteractables.filter(o=>inRect(o.x/TILE,o.y/TILE)).map(({id,x,y,label,r})=>({id,x,y,label,r}));
   const buildings=w.buildings.filter(b=>inRect(b.tx,b.tz)).map(({tx,tz,tw,th,kind})=>({tx,tz,tw,th,kind}));
   const monsterSpawns=w.monsterSpawns.filter(m=>inRect(m.tx,m.tz)).map(({kind,tx,tz,elite,fieldBoss})=>({kind,tx,tz,elite:!!elite,fieldBoss}));
   const npcSpawns=w.npcSpawns.filter(n=>inRect(n.tx,n.tz)).map(({id,name,tx,tz})=>({id,name,tx,tz}));
   result[name]={scope:'actual-source-art-offline-review',points,routes,objects,buildings,monsterSpawns,npcSpawns,rect:region.rect,night:!!region.night};
  }
  window.__regional={draw,w,result};return result;
 },plan);
 for(const [name,region] of Object.entries(info)){
   const dest=path.join(out,name);fs.mkdirSync(dest,{recursive:true});
   for(const point of region.points){point.camera=await page.evaluate(p=>window.__regional.draw(p,false),point);await page.screenshot({path:path.join(dest,point.name+'-day.png')});if(region.night){point.nightCamera=await page.evaluate(p=>window.__regional.draw(p,true),point);await page.screenshot({path:path.join(dest,point.name+'-night.png')});}}
   region.errors=errors.slice();fs.writeFileSync(path.join(dest,'route-query.json'),JSON.stringify(region,null,2)+'\n');
   console.log(name,region.points.length,region.routes.map(r=>[r.from,r.to,r.found,r.steps,r.blockedSamples]));
 }
 if(errors.length)throw Error(errors.join('\n'));
}finally{await browser.close();await server.close()}
