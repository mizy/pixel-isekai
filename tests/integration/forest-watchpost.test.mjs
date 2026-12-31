import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {worldLayout}=await load('src/world/generation/layout.ts');
const {T,NS}=await load('src/world/generation/tiles.ts');
const {FOREST_WATCHPOST:p,WATCHPOST_PROTECTION,WATCHPOST_TRAILS,placeForestWatchpost,isForestWatchpost}=await load('src/world/generation/forest-watchpost.ts');
const {forestWatchpostJob}=await load('src/world/generation/forest-watchpost-art.ts');
const {forestCampCells,createForestCampGroundPainter}=await load('src/world/generation/forest-camp-ground.ts');
const {tileCollision}=await load('src/world/collision/tiles.ts');
const {STRONGHOLD_BY_ID,strongholdAnchorPos,TIDE_WAVE_COUNT}=await load('src/data/index.ts');
const {nearbySaveLanding}=await load('src/application/sessions/saveLanding.ts');
const w=worldLayout('full'),c=n=>n*16+8,free=(x,z,q=w)=>!q.query.circleBlocked(c(x),c(z),6);
const a=strongholdAnchorPos(STRONGHOLD_BY_ID.camp);
test('real small hut across three town layouts, outside full tide search and no new interactable',()=>{
 for(const mode of ['full','streets','base']){
  const q=mode==='full'?w:worldLayout(mode),b=q.buildings.filter(isForestWatchpost);
  assert.equal(b.length,1);assert.equal(b[0].doorY,193*16);
  for(let z=p.tz;z<p.tz+p.th;z++)for(let x=p.tx;x<p.tx+p.tw;x++)assert.ok(!free(x,z,q));
  for(const [x,z,ww,hh] of WATCHPOST_TRAILS)
   for(let j=z;j<z+hh;j++)for(let i=x;i<x+ww;i++)assert.ok(free(i,j,q),[i,j]);
  assert.ok(q.navigation.reachable(c(272),c(190),c(283),c(193)));
  assert.ok(q.navigation.reachable(c(283),c(193),c(272),c(192)));
  assert.ok(q.navigation.reachable(c(272),c(197),c(276),c(200)));
  assert.equal(q.query.objectInteractables.filter(o=>o.x>=280*16&&o.x<286*16&&o.y>=189*16&&o.y<194*16).length,0);
 }
 const dx=Math.max(p.tx*16-a.x,0,a.x-(p.tx+p.tw)*16),dy=Math.max(p.tz*16-a.y,0,a.y-(p.tz+p.th)*16);
 assert.ok(Math.hypot(dx,dy)>WATCHPOST_PROTECTION);
});
test('candidate preserves exact collision at every sampled point in full tide-search footprint and direct inward lanes',()=>{
 // Existing center samples recover the immutable original solid grid;
 // only the authored 12-cell footprint is reverted for this independent oracle.
 const solid=new Uint8Array(NS**2);
 for(let z=0;z<NS;z++)for(let x=0;x<NS;x++)solid[z*NS+x]=+w.query.isSolidAt(c(x),c(z));
 for(let z=p.tz;z<p.tz+p.th;z++)for(let x=p.tx;x<p.tx+p.tw;x++)solid[z*NS+x]=0;
 const prior=tileCollision(solid,NS*16,NS*16);
 for(let dy=-166;dy<=166;dy+=3)for(let dx=-166;dx<=166;dx+=3){
  if(Math.hypot(dx,dy)>166)continue;
  for(const r of [5,6])assert.equal(w.query.circleBlocked(a.x+dx,a.y+dy,r),prior.circleBlocked(a.x+dx,a.y+dy,r));
 }
 const open=(query,x,y)=>{
  for(let i=0;i<14;i++){
   const angle=i*.52,r=i===0?0:12+i*5,nx=x+Math.cos(angle)*r,ny=y+Math.sin(angle)*r;
   const t=w.query.tileKindAt(Math.floor(nx/16),Math.floor(ny/16));
   if(!query.circleBlocked(nx,ny,5)&&t!=='water'&&t!=='void')return{x:nx,y:ny};
  }
  return{x,y};
 };
 for(const count of Object.values(TIDE_WAVE_COUNT))for(let i=0;i<count;i++){
  const ang=i/count*Math.PI*2+.6,x=a.x+Math.cos(ang)*84,y=a.y+Math.sin(ang)*78;
  const pos=open(w.query,x,y);
  assert.deepEqual(pos,open(prior,x,y));
  for(let t=0;t<=1.001;t+=.025){
   const px=pos.x+(a.x-pos.x)*t,py=pos.y+(a.y-pos.y)*t;
   assert.equal(w.query.circleBlocked(px,py,5),prior.circleBlocked(px,py,5));
  }
 }
 for(const [dx,dz] of STRONGHOLD_BY_ID.camp.guardOffsets){
  const x=c(272)+dx*16,y=c(200)+dz*16;assert.equal(w.query.circleBlocked(x,y,5),prior.circleBlocked(x,y,5));
 }
 assert.ok(free(276,200));
});
test('all 12 new old-save landing centers and six footprint edge cases legal within 64px',()=>{
 const query={...w.query,navigation:w.navigation},points=[];
 for(let z=p.tz;z<p.tz+p.th;z++)for(let x=p.tx;x<p.tx+p.tw;x++)points.push([c(x),c(z)]);
 for(const y of [p.tz*16+.5,(p.tz+p.th)*16-.5,c(p.tz+1)])for(const x of [p.tx*16+.5,(p.tx+p.tw)*16-.5])points.push([x,y]);
 assert.equal(points.length,18);
 for(const [x,y] of points){
  const v=nearbySaveLanding(query,x,y);assert.ok(w.query.circleBlocked(x,y,6));assert.ok(v&&Math.hypot(v.x-x,v.y-y)<=64);
  assert.ok(!w.query.circleBlocked(v.x,v.y,6));assert.ok(w.navigation.reachable(w.query.playerSpawn.x,w.query.playerSpawn.y,v.x,v.y));
 }
});
test('watchpost placement all-or-nothing when dry access or footprint unavailable',()=>{
 for(const bad of ['none','blocked','lane','road','water','duplicate','lamp']){
  const build=bad==='duplicate'?[{tx:281,tz:190,tw:4,th:3,kind:'house'}]:[],solid=new Uint8Array(NS**2),marks=[],lamps=[];
  if(bad==='blocked')solid[191*NS+282]=1;
  if(bad==='lane')solid[192*NS+274]=1;
  if(bad==='lamp')solid[194*NS+269]=1;
  const getG=(x,z)=>{
   if(bad==='water'&&x===284&&z===191)return T.WATER;
   if(x>=270&&x<=272)return bad==='road'?T.FOREST:T.DIRT;
   return T.FOREST;
  };
  const ok=placeForestWatchpost({getG,solid,buildings:build,markSolid:(...v)=>marks.push(v),addLamp:(...v)=>lamps.push(v)});
  assert.equal(ok,bad==='none',bad);if(ok){assert.equal(marks.length,1);assert.equal(lamps.length,3);}
  else assert.deepEqual([marks.length,lamps.length],[0,0]);
 }
});
test('ground painter never changes tile kind or crosses a tile, night merchant and ranger/anchor stay visually clear',()=>{
 const marks=forestCampCells(w);
 assert.ok(marks.length>=70);assert.equal(new Set(marks.map(m=>m.x+','+m.z)).size,marks.length);
 for(const [x,z] of [[272,197],[272,200],[276,200]])assert.ok(!marks.some(m=>m.x===x&&m.z===z));
 const painter=createForestCampGroundPainter(w);
 for(const m of marks){
  assert.ok(free(m.x,m.z));assert.equal(w.getG(m.x,m.z),m.tile);
  const rects=[],ctx={fillRect:(...r)=>rects.push(r)};
  painter(ctx,m.x,m.z,m.tile);assert.ok(rects.length);
  for(const [x,y,ww,hh] of rects)assert.ok(x>=m.x*16&&y>=m.z*16&&x+ww<=(m.x+1)*16&&y+hh<=(m.z+1)*16);
 }
 const noHut={...w,buildings:[]};
 assert.ok(forestCampCells(noHut).every(m=>m.mark==='worn'));
});
test('custom timber hut is drawn within its declared exact job bounds, no oversized town atlas',()=>{
 const job=forestWatchpostJob(w.buildings.find(isForestWatchpost)),rects=[];
 job.draw({fillRect:(...args)=>rects.push(args)});
 assert.ok(rects.length>20);assert.equal(job.y,193*16);assert.equal(job.radius,32);
 for(const [x,y,ww,hh] of rects)assert.ok(x>=job.x0&&y>=job.y0&&x+ww<=job.x1&&y+hh<=job.y1,JSON.stringify({x,y,ww,hh,job}));
});
test('continuous camp atlas follows only original legal marks and precisely falls back without the optional texture',()=>{
 const atlas={naturalWidth:624,naturalHeight:672},env={hdScale:3,props:{'forest-camp-material-v1':[{img:atlas}]}};
 const marks=forestCampCells(w),healthy=createForestCampGroundPainter({...w,env}),original=createForestCampGroundPainter(w);
 const fallback=createForestCampGroundPainter({...w,env:{hdScale:3,props:{'forest-camp-material-v1':[{img:{naturalWidth:624,naturalHeight:0}}]}}});
 const recorded=(paint,m)=>{const out=[];paint({fillRect:(...r)=>out.push(r)},m.x,m.z,m.tile);return out};
 for(const m of marks){
  if(m.mark==='board'){assert.deepEqual(recorded(healthy,m),recorded(original,m));continue;}
  const calls=[],clips=[];let stack=0;
  const c={save(){stack++},restore(){stack--},imageSmoothingEnabled:true,globalAlpha:1,beginPath(){},rect(...r){clips.push(r)},clip(){},drawImage(...args){calls.push(args)},fillRect(){assert.fail('healthy atlas should skip procedural rectangles')}};
  healthy(c,m.x,m.z,m.tile);assert.equal(stack,0);assert.equal(calls.length,1);
  const [im,sx,sy,sw,sh,x,y,ww,hh]=calls[0];assert.equal(im,atlas);assert.equal(sw,48);
  {const trail=m.mark==='trail';assert.deepEqual([sx,sy,sh,x,y,ww,hh],[(m.x-(trail?273:268))*48,(m.z-(trail?189:196))*48+(trail?432:0),48,m.x*16,m.z*16,16,16]);
   assert.equal(clips.length,1);const [cx,cy,cw,ch]=clips[0];assert.ok(cx>=x&&cy>=y&&cx+cw<=x+16&&cy+ch<=y+16);}
  assert.deepEqual(recorded(fallback,m),recorded(original,m));
 }
 for(const [x,z] of [[272,197],[272,200],[276,200]]){const ctx={drawImage(){assert.fail('protected tile')},fillRect(){assert.fail('protected tile')}};healthy(ctx,x,z,w.getG(x,z));}
});
