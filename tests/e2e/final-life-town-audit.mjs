// Final art audit: actual fresh and pre-existing controlled v8 exported save, no synthetic scene.
import path from 'node:path';import assert from 'node:assert/strict';import fs from 'node:fs';import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';import {preview} from 'vite';import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
const repo=fileURLToPath(new URL('../../',import.meta.url));
const root=process.argv[2]??repo,out=process.argv[3]??repo+'/.verify/town-089-baseline';fs.mkdirSync(out,{recursive:true});const server=await preview({root,configFile:root+'/vite.config.ts',preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome',headless:true});const results=[],errors=[];
const oldFile=process.argv[4];assert.ok(oldFile,'pass the controlled exported older save fixture');
const fixture=JSON.parse(fs.readFileSync(oldFile,'utf8'));assert.equal(fixture.version,8);
const prefixes=['town-life','town-residences','farm-road-life','lake-life','river-life','forest-life','bandit-life','ruin-life','dungeon-life','valley-life'];
const expected=prefixes.flatMap(k=>{const dir=path.join(root,'public/assets/ai/env',k);assert.ok(fs.existsSync(dir),k);return fs.readdirSync(dir).filter(n=>n.endsWith('.webp')).map(n=>'assets/ai/env/'+k+'/'+n)});
for(const [room,prefix] of [['morningstar-guild','guild_v2_'],['morningstar-smithy','smithy_v2_'],['star-tower','tower_v2_']])
 for(const name of fs.readdirSync(path.join(root,'public/assets/ai/interiors',room)).filter(n=>n.startsWith(prefix)&&n.endsWith('.webp')))
 expected.push('assets/ai/interiors/'+room+'/'+name);
const newOriginalCount=expected.length;assert.equal(newOriginalCount,105);
expected.push('assets/web/guild.webp','assets/ai/interiors/morningstar-guild/guild_shield_crest.webp');
const allExpected=new Set(expected);assert.equal(expected.length,allExpected.size);
function assetRecord(counts,label){const missing=expected.filter(k=>!counts[k]),duplicates=expected.filter(k=>counts[k]>1);assert.deepEqual(missing,[],label+' missing images');assert.deepEqual(duplicates,[],label+' duplicate image requests');return {expected:expected.length,missing,duplicates,counts:Object.fromEntries(expected.map(k=>[k,counts[k]]))};}

try{for(const [width,height] of [[568,320],[844,390]]){const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});let counts={};p.on('request',r=>{const pathname=new URL(r.url()).pathname;const k=pathname.slice(pathname.indexOf('/assets/')+1);if(allExpected.has(k))counts[k]=(counts[k]??0)+1;});
p.on('pageerror' ,e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()+':'+r.failure()?.errorText));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});await p.waitForTimeout(500);const tap=async(x,y)=>tapPanel(p,await p.locator('#game-canvas-webgpu').boundingBox(),x,y);const mode=m=>p.waitForFunction(m=>window.__pixelIsekai.game.mode===m,m,{timeout:15000});const startup=assetRecord(counts,'startup '+width);
if(width===568){await tap(240,126);await mode('slots');await tap(348,74);await mode('prologue');await p.waitForTimeout(3300);await tap(427,18);await p.waitForTimeout(400);await tap(240,160);await mode('play');}
else{await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugNewGame(2,true);g.debugOpenSlots('manage');g.fadeIn=0;});
 const [picker]=await Promise.all([p.waitForEvent('filechooser',{timeout:5000}),tap(235,205)]);await picker.setFiles(oldFile);
 await p.waitForFunction(()=>window.__pixelIsekai.game.slotMsg.startsWith('导入成功'));await tap(346,73);await mode('play');
 const restored=await p.evaluate(()=>{const g=window.__pixelIsekai.game;return [g.player.x,g.player.y,g.quest.stage,g.items.coin,g.items.ink]});
 assert.deepEqual(restored,[fixture.player.x,fixture.player.y,fixture.quest.stage,fixture.items.coin,fixture.items.ink]);}
await p.waitForTimeout(1000);const beforeRoutes=assetRecord(counts,'before routes '+width);
const read=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,b=g.player;return {x:b.x,y:b.y,area:g.activeSceneId(),mode:g.mode,prompt:g.currentPrompt(),object:g.findInteractable()?.id,stage:g.quest.stage,coin:g.items.coin,ink:g.items.ink}});const trace=[],shots=[];
const shot=async(label)=>{await p.waitForTimeout(180);await p.screenshot({path:out+'/'+width+'-'+label+'.png'});const s=await read();shots.push({label,...s});console.log(width,label,JSON.stringify(s));};
async function route(id,point){return p.evaluate(({id,point})=>{const g=window.__pixelIsekai.game,b=g.player,q=g.areas.inn()?.data??g.world,step=g.areas.inn()?2:8,N=8192,idx=(x,y)=>Math.round(y/step)*N+Math.round(x/step),xy=i=>[(i%N)*step,Math.floor(i/N)*step],start=idx(b.x,b.y),open=[start],prev=new Map([[start,-1]]);const gate=id&&id!=='exit'?g.world.objectInteractables.find(o=>o.id===id):null;
const goal=(x,y)=>id==='exit'?[[0,0],[0,-4],[-4,0],[4,0]].every(([dx,dy])=>q.target({x:x+dx,y:y+dy})==='exit'):gate?y>=gate.y+2&&y<=gate.y+gate.r&&Math.hypot(x-gate.x,y-gate.y)<=gate.r-5:Math.hypot(x-point[0],y-point[1])<=step/2;
let end=-1;for(let k=0;k<open.length&&k<80000;k++){const i=open[k],a=xy(i);if(goal(...a)){end=i;break;}for(const j of [i+1,i-1,i+N,i-N]){if(prev.has(j))continue;const t=xy(j);if(t[0]<0||t[1]<0||q.circleBlocked(...t,6)||q.circleBlocked((a[0]+t[0])/2,(a[1]+t[1])/2,6))continue;open.push(j);prev.set(j,i);}}
if(end<0)throw Error('No route '+id+' '+point);const ids=[];for(let j=end;j>=0;j=prev.get(j))ids.push(j);ids.reverse();const corners=[];for(let i=1;i<ids.length-1;i++)if(ids[i]-ids[i-1]!==ids[i+1]-ids[i])corners.push(xy(ids[i]));corners.push(xy(end));return {corners,steps:ids.length-1,gate:gate?{id:gate.id,x:gate.x,y:gate.y,r:gate.r}:null};},{id,point});}
async function walk(id,point){const r=await route(id,point),stick=await p.locator('#joystick').boundingBox(),cdp=await p.context().newCDPSession(p);let count=0;const send=(type,dx=0,dy=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:stick.x+stick.width*(1+dx)/2,y:stick.y+stick.height*(1+dy)/2}]});await send('touchStart');try{for(const [x,y] of r.corners){let ok=false;for(let i=0;i<900;i++){const s=await read();assert.equal(s.mode,'play');const dx=x-s.x,dy=y-s.y,d=Math.hypot(dx,dy);count++;if(d<2.8){ok=true;break;}const k=(d>12?.98:.48)/d;await send('touchMove',dx*k,dy*k);await p.waitForTimeout(15);}assert.ok(ok,'stuck '+JSON.stringify({id,point,x,y,s:await read()}));}}finally{await send('touchEnd');await p.waitForTimeout(150);await cdp.detach();}trace.push({id,point,steps:r.steps,gate:r.gate,samples:count,end:await read()});}
const act=async()=>{await p.locator('[data-act="interact"]').tap({timeout:7000});await p.waitForTimeout(400)};
await shot('spawn');await walk(null,[155*16+8,162*16+8]);await shot('fountain-north');
let towerReload=null;for(const [id,region] of [['guild_door','morningstar-guild'],['smithy_door','morningstar-smithy'],['tavern_door','moon-deer-tavern'],['tower_door','star-tower']]){await walk(id,null);await shot(id+'-before');const home=await read();
if(id==='guild_door'||id==='tower_door'){
 await p.evaluate(id=>{const g=window.__pixelIsekai.game,kind=id==='guild_door'?'guild':'tower',b=g.world.buildings.find(o=>o.kind===kind),v=g.sceneSnapshot().viewport;if(!b)throw Error('missing original facade '+id);
 const x=(b.tx+b.tw/2)*16,base=(b.tz+b.th)*16,h=kind==='tower'?200:b.tw*16;const y=base-h+(kind==='tower'?216/409:185/349)*h;
 g.debugCamera(x-v.width*.53,y-v.height*.56);},id);
 await shot(id+'-focused-facade');await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugCameraClear();g.camToPlayer(true);});
}
await act();await p.waitForFunction(region=>window.__pixelIsekai.game.activeSceneId()===region,region,{timeout:5000});await shot(id+'-inside');
if(id==='tower_door'&&width===844){
const before=await read();const beforeReload=assetRecord(counts,'after four region entries');
await p.locator('.tbtn.pause').tap();await mode('pause');await p.waitForTimeout(500);counts={};
await p.reload();await p.waitForSelector('body[data-ready="1"]',{timeout:30000});await tap(240,111);await mode('play');await p.waitForTimeout(400);
const restored=await read();assert.deepEqual([restored.area,restored.x,restored.y,restored.stage,restored.coin,restored.ink],[before.area,before.x,before.y,before.stage,before.coin,before.ink]);
await shot('tower-loaded-inside');towerReload={before,restored,beforeReload,afterReload:assetRecord(counts,'reload')};}
await walk('exit',null);await shot(id+'-exit');await act();await p.waitForFunction(()=>window.__pixelIsekai.game.activeSceneId()==='world',null,{timeout:5000});const back=await read();assert.ok(Math.hypot(back.x-home.x,back.y-home.y)<1.5);await shot(id+'-return');}
await walk(null,[174*16+8,166*16+8]);await shot('east-market-cart');await walk(null,[175*16+8,165*16+8]);await shot('east-market-yard');await walk(null,[160*16+8,163*16+8]);await shot('town-return');results.push({width,height,saveMode:width===568?'new':'older controlled v8 import',trace,shots,startup,beforeRoutes,towerReload,afterRoutes:assetRecord(counts,'after routes '+width)});await p.close();}
assert.deepEqual(errors,[]);console.log('PASS original four doors and market, fresh and imported older v8; saved tower reload and new asset load counts')
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,newOriginalCount,expected,existingFacadeSourceRefs:2},null,2));await browser.close();await server.close();}
