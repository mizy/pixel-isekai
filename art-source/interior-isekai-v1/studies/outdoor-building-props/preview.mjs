import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=process.env.PIXEL_REPO??path.resolve(here,'../../../..');
const {chromium}=await import(path.join(repo,'node_modules/playwright-core/index.mjs'));
const {createServer}=await import(path.join(repo,'node_modules/vite/dist/node/index.js'));
const spec=JSON.parse(fs.readFileSync(path.join(here,'baked/art.json'),'utf8'));
const assets=spec.assets.map(a=>({...a,data:'data:image/png;base64,'+fs.readFileSync(path.join(here,'baked',a.file)).toString('base64')}));
const server=await createServer({root:repo,configFile:path.join(repo,'vite.config.ts'),server:{host:'127.0.0.1',port:0,hmr:false},clearScreen:false});await server.listen();
const base=server.resolvedUrls.local[0];
const browser=await chromium.launch({...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'}),headless:true});
const page=await browser.newPage({viewport:{width:960,height:540},deviceScaleFactor:1});const errors=[];
page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});page.on('requestfailed',r=>errors.push(r.url()+':'+r.failure()?.errorText));
try{
 await page.route(base+'__replacement-preview.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#112131}canvas{display:block;width:100vw;height:100vh}</style><canvas width="960" height="540"></canvas>'}));
 await page.goto(base+'__replacement-preview.html');
 const results=await page.evaluate(async assets=>{
  const {loadAssets}=await import('/src/assets/index.ts');const {createWorld,nightFactorAt}=await import('/src/world/index.ts');
  const {TILE}=await import('/src/data/index.ts');const {paintNightAmbient,paintNightGlow,paintNightFireflies}=await import('/src/effects/index.ts');
  const a=await loadAssets();const world=createWorld(a.tileset,a.env,{decor:a.decor,lanes:a.lanes,guild:a.guild,paving:a.paving},'full');
  await Promise.all(assets.map(async p=>{const img=new Image();img.src=p.data;await img.decode();if(img.width!==p.logicalWidth*3||img.height!==p.logicalHeight*3)throw Error('size '+p.id);p.img=img}));
  const c=document.querySelector('canvas').getContext('2d'),width=480,height=270;
  const cases=[{id:'waystation',tile:[166,223],assets:['wayside_inn_blue','wayside_freight_shed'],night:true},{id:'herb-shed',tile:[145,195],assets:['herb_drying_shed'],night:false}];
  function prepare(v){
    const [tx,tz]=v.tile,x=tx*TILE+8,y=tz*TILE+8,actor={x,y};if(world.circleBlocked(x,y,6))throw Error('blocked view');
    const left=x-width/2,top=y-height/2;
    const ds=world.visibleDecorations(left,top,width,height,[actor],0,false);
    const replacements=v.assets.map(id=>{
      const p=assets.find(a=>a.id===id),[tx,tz,tw,th]=p.tile;
      const b=world.buildings.find(o=>o.tx===tx&&o.tz===tz&&o.tw===tw&&o.th===th);if(!b)throw Error('source building missing '+id);
      const bx=tx*TILE,base=(tz+th)*TILE;
      const matches=ds.filter(d=>d.x===bx-10&&d.sortY===base&&d.width>=tw*TILE+16&&d.width<=tw*TILE+28);
      if(matches.length!==1)throw Error('expected unique exact art job '+id+' '+JSON.stringify(matches.map(({id,x,y,width,height,sortY})=>({id,x,y,width,height,sortY}))));
      const d=matches[0];
      if(p.artWidth>tw*TILE+5||p.artHeight>th*TILE+15)throw Error('candidate exceeds original silhouette envelope '+id);
      return {id,p,job:d.id,x:bx+tw*TILE/2,y:base,source:{id:d.id,x:d.x,y:d.y,width:d.width,height:d.height,sortY:d.sortY},footprint:p.tile,sourceBuilding:{tx,tz,tw,th}};
    });
    return {v,x,y,actor,left,top,ds,replacements};
  }
  function draw(v,after,night){
   const s=prepare(v),{actor,left,top,replacements,ds,x,y}=s;
   c.setTransform(2,0,0,2,0,0);c.fillStyle='#182336';c.fillRect(0,0,width,height);
   world.drawStatic(c,left,top,width,height);world.drawMotion(c,left,top,0,false,width,height);
   const layers=ds.map(d=>({y:d.sortY,draw:()=>{const r=after?replacements.find(p=>p.job===d.id):null;c.save();c.globalAlpha=d.alpha;if(r)c.drawImage(r.p.img,r.x-left-r.p.anchor.x,r.y-top-r.p.anchor.y,r.p.logicalWidth,r.p.logicalHeight);else c.drawImage(d.source,d.x-left,d.y-top,d.width,d.height);c.restore()}}));
   layers.push({y,draw:()=>{const size=45*.85;c.drawImage(a.actors.hero,0,96,96,96,x-left-size/2,y-top-size*94/96,size,size)}});
   layers.sort((a,b)=>a.y-b.y).forEach(l=>l.draw());
   if(night){const view={time:0,hours:22,night:nightFactorAt(22),camX:left,camY:top,viewW:width,viewH:height,lowDetail:false,decor:true,firstPageFinalized:false,player:actor,portal:world.portal,lamps:world.lamps};paintNightAmbient(c,view);paintNightGlow(c,view);paintNightFireflies(c,view)}
   return {camera:[left,top,width,height],replacements:replacements.map(({p,...r})=>({...r,asset:{artWidth:p.artWidth,artHeight:p.artHeight,anchor:p.anchor}}))};
  }
  window.__replace={cases,draw};return cases;
 },assets);
 const receipt={scope:'offline candidate replaces exactly one source decoration job per footprint; no world mutation',cases:[]};
 for(const v of results){const r={...v,modes:[]};for(const night of v.night?[false,true]:[false])for(const after of [false,true]){const info=await page.evaluate(({v,after,night})=>window.__replace.draw(v,after,night),{v,after,night});const name=v.id+'-'+(night?'night':'day')+'-'+(after?'candidate':'source')+'.png';await page.screenshot({path:path.join(here,name)});r.modes.push({name,after,night,...info});}receipt.cases.push(r);}
 receipt.errors=errors;fs.writeFileSync(path.join(here,'preview-receipt.json'),JSON.stringify(receipt,null,2)+'\n');if(errors.length)throw Error(errors.join('\n'));
}finally{await browser.close();await server.close()}
