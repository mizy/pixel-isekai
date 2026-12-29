// New slot, public touch controls and read-only observations. The map is used only to steer the joystick.
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {mkdir,writeFile} from 'node:fs/promises';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
import assert from 'node:assert/strict';

const width=Number(process.argv[2]??844),height=({568:320,844:390})[width];
assert.ok(height);
const dir='.verify/journey';
await mkdir(dir,{recursive:true});
const alternate=process.argv.slice(3).find(arg=>arg!=='--fire');
const action=process.argv.includes('--fire')?'skill1':'attack';
const out=dir+'/'+width+(action==='skill1'?'-fire':alternate?'-pair':'');
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({channel:'chrome'});
const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
const errors=[],trace=[],sleep=t=>page.waitForTimeout(t);
let samples=0;
page.setDefaultTimeout(8000);
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
page.on('requestfailed',r=>errors.push(r.url()));
page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
const ready=async()=>{await page.waitForSelector('body[data-ready="1"]',{timeout:30000});await sleep(900)};
const tap=async(x,y)=>{await tapPanel(page,await page.locator('canvas').first().boundingBox(),x,y);await sleep(240)};
const mode=m=>page.waitForFunction(m=>window.__pixelIsekai.game.mode===m,m);
const view=()=>page.evaluate(()=>{
 const g=window.__pixelIsekai.game,p=g.player;
 return {area:g.activeSceneId(),mode:g.mode,hp:p.hp,max:p.maxHp,coin:g.items.coin,gel:g.items.gel,ink:g.items.ink,
   xp:p.exp,level:p.level,stage:g.quest.stage,x:p.x,y:p.y,prompt:g.currentPrompt(),weapon:g.equipment.weapon,spell:g.flags.fireLearned,
   history:g.progression.read().practice, growth:p.growth,atk:g.swordDamage(),fire:g.fireballDamage(),kit:g.equipment.kit,
   appearance:g.heroPose().clothing,rolls:g.rng.gearRolls(),plans:g.equipment.loadouts,slots:g.skillSlots,stats:g.buildInventory().worn};
});
async function shot(name){
 await sleep(240);const s=await view();trace.push({name,...s});
 console.log(name,JSON.stringify([s.area,s.stage,s.coin,s.gel,s.level,s.xp,s.hp,s.max,s.atk,s.fire,s.history.recent]));
 await page.screenshot({path:out+'-'+name+'.png'});return s;
}
async function walk(x,y,dist=4){
 const stick=await page.locator('#joystick').boundingBox();
 const cdp=await page.context().newCDPSession(page);
 const send=(type,dx=0,dy=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:stick.x+stick.width*(1+dx)/2,y:stick.y+stick.height*(1+dy)/2}]});
 const points=await page.evaluate(([x,y])=>{
   const g=window.__pixelIsekai.game,p=g.player,q=g.areas.inn()?.data??g.world;
   const step=g.areas.inn()?2:8,n=8192;
   const idx=(x,y)=>Math.round(y/step)*n+Math.round(x/step);
   const xy=i=>[(i%n)*step,Math.floor(i/n)*step];
   const end=idx(x,y),start=idx(p.x,p.y),list=[start],prev=new Map([[start,null]]);
   for(let i=0;i<list.length&&i<70000&&!prev.has(end);i++){
     const k=list[i];
     for(const j of [k+1,k-1,k+n,k-n])if(!prev.has(j)&&!q.circleBlocked(...xy(j),6)&&(step===2||!g.pages.blocked(...xy(j),6))){list.push(j);prev.set(j,k)}
   }
   if(!prev.has(end))throw Error('No path to '+x+','+y);
   const path=[[x,y]];
   for(let j=end;j!==start;j=prev.get(j)){
    if(j-prev.get(j)!==prev.get(j)-prev.get(prev.get(j)))path.push(xy(prev.get(j)));
   }
   return path.reverse();
 },[x,y]);
 await send('touchStart');
 try{
 for(const [a,b] of points){
   let last=Infinity,idle=0;
   for(let i=0;i<3000;i++){
    const [px,py]=await page.evaluate(()=>{const p=window.__pixelIsekai.game.player;return [p.x,p.y]});
    samples++;const dx=a-px,dy=b-py,d=Math.hypot(dx,dy);
    if(d<(a===x&&b===y?dist:2.3))break;
    if(d+1<last){idle=0;last=d;}
    if(++idle>80||i===2999)throw Error('stuck '+[px,py,a,b]);
    const k=(d>12 ? .98 : .48)/d;
    await send('touchMove',dx*k,dy*k);await sleep(13)
   }
 }
 }finally{await send('touchEnd');await cdp.detach()}
 await sleep(200);
}

const act=async()=>{await page.locator('[data-act="interact"]').tap();await sleep(370)};
async function talk(name){
  const s=await view();
  assert.match(s.prompt,name);
  await act();await mode('dialogue');
  for(let i=0;i<20&&(await view()).mode==='dialogue';i++)await tap(240,213);
  await mode('play');
}
async function service(id,area,x,y,who,label){
  const door=await page.evaluate(id=>window.__pixelIsekai.game.world.objectInteractables.find(o=>o.id===id),id);
  if(id==='smithy_door')await walk(door.x+8,door.y+8,3);
  else await walk(door.x,door.y+14,6);
  await act();
  assert.equal((await view()).area,area);
  await walk(x,y);await talk(who);
  const receipt=await shot(label);
  const exit=id==='guild_door'?184:160;
  await walk(exit,202);await walk(exit,232,3);await act();
  assert.equal((await view()).area,'world');
  return receipt;
}
const guild=label=>service('guild_door','morningstar-guild',198,180,/米拉/,label);

async function battle(tx,ty,action){
 const target=()=>page.evaluate(([x,y])=>{
   const g=window.__pixelIsekai.game;
   const m=g.monsters.find(m=>m.kind==='slime'&&!m.elite&&Math.hypot(m.homeX-x,m.homeY-y)<13);
   return m&&{x:m.x,y:m.y,hp:m.hp,dead:m.dead,d:Math.hypot(m.x-g.player.x,m.y-g.player.y)};
 },[tx*16+8,ty*16+8]);
 const home=await target();
 assert.ok(home&&!home.dead);
 await walk(tx*16+8,ty*16+8,15);
 const before=await view();
 for(let i=0;i<32;i++){
    const m=await target();
    if(m.dead)break;
    if(m.d>29)await walk(m.x,m.y,19);
    await page.locator('[data-act="'+action+'"]').tap({timeout:1600});
    await sleep(action==='attack'?165:450);
 }
 const end=await target();
 assert.ok(end.dead,'survived '+JSON.stringify(end));
 await walk(end.x,end.y,6);
 await sleep(350);
 const after=await shot('fight-'+tx);
 assert.equal(after.history.encounters,before.history.encounters+1);
 const recent=after.history.recent.at(-1);
 assert.ok(recent[action==='attack'?0:1]>0);
 return after;
}

try {
 await page.goto(server.resolvedUrls.local[0]);await ready();
 if(alternate){
   await tap(240,169);await mode('slots');
   const [picker]=await Promise.all([page.waitForEvent('filechooser'),tap(240,194)]);
   await picker.setFiles(alternate);await page.waitForFunction(()=>window.__pixelIsekai.game.slotMsg.startsWith('导入成功'));
   await tap(348,74);await mode('play');await sleep(1400);await shot('checkpoint');
 }else{
   await tap(240,126);await mode('slots');await tap(348,74);await mode('prologue');
   await sleep(3250);await tap(427,18);await sleep(490);await tap(240,160);await mode('play');await sleep(1500);
   const start=await shot('new');
   assert.equal(start.level,1);assert.equal(start.history.encounters,0);
   assert.equal((await guild('register')).coin,20);
   const purchase=await service('smithy_door','morningstar-smithy',168,172,/格伦/,'sword');
   assert.equal(purchase.coin,8);assert.equal(purchase.weapon,'apprentice_sword');
   const lily=await page.evaluate(()=>window.__pixelIsekai.game.npcs.find(n=>n.id==='lily'));
   await walk(lily.x,lily.y+11,4);await talk(/莉莉/);
   const jacket=await shot('jacket');
   assert.equal(jacket.coin,0);assert.equal(jacket.max,start.max+10);
   const magic=await service('tower_door','star-tower',196,178,/露娜/,'magic');
   assert.ok(magic.spell);
   const quest=await guild('quest');
   assert.equal(quest.stage,3);
   assert.equal(quest.history.encounters,0);
   await walk(2568,2544);await talk(/试笔/);await shot('bridge');
   const save=await page.evaluate(()=>{const g=window.__pixelIsekai.game;return g.collectSave(g.activeSlot)});
   await writeFile(out+'-start.json',JSON.stringify(save));
 }
 await walk(160*16+8,161*16+8);await walk(193*16+8,161*16+8);
 await battle(200,156,action);
 await battle(212,170,action);
 let clear=await battle(206,184,action);
 assert.equal(clear.stage,4);
 clear=await battle(236,184,action);
 assert.ok(clear.gel>=4&&clear.coin>=16&&clear.level>1);
 assert.equal(clear.history.encounters,4);
 assert.deepEqual([clear.level,clear.atk,clear.fire],action==='attack'?[2,7,7]:[2,6,8]);
 await page.locator('.tbtn.pause').tap();await mode('pause');
 await tap(180,59);await mode('panel');await tap(235,25);await shot('role');
 await tap(166,26);await tap(80,81);await tap(207,162);await tap(300,183);
 const preview=await shot('preview');
 assert.equal(preview.coin,clear.coin);
 assert.deepEqual(preview.rolls,clear.rolls);
 await tap(305,127);
 const made=await shot('crafted');
 assert.notEqual(made.rolls.forge,clear.rolls.forge);
 assert.equal(made.rolls.hunt,clear.rolls.hunt);
 assert.equal(made.coin,clear.coin-8);assert.equal(made.gel,clear.gel-2);
 const garment=made.kit.items[0];
 assert.equal(garment.style,'银鬃甲');
 const compare=await page.evaluate(()=>window.__pixelIsekai.game.buildInventory().swap);
 await tap(292,186);
 const worn=await shot('worn');
 assert.equal(worn.kit.armor,garment.slot);
 assert.equal(worn.max,compare.hp);assert.equal(worn.atk,compare.attack);assert.equal(worn.fire,compare.spell);
 assert.equal(worn.max,made.max+4);assert.equal(worn.hp,made.hp);
 assert.deepEqual(worn.history,clear.history);
 assert.deepEqual(worn.rolls,made.rolls);
 // Both outfits can be afforded from the first four natural encounters.
 const command=async(x,y)=>{await tap(x,y);await tap(340,126)};
 const outfits=async()=>{await tap(207,162);await tap(304,233)};
 await outfits();
 await command(303,185);
 assert.equal((await view()).plans?.A?.armor,garment.slot);
 await tap(126,79);await tap(207,162);await tap(300,183);await tap(305,127);
 const trousers=await shot('pair-preview');
 assert.equal(trousers.gel,clear.gel-4);assert.equal(trousers.coin,clear.coin-16);
 const pants=trousers.kit.items[1];
 assert.equal(pants.style,'银鬃戒');
 const projected=await page.evaluate(()=>window.__pixelIsekai.game.buildInventory().swap);
 await tap(292,186);
 const pair=await shot('pair');
 assert.equal(pair.kit.ring,pants.slot);
 assert.deepEqual(pair.stats,projected);
 assert.deepEqual(pair.appearance,{coat:'silver',trousers:'silver'});
 assert.equal(pair.atk,worn.atk+1+pants.traits.attack+2);
 assert.equal(pair.stats.luck,1);
 assert.equal(pair.stats.speed,worn.stats.speed+1);
 await outfits();
 await command(405,185);
 assert.equal((await view()).plans?.B?.ring,pants.slot);
 await command(303,232);
 const single=await shot('load-A');
 assert.equal(single.kit.ring,undefined);
 assert.deepEqual(single.stats,worn.stats);
 await command(404,233);
 const dressed=await shot('load-B');
 assert.deepEqual(dressed.kit,pair.kit);
 assert.deepEqual(dressed.stats,pair.stats);
 assert.deepEqual(dressed.slots,dressed.plans.B.skills);
 assert.deepEqual(dressed.history,clear.history);
 assert.deepEqual(dressed.rolls,pair.rolls);
 await tap(33,78);await shot('equipment');
 await page.reload();await ready();await tap(240,111);await mode('play');
 const restored=await shot('continue');
 for(const k of ['hp','max','rolls','kit','history','growth','level','coin','gel','atk','fire','appearance','stats','plans','slots','stage'])assert.deepEqual(restored[k],dressed[k],k);
 assert.deepEqual(errors,[]);
 console.log('PASS',width,'samples',samples,'errors',errors);
} catch(err) {
 console.log('state',JSON.stringify(await view().catch(()=>null)));
 await page.screenshot({path:out+'-issue.png'}).catch(()=>{});
 throw err;
} finally{
 await writeFile(out+'-route.json',JSON.stringify({errors,trace,samples},null,2));
 await browser.close();await server.close();
}
