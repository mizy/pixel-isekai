// Cloud visual QA for the actual source world terrain/scenery Canvas2D paint
// paths, NOT a claim of a WebGPU gameplay run. Works with a local headless shell.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {createServer} from 'vite';
const repo=fileURLToPath(new URL('../../',import.meta.url)),beforeRoot=process.argv[2],out=process.argv[3]??repo+'/.verify/lake-life-native';
assert.ok(beforeRoot);fs.mkdirSync(out,{recursive:true});
async function serve(root){
 const s=await createServer({root,configFile:root+'/vite.config.ts',server:{host:'127.0.0.1',port:0},plugins:[{name:'lake-life-native-art-check',configureServer(server){server.middlewares.use('/native-lake-check',(_req,res)=>{res.setHeader('Content-Type','text/html');res.end('<!doctype html><html><body style="margin:0;background:#111"><canvas></canvas></body></html>')})}}]});
 await s.listen();return s;
}
const before=await serve(beforeRoot),after=await serve(repo);
const browser=await chromium.launch({...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'}),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const records=[],errors=[],motion=[];
const cases=[['three-cottages',221,74],['fishing-landing',202,66],['middle-lane',227,73],['east-bypass',232,76],['north-lane',225,69]];
try{
 for(const [width,height] of [[568,320],[844,390]])for(const [label,s] of [['before',before],['after',after]]){
  const p=await browser.newPage({viewport:{width,height}});p.on('pageerror',e=>errors.push(label+':'+e.message));p.on('console',e=>{if(e.type()==='error')errors.push(label+':'+e.text())});p.on('requestfailed',r=>errors.push(label+':'+r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(label+':'+r.url())});
  await p.goto(s.resolvedUrls.local[0]+'native-lake-check');
  const assets=await p.evaluate(async()=>{
   const {createWorld,drawPoiSprite}=await import('/src/world/index.ts'),{POIS}=await import('/src/data/index.ts');
   const manifest=await(await fetch('/assets/ai/env/env.json')).json();
   const load=async file=>{const i=new Image();i.src=file;await i.decode();return i};
   const sprite=async a=>({img:await load('/assets/ai/env/'+a.file),ox:a.ox??0,oy:a.oy??0});
   const map=async rec=>Object.fromEntries(await Promise.all(Object.entries(rec).map(async([key,val])=>[key,await sprite(val)])));
   const [buildings,houses,stalls,props,lamp,portal,tileset,decor,lanes,guild,paving]=await Promise.all([
    map(manifest.buildings),Promise.all(manifest.houses.map(sprite)),Promise.all(manifest.stalls.map(sprite)),
    Promise.all(Object.entries(manifest.props).map(async([k,list])=>[k,await Promise.all(list.map(sprite))])).then(Object.fromEntries),
    sprite(manifest.lamp),sprite(manifest.portal),load('/assets/ai/env/tileset.png'),load('/assets/web/dawn-decor.webp'),load('/assets/web/lanes.webp'),load('/assets/web/guild.webp'),load('/assets/web/paving.webp')]);
   const env={title:null,buildings,houses,stalls,props,lamp,portal,hdScale:manifest.hdScale};
   const world=createWorld(tileset,env,{decor,lanes,guild,paving},'full'),canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d');
   window.paintLake=([x,z,t])=>{
    canvas.width=innerWidth;canvas.height=innerHeight;
    const H=270,W=innerWidth*H/innerHeight,scale=innerHeight/H,cx=Math.round((x+.5)*16-W/2),cy=Math.round((z+.5)*16-H/2);
    ctx.setTransform(scale,0,0,scale,0,0);
    world.drawStatic(ctx,cx,cy,W,H);world.drawMotion(ctx,cx,cy,t,false,W,H);
    const layers=world.visibleDecorations(cx,cy,W,H,[],t,false).map(d=>({y:d.sortY,draw(){ctx.save();ctx.globalAlpha=d.alpha;ctx.drawImage(d.source,d.x-cx,d.y-cy,d.width,d.height);ctx.restore()}}));
    for(const poi of POIS){if(poi.id!=='fishing_lake')continue;const x=(poi.tx+.5)*16,y=(poi.tz+.5)*16;if(x<cx-40||y<cy-40||x>cx+W+40||y>cy+H+40)continue;layers.push({y,draw(){drawPoiSprite(ctx,poi.kind,x-cx,y-cy,false,t)}});}
    layers.sort((a,b)=>a.y-b.y).forEach(l=>l.draw());
    return {cx,cy,assets:Object.keys(buildings).filter(id=>id.startsWith('lake-life-')).length+Object.keys(props).filter(id=>id.startsWith('lake-life-')).length,
      bounds:[W,H],active:world.visibleDecorations(cx,cy,W,H,[],t,false).filter(d=>d.motion==='town'&&d.sortY<0).map(d=>({id:d.id,x:d.x,y:d.y,width:d.width,height:d.height,pixels:d.source.toDataURL()}))};
   };
   return Object.keys(buildings).filter(k=>k.startsWith('lake-life-')).length+Object.keys(props).filter(k=>k.startsWith('lake-life-')).length;
  });
  assert.equal(assets,label==='after'?9:0);
  for(const [id,x,z] of cases){
   const a=await p.evaluate(args=>window.paintLake(args),[x,z,.25]);
   await p.screenshot({path:out+'/'+width+'-'+label+'-'+id+'.png'});
   records.push({width,height,label,id,cx:a.cx,cy:a.cy,assets:a.assets,bounds:a.bounds});
   if(label==='after'&&(id==='three-cottages'||id==='fishing-landing')){
    const b=await p.evaluate(args=>window.paintLake(args),[x,z,1.25]);
    const motions=id==='fishing-landing'?a.active.filter(d=>d.x<202*16+8&&d.x+d.width>202*16+8&&d.y<65*16+8&&d.y+d.height>65*16+8):a.active;assert.ok(motions.some(d=>b.active.some(e=>e.id===d.id&&e.pixels!==d.pixels)),id+' actual native motion pixels must differ');
    motion.push({width,id,changed:true});
   }
  }
  await p.close();
 }
 assert.deepEqual(errors,[]);assert.equal(motion.length,4);
 console.log('PASS native terrain/scenery paint: 20 paired screenshots, nine assets loaded, net and water-only foam motion frames differ in both views. Not gameplay validation.');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({records,motion,errors,scope:'native terrain/scenery Canvas2D only, not gameplay'},null,2)+'\n');await browser.close();await before.close();await after.close();}
