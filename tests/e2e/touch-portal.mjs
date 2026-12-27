import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runRoute} from './natural-route.mjs';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';

// Use the same normal ending export as natural-valley. Keyboard only for the slots menu.
const buffer=await readFile('.verify/natural-ending-epilogue.json');
await runRoute(buffer,'.verify/touch-portal',async({page,wait,walk,trace,shot})=>{
  const state=()=>page.evaluate(()=>{
    const g=window.__pixelIsekai.game,h=g.buildHud();
    return {touch:h.touch,nav:h.navigation,bearing:h.valleyDirection,guide:h.guide,used:g.quest.portalUsed,
      choice:g.quest.valleyChoice??null,items:{...g.items},valley:!!g.valley,object:g.findInteractable()?.id};
  });
  await page.waitForFunction(()=>window.__pixelIsekai.game.buildHud().navigation,null,{timeout:30000});
  const start=await state();
  assert.ok(start.touch&&!start.used&&!start.valley);
  assert.equal(start.bearing,'南 136 格');
  await shot('start');
  // Aim for the portal marker with the existing collision-aware route observer.
  const [x,y]=await page.evaluate(()=>{
    const h=window.__pixelIsekai.game.buildHud();
    const m=h.markers.find(m=>m.color==='#7fe7ff'&&m.size===4&&m.blink);
    return [m.x,m.y];
  });
  await walk(x,y+16);
  await page.waitForTimeout(300);
  await shot('near');
  const near=await state();
  console.log(trace.length,trace.filter(s=>s.nav).length,near);
  assert.ok(trace.some(s=>s.primary==='attack'));
  assert.ok(trace.some(s=>s.nav&&s.bearing?.includes(' 格')));
  assert.equal(near.object,'portal');
  assert.equal(near.bearing,'附近');
  assert.equal(near.guide,null);
  const box=await page.locator('canvas').first().boundingBox();
  const open=async()=>{
    await page.locator('.tbtn.a[data-act="interact"]').tap({timeout:3000});
    await wait(()=>window.__pixelIsekai.game.mode==='valley_gate');
  };
  await open();
  await shot('confirm');
  await tapPanel(page,box,345,183);
  await wait(()=>window.__pixelIsekai.game.mode==='play');
  assert.equal((await state()).used,false);
  await open();
  await tapPanel(page,box,135,183);
  await wait(()=>!!window.__pixelIsekai.game.valley);
  await page.waitForTimeout(1100);
  await shot('inside');
  const entered=await state();
  assert.ok(entered.used&&entered.valley);
  assert.equal(entered.choice,null);
  assert.equal(entered.bearing,undefined);
  assert.deepEqual(entered.items,near.items);
},{touch:true});
