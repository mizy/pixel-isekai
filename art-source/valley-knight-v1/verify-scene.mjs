// Controlled actual project terrain+story+player painter composite. No entry,
// runtime asset registration or knight encounter is added by this verifier.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
import {chromium} from 'playwright-core';
const root=fileURLToPath(new URL('../../',import.meta.url));
const base='art-source/valley-knight-v1',local=root+base,meta=JSON.parse(fs.readFileSync(local+'/landmark.json'));
const out=local+'/verification'; fs.mkdirSync(out,{recursive:true});
const server=await createServer({root,configFile:root+'vite.config.ts',server:{host:'127.0.0.1',port:0}});
await server.listen();
const browser=await chromium.launch({channel:'chrome',headless:true});
const errors=[],results=[];
try {
 for(const [width,height] of [[844,390],[568,320]]) {
  const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});p.on('requestfailed',r=>errors.push(r.url()));
  await p.goto(server.resolvedUrls.local[0],{waitUntil:'domcontentloaded'});
  await p.waitForSelector('body[data-ready="1"]',{timeout:60000});
  await p.evaluate(()=>{
   const g=window.__pixelIsekai.game;
   g.debugNewGame(2,true);g.debugPlay();g.debugSetStage(10);
   g.story.restore({...g.flags,epilogue:true,endingSeen:true,bossDefeated:true});
   g.motion.relocate(g.world.portal);g.camToPlayer(true);g.fadeIn=0;g.enterValley();
  });
  await p.waitForFunction(()=>window.__pixelIsekai.game.activeSceneId()==='faded-valley',{},{timeout:15000});
  await p.evaluate(async ({base,meta})=>{
   const g=window.__pixelIsekai.game;
   const initialQuest={...g.quest};
   const load=async url=>{let im=new Image();im.src=url;await im.decode();return im};
   const [blade,tassel]=await Promise.all(meta.layers.map(a=>load('/'+base+'/'+a.file)));
   const field=g.valley.data;
   const scene=document.createElement('canvas');scene.id='landmark-preview';
   const overlayCanvas=document.createElement('canvas');
   overlayCanvas.width=scene.width=g.ctx.canvas.width;overlayCanvas.height=scene.height=g.ctx.canvas.height;
   const overlayCtx=overlayCanvas.getContext('2d',{willReadFrequently:true});
   Object.assign(scene.style,{position:'fixed',inset:'0',width:'100vw',height:'100vh',zIndex:'99999',imageRendering:'auto'});document.body.append(scene);
   const ctx=scene.getContext('2d',{willReadFrequently:true});
   const D=meta.sourceDensity,foot=meta.tipAnchorPx,binding=meta.bindingPx,pivot=meta.layers[1].pivotPx;
   const anchor={x:(meta.tile[0]+.5)*16,y:(meta.tile[1]+.5)*16};
   const paint=(c,x,y,angle,layer='all')=>{
    const left=x-foot[0]/D,top=y-foot[1]/D;
    c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
    if(layer!=='tassel')c.drawImage(blade,left,top,blade.width/D,blade.height/D);
    if(layer!=='blade'){
     c.translate(left+binding[0]/D,top+binding[1]/D);
     c.rotate(angle*Math.PI/180);c.drawImage(tassel,-pivot[0]/D,-pivot[1]/D,tassel.width/D,tassel.height/D);
    }
    c.restore();
    return [left+foot[0]/D,top+foot[1]/D];
   };
   const mks=(arr)=>{let h=2166136261;for(const z of arr)h=Math.imul(h^z,16777619);return h>>>0};
   const probe=document.createElement('canvas');probe.width=100;probe.height=132;
   const a=probe.getContext('2d',{willReadFrequently:true});
   function raster(angle,layer){
    a.setTransform(4,0,0,4,0,0);a.clearRect(0,0,25,33);paint(a,9,26,angle,layer);
    const data=a.getImageData(0,0,100,132).data;
    let left=100,top=132,right=-1,bottom=-1;
    for(let y=0;y<132;y++)for(let x=0;x<100;x++)if(data[(y*100+x)*4+3]>32){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)}
    return{hash:mks(data),bounds:[left,top,right,bottom],anchorPx:[36,104],jointAlpha:data[(Math.round(104-meta.tipAnchorPx[1]+binding[1])*100+Math.round(36-meta.tipAnchorPx[0]+binding[0]))*4+3]};
   }
   const poses=[-9,0,9].map(angle=>({angle,blade:raster(angle,'blade'),tassel:raster(angle,'tassel'),combined:raster(angle,'all')}));
   const draw=(choice,angle,position,low=false,show=true)=>{
    const player={x:anchor.x+position[0],y:anchor.y+position[1]},selected=choice??undefined;
    if(field.query.circleBlocked(player.x,player.y,6))throw Error('illegal actor foot: '+JSON.stringify(player));
    // Controlled choice and camera, not a claim that the candidate is loaded by gameplay.
    // Real session renderer owns the story call; inspect its public depth boundary
    // rather than importing a private scenes module or creating a second painter.
    g.quests.restore({...initialQuest,valleyChoice:selected});
    g.motion.relocate(player);g.camera.move((79+.5)*16-240,585-135);g.fadeIn=0;
    const old=g.player.dir;g.player.dir='down';
    const origDepth=g.renderDepthEntities;let row;
    g.renderDepthEntities=(c,x,y,overlay)=>{
     origDepth(c,x,y,overlay);
     const matrix=c.getTransform(),w=g.viewW,h=g.viewH;
     // Snapshot the genuine story overlay *before* HUD. Real production terrain
     // and candidate/hero are composed in that same native camera.
     ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,scene.width,scene.height);
     ctx.setTransform(matrix);ctx.imageSmoothingEnabled=false;
     field.surface.drawStatic(ctx,x,y,w,h);field.surface.drawMotion(ctx,x,y,0,false,w,h);
     ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(overlayCanvas,0,0);
     ctx.setTransform(matrix);
     let heroDrawCalls=0;const orig=ctx.drawImage;
     const hero=()=>{ctx.drawImage=function(...args){heroDrawCalls++;return orig.apply(this,args)};try{g.drawHeroSprite(ctx,x,y)}finally{ctx.drawImage=orig}};
     const landmark=()=>{if(show)paint(ctx,anchor.x-x,anchor.y-y,low?0:angle)};
     if(player.y<anchor.y){hero();landmark()}else{landmark();hero()}
     const ux=matrix.a*(anchor.x-x)+matrix.e,uy=matrix.d*(anchor.y-y)+matrix.f;
     row={choice,angle:low?0:angle,markerHash:show?raster(low?0:angle,'all').hash:null,position,low,show,scale:matrix.a*innerWidth/scene.width,camera:[x,y],anchorWorld:[anchor.x,anchor.y],anchorScreen:[ux*innerWidth/scene.width,uy*innerHeight/scene.height],actorWorld:[player.x,player.y],actorDrawCalls:heroDrawCalls,depth:player.y<anchor.y?'actor-behind':'actor-in-front',anchorBlocked:field.query.circleBlocked(anchor.x,anchor.y,6),actualField:true,actualStoryViaPublicRenderOverlay:true,actualArea:g.activeSceneId()};
    };
    overlayCtx.resetTransform();overlayCtx.clearRect(0,0,overlayCanvas.width,overlayCanvas.height);
    try{g.renderOverlay(overlayCtx)}finally{g.renderDepthEntities=origDepth;g.player.dir=old}
    if(!row)throw Error('actual session story/depth boundary was not drawn');
    return row;
   }
   window.__landmark={draw,poses};
  },{base,meta});
  const poses=await p.evaluate(()=>window.__landmark.poses);
  assert.equal(new Set(poses.map(a=>a.blade.hash)).size,1,'blade cannot move');
  assert.equal(new Set(poses.map(a=>a.tassel.hash)).size,3,'original tassel texture must move');
  assert.ok(poses.every(a=>a.tassel.jointAlpha>32&&a.blade.jointAlpha>32),'joint remains painted and attached');
  assert.ok(poses.every(a=>a.combined.bounds[2]-a.combined.bounds[0]+1<=64&&a.combined.bounds[3]-a.combined.bounds[1]+1<=96),'display envelope');
  const rows=[];
  for(const [name,choice,angle,pos,low,show] of [
    ['before-terrain',null,0,[-16,10],false,false],
    ['unchosen-rest',null,0,[-16,10],false,true],
    ['lamp-negative','lamp',-9,[-13,9],false,true],
    ['lamp-positive','lamp',9,[-13,9],false,true],
    ['memory-negative','memory',-9,[11,-8],false,true],
    ['memory-positive','memory',9,[11,-8],false,true],
    ['low-static','memory',9,[11,-8],true,true],
    ['rest-static','memory',0,[11,-8],false,true],
    ['near-front','lamp',0,[6,13],false,true],
    ['near-behind','memory',0,[-7,-12],false,true]
  ]){
   const row=await p.evaluate(args=>window.__landmark.draw(...args),[choice,angle,pos,low,show]);
   assert.ok(row.actorDrawCalls>0,'actual textured hero painter required');
   assert.equal(row.anchorBlocked,false,'ground anchor must remain on legal existing terrain');
   assert.ok(row.actualStoryViaPublicRenderOverlay&&row.actualArea==='faded-valley');
   const file=width+'-'+name+'.png';
   await p.locator('#landmark-preview').screenshot({path:out+'/'+file});
   rows.push({...row,name,file});
  }
  assert.ok(poses.every(a=>a.blade.bounds[3]===a.blade.anchorPx[1]-1),'solid tip actually touches the fixed world anchor');
  assert.equal(rows.find(a=>a.name==='low-static').markerHash,rows.find(a=>a.name==='rest-static').markerHash,'low static must be identical to natural rest');
  assert.deepEqual(poses[1].blade.anchorPx,poses[0].blade.anchorPx);
  assert.deepEqual(poses[1].blade.anchorPx,poses[2].blade.anchorPx);
  results.push({width,height,poses,rows});
  await p.close();
 }
 assert.deepEqual(errors,[]);
 console.log('PASS authentic east shore visual fixture, two actual landscape widths, stationary blade, attached rotating original texture, true hero painter; no gameplay integration');
}finally{
 fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,scope:'controlled production terrain, choice painter and actual hero painter composite; not actual knight entry or gameplay'},null,2)+'\n');await browser.close();await server.close();
}
