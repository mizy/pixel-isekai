import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createCanvas,loadImage,DOMMatrix,DOMPoint,Path2D} from '@napi-rs/canvas';import {runnerImport} from 'vite';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
const root=path.dirname(fileURLToPath(import.meta.url)),m=async p=>(await runnerImport(path.resolve(p),{configFile:false})).module,sha=b=>createHash('sha256').update(b).digest('hex');
Object.assign(globalThis,{DOMMatrix,DOMPoint,Path2D});globalThis.document={createElement:()=>createCanvas(1,1)};
const raw=JSON.parse(fs.readFileSync('public/assets/ai/env/env.json')),sprite=async ref=>ref?{...ref,img:await loadImage('public/assets/ai/env/'+ref.file)}:null;
const env={hdScale:raw.hdScale,title:null,buildings:Object.fromEntries(await Promise.all(Object.entries(raw.buildings).map(async ([id,r])=>[id,await sprite(r)]))),houses:await Promise.all(raw.houses.map(sprite)),stalls:await Promise.all(raw.stalls.map(sprite)),props:Object.fromEntries(await Promise.all(Object.entries(raw.props).map(async ([id,refs])=>[id,await Promise.all(refs.map(sprite))]))),lamp:await sprite(raw.lamp),portal:await sprite(raw.portal)};
const {createWorld}=await m('src/world/generation/region.ts'),{worldLayout}=await m('src/world/generation/layout.ts'),{townLifeJob,townLifeStallId,localTownMotion,paintLocalTownArt}=await m('src/world/generation/town-life-art.ts');
const tileset=await loadImage('public/assets/ai/env/tileset.png'),art={decor:await loadImage('public/assets/web/dawn-decor.webp'),lanes:await loadImage('public/assets/web/lanes.webp'),guild:await loadImage('public/assets/web/guild.webp'),paving:await loadImage('public/assets/web/paving.webp')};
const {townWeather}=await m('src/data/characters/routes.ts'),{paintRain}=await m('src/scenes/overworld/town.ts');
const layout=worldLayout('full'),world=createWorld(tileset,env,art,'full'),s=layout.stalls[0],id=townLifeStallId(0);assert.equal(id,'florist-stall');
const anchor=[(s.tx+1.5)*16,(s.tz+2)*16],sp=env.props['town-life-'+id][0],w=sp.img.width/env.hdScale,h=sp.img.height/env.hdScale,job=townLifeJob(env,id,...anchor);assert(job);
const v={x:Math.floor(anchor[0]-90),y:Math.floor(anchor[1]-132),w:246,h:198};
function render(hour,time,omit=false){
 const sun=Math.cos(hour*Math.PI/12+Math.PI/2),weather=townWeather(hour);
 const cv=createCanvas(v.w*2,v.h*2),ctx=cv.getContext('2d');ctx.scale(2,2);ctx.imageSmoothingEnabled=false;
 world.drawStatic(ctx,v.x,v.y,v.w,v.h);world.drawMotion(ctx,v.x,v.y,time,false,v.w,v.h);const draws=world.scenery(ctx,v.x,v.y,sun,[],v.w,v.h,time);
 const orig=ctx.fillRect.bind(ctx),hits=[];ctx.fillRect=function(x,y,rw,rh){if(String(ctx.fillStyle).toLowerCase()==='#f9c5e6'&&rw===2&&rh===1){const p=ctx.getTransform().transformPoint(new DOMPoint(x,y));hits.push({x,y,p:[p.x,p.y],alpha:ctx.globalAlpha});if(omit)return;}return orig(x,y,rw,rh);};
 [...draws].sort((a,b)=>a.y-b.y).forEach(l=>l.draw());ctx.fillRect=orig;if(weather.rain){const rain=createCanvas(128,128);paintRain(rain.getContext('2d'),time,128,128);for(let dy=0;dy<v.h;dy+=128)for(let dx=0;dx<v.w;dx+=128)ctx.drawImage(rain,dx,dy);}return {cv,hits,jobs:draws.length,sun,weather};
}
function compare(a,b){const g=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data,aa=g(a),bb=g(b);let n=0,x0=a.width,y0=a.height,x1=0,y1=0;for(let i=0;i<aa.length;i+=4)if(aa.subarray(i,i+4).some((v,j)=>v!==bb[i+j])){n++;const z=i/4,x=z%a.width,y=Math.floor(z/a.width);x0=Math.min(x,x0);y0=Math.min(y,y0);x1=Math.max(x+1,x1);y1=Math.max(y+1,y1);}return {n,bounds:[x0,y0,x1,y1]};}
const regions={};
for(const [kind,hour]of [['day',10],['night',22],['rain',15]]){
 const original=render(hour,1.4),clean=render(hour,1.4,true);assert.equal(original.hits.length,1);assert.deepEqual(original.hits,clean.hits);const diff=compare(original.cv,clean.cv);assert(diff.n>0&&diff.n<=8,[kind,diff,original.hits]);
 for(const [tag,data]of [['original',original],['clean',clean]])fs.writeFileSync(path.join(root,'native-'+kind+'-'+tag+'.png'),data.cv.toBuffer('image/png'));
 regions[kind]={hour,sun:original.sun,weather:original.weather,originalPetal:original.hits[0],difference:diff,jobs:clean.jobs};}
const native={};for(const key of ['guild-sign','tiered-planters','bread-barrel','bakery-cart','apple-crate']){
 const info=env.props['town-life-'+key][0],motion=localTownMotion(key);assert(motion);const im=info.img,W=im.width+16,H=im.height+8,rows=[];
 for(const t of [0,1,2,3,4]){const c=createCanvas(W,H),ctx=c.getContext('2d');ctx.imageSmoothingEnabled=false;paintLocalTownArt(ctx,im,8,4,im.width,im.height,key,t);rows.push(c);}
 const first=rows[0],last=rows[4],best=rows.slice(1,4).map((c,i)=>({c,i,d:compare(first,c)})).sort((a,b)=>b.d.n-a.d.n)[0],mid=best.c,diff=best.d,loop=compare(first,last);assert(diff.n>0,key+JSON.stringify({motion,shape:[im.width,im.height,im.naturalWidth,im.naturalHeight]}));assert.equal(loop.n,0);const pad=6,[x0,y0,x1,y1]=diff.bounds;
 assert(x0>=motion.x+8-pad&&x1<=motion.x+motion.w+8+pad&&y0>=motion.y+4&&y1<=motion.y+motion.h+4,[key,diff,motion]);
 native[key]={source:raw.props['town-life-'+key][0].file,motion,diff,loop};const cv=createCanvas(W*3,H),c=cv.getContext('2d');[first,mid,rows[3]].forEach((im,i)=>c.drawImage(im,i*W,0));fs.writeFileSync(path.join(root,'native-'+key+'-cycle.png'),cv.toBuffer('image/png'));
}
const mo='public/assets/web/keyart.webp',img=await loadImage(mo),{drawProloguePresentation}=await m('src/scenes/prologue/panels.ts');const cv=createCanvas(960,540),ctx=cv.getContext('2d');ctx.scale(2,2);
const view={zoom:1,cropX:0,selectedIndex:0,hotspots:[{id:'window',label:'窗户',x:64,y:40,w:240,h:100,lx:135,ly:130}],visited:{phone:false,note:false,window:false,canvas:false},skipRect:{x:380,y:5,w:80,h:18},phase:'explore',dlg:null,time:0,introT:0,canvasBeat:0,strokeT:0,figureT:0,transT:0,transDur:1,transSkipped:false,recapT:0,recapDur:1,x:120,facing:1,walkT:0,moving:false};
// height>H uses real mobile presentation path, native backdrop and real selected window highlight.
drawProloguePresentation(ctx,{modern:{keyart:img}},true,300,view);fs.writeFileSync(path.join(root,'native-modern-room.png'),cv.toBuffer('image/png'));
const report={base:'044b3a342ed512b6daf0f3629c3009b348b70e58',anchor,source:raw.props['town-life-'+id][0],view:v,regions,native,curtain:{source:mo,sha:sha(fs.readFileSync(mo)),size:[img.width,img.height],frame:[960,540],scope:'native prologue presentation no actual player gameplay'},scope:'Native existing world scenery uses actual hours and townWeather, original rain texture tiles at 15h; not runtime whole-screen lighting; petal removal intercept only actual 2x1 old pixel; five existing local texture motions original and unchanged'};
fs.writeFileSync(path.join(root,'native-report.json'),JSON.stringify(report,null,2)+'\n');console.log('actual petal and five local motions',JSON.stringify(regions),Object.keys(native));world.disposeTerrain();
