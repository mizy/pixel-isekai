import assert from 'node:assert/strict';import fs from 'node:fs';import {resolve,join} from 'node:path';import {chromium} from 'playwright-core';import {preview} from 'vite';import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
const out=resolve(process.argv[2]);fs.mkdirSync(out,{recursive:true});const server=await preview({preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({executablePath:process.env.DOT_CHROME,args:['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--enable-features=Vulkan','--use-vulkan=swiftshader']}),rows=[],errors=[];
try{for(const [width,height,gate,start,inside] of [[568,320,'south',[145,195],[145,193]]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:90000});assert.equal(await p.locator('body').getAttribute('data-renderer'),'webgpu');
 const initial=await p.evaluate(({start,gate})=>{const g=window.__pixelIsekai.game;g.debugNewGame(0,true);g.debugPlay();g.debugSetDayHour(1,gate==='east'?12:20);const x=start[0]*16+8,y=start[1]*16+8;if(g.world.circleBlocked(x,y,6)||g.pages.blocked(x,y,6))throw Error('original outside gate blocked');g.motion.relocate({x,y});g.camToPlayer(true);g.fadeIn=0;return {x,y,herb:g.items.herb,count:g.quest.herbsPicked};},{start,gate});
 const read=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,p=g.player;return{x:p.x,y:p.y,mode:g.mode,herb:g.items.herb,count:g.quest.herbsPicked,target:g.findInteractable()?.id,prompt:g.currentPrompt(),garden:g.debugCollectSave().garden};});
 const cdp=await p.context().newCDPSession(p);
 async function walk(x,y,dist=3.5){const path=await p.evaluate(([x,y])=>{const g=window.__pixelIsekai.game,p=g.player,w=g.world,step=8,N=8192,id=(a,b)=>Math.round(b/step)*N+Math.round(a/step),xy=i=>[(i%N)*step,Math.floor(i/N)*step],a=id(p.x,p.y),z=id(x,y),q=[a],prev=new Map([[a,-1]]);
 const blocked=(x,y)=>w.circleBlocked(x,y,6)||g.pages.blocked(x,y,6);
 for(let i=0;i<q.length&&i<60000&&!prev.has(z);i++)for(const j of [q[i]+1,q[i]-1,q[i]+N,q[i]-N])if(!prev.has(j)&&!blocked(...xy(j))){q.push(j);prev.set(j,q[i]);}
 if(!prev.has(z))throw Error('original gate/route blocked '+x+','+y);
 const path=[];for(let i=z;i!==-1;i=prev.get(i))path.push(xy(i));path.reverse();const pts=[];for(let i=1;i<path.length-1;i++)if(path[i][0]-path[i-1][0]!==path[i+1][0]-path[i][0])pts.push(path[i]);pts.push([x,y]);return pts;},[x,y]);
 const stick=await p.locator('#joystick').boundingBox(),send=(type,dx=0,dy=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:stick.x+stick.width*(1+dx)/2,y:stick.y+stick.height*(1+dy)/2}]});await send('touchStart');
 try{for(const [a,b] of path){let ok=false;for(let i=0;i<650;i++){const s=await p.evaluate(()=>{const g=window.__pixelIsekai.game;return{x:g.player.x,y:g.player.y,mode:g.mode};});assert.equal(s.mode,'play');const dx=a-s.x,dy=b-s.y,d=Math.hypot(dx,dy);if(d<(a===x&&b===y?dist:2.6)){ok=true;break;}const k=(d>12?.98:.48)/d;await send('touchMove',dx*k,dy*k);await p.waitForTimeout(15);}assert.ok(ok,'stuck '+a+','+b);}}finally{await send('touchEnd');await p.waitForTimeout(220);}}
 const tap=async()=>{const b=await p.locator('[data-act="interact"]').boundingBox();assert.ok(b);await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);await p.waitForTimeout(220);};
 await p.screenshot({path:join(out,width+'-'+gate+'-outside.png'),timeout:120000});
 await walk(inside[0]*16+8,inside[1]*16+8);
 const target=await p.evaluate(()=>{const g=window.__pixelIsekai.game,p=g.player;return g.interactables.filter(t=>t.kind==='herb'&&t.herbActive).sort((a,b)=>{const nearest=t=>Math.min(...g.npcs.map(n=>Math.hypot(n.x-t.x,n.y-t.y)));return nearest(b)-nearest(a);}).map(t=>({id:t.id,x:t.x,y:t.y}))[0];});assert.ok(target);
 // Choose an original legal approach near the actual herb. All motion after start is real touch.
 const approach=await p.evaluate(t=>{const g=window.__pixelIsekai.game,p=g.player;const pts=[];for(const [dx,dy]of [[0,12],[0,-12],[12,0],[-12,0],[0,16]]){const x=Math.round((t.x+dx)/8)*8,y=Math.round((t.y+dy)/8)*8;if(!g.world.circleBlocked(x,y,6)&&!g.pages.blocked(x,y,6))pts.push({x,y});}return pts.sort((a,b)=>Math.min(...g.npcs.map(n=>Math.hypot(n.x-b.x,n.y-b.y)))-Math.min(...g.npcs.map(n=>Math.hypot(n.x-a.x,n.y-a.y))))[0];},target);assert.ok(approach);
 await walk(approach.x,approach.y);const before=await read();console.log('garden actual approach',width,gate,target.id,before.target);assert.equal(before.target,target.id);
 await tap();const after=await read();assert.equal(after.herb,initial.herb+1);assert.equal(after.count,initial.count+1);
 const active=await p.evaluate(id=>window.__pixelIsekai.game.interactables.find(t=>t.id===id)?.herbActive,target.id);assert.equal(active,false);
 await p.screenshot({path:join(out,width+'-'+gate+'-harvested.png'),timeout:120000});
 const harvested={width,height,gate,initial,before,after,active};rows.push(harvested);fs.writeFileSync(join(out,'harvest-receipt.json'),JSON.stringify({rows,errors},null,2));console.log('actual garden harvest',width,gate,after.herb);
 // Follow actual current gardener position. The NPC may move between path planning and arrival.
 for(let i=0;i<8;i++){
  const n=await p.evaluate(()=>{const g=window.__pixelIsekai.game,n=g.interactables.find(t=>t.id==='npc_vera'),p=g.player;if(!n)return null;
   const pts=[];for(let dx=-16;dx<=16;dx+=8)for(let dy=-16;dy<=16;dy+=8){const x=Math.round((n.x+dx)/8)*8,y=Math.round((n.y+dy)/8)*8,d=Math.hypot(x-n.x,y-n.y);if(d>20||g.world.circleBlocked(x,y,6)||g.pages.blocked(x,y,6))continue;
    const others=g.interactables.filter(t=>t.id!==n.id&&(t.kind!=='herb'||t.herbActive));if(others.some(t=>Math.hypot(x-t.x,y-t.y)<d&&Math.hypot(x-t.x,y-t.y)<=t.r+4))continue;
    pts.push({x,y,dist:Math.hypot(x-p.x,y-p.y),npcX:n.x,npcY:n.y});}return pts.sort((a,b)=>a.dist-b.dist)[0]??null;});if(!n)break;
  await walk(n.x,n.y,3.2);const actual=await read();console.log('actual Vera approach',i,JSON.stringify(n),JSON.stringify(actual));if(actual.target==='npc_vera')break;
 }
 const atVera=await read();assert.equal(atVera.target,'npc_vera');await tap();await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='dialogue');const lines=await p.evaluate(()=>window.__pixelIsekai.game.dialogue.lines.map(l=>l.text));
 assert.match(lines.join(''),/东门靠土路.*南门在篱笆中段.*白天也能采/);
 const end=await read();assert.equal(end.herb,after.herb);assert.equal(end.count,after.count);await p.waitForTimeout(1000);
 await p.screenshot({path:join(out,width+'-'+gate+'-vera.png'),timeout:120000});Object.assign(harvested,{lines,end});fs.writeFileSync(join(out,'progress.json'),JSON.stringify({rows,errors},null,2));console.log('actual garden gate',gate,width,'harvest',after.herb,'dialogue',lines[0]);await cdp.detach();await p.close();
 }assert.equal(rows.length,1);assert.deepEqual(errors,[]);console.log('DOT_GARDEN_SOUTH_CURRENT_PASS',rows.length);
}finally{fs.writeFileSync(join(out,'receipt.json'),JSON.stringify({scope:'one original legal south gate, controlled local day/night starts, actual touch walking, real herb harvest and current Vera dialogue; no artificial witness knowledge; not full old side story',rows,errors},null,2));await browser.close();await server.close();}
