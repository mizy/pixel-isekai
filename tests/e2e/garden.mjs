import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright-core';
import {createServer} from 'vite';

const dir='.verify/garden';
await mkdir(dir,{recursive:true});
const server=await createServer({server:{host:'127.0.0.1',port:5299}});
await server.listen();
const browser=await chromium.launch({channel:'chrome'});
try {
  for(const [width,height] of [[568,320],[844,390]]) {
    const page=await browser.newPage({viewport:{width,height},hasTouch:true,serviceWorkers:'block'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error') errors.push(m.text())});
    page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
    page.on('requestfailed',r=>errors.push(r.url()));
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready][data-renderer=webgpu]');
    const shot=name=>page.screenshot({path:dir+'/'+width+'-'+name+'.png'});
    const press=k=>page.keyboard.press(k,{delay:70});
    const view=()=>page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      return {mode:g.mode,x:g.player.x,y:g.player.y,target:g.findInteractable()?.id,
        herbs:g.items.herb,count:g.quest.herbsPicked,garden:g.debugCollectSave().garden,
        actors:g.npcs.filter(n=>['vera','nico'].includes(n.id)).map(n=>[n.id,n.x,n.y])};
    });
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      g.debugNewGame(0,true);g.debugWarp(145,195);
    });
    async function walk(key,axis,goal) {
      await page.keyboard.down('Shift');
      await page.keyboard.down(key);
      try{
        await page.waitForFunction(([axis,goal,sign])=>
          (window.__pixelIsekai.game.player[axis]-goal)*sign>=0,
          [axis,goal,['w','a'].includes(key)?-1:1],{timeout:6000});
      }finally{await page.keyboard.up(key);await page.keyboard.up('Shift')}
    }
    await walk('w','y',3051);
    await walk('a','x',2314);
    for(const [i,id] of ['herb_2','herb_1','herb_0'].entries()) {
      if(i===1){await walk('w','y',3019);await walk('d','x',2341)}
      if(i===2){await walk('w','y',2987);await walk('a','x',2299)}
      const here=await view();
      console.log(width,id,here.x,here.y,here.target);
      assert.equal(here.target,id);
      await press('e');
      assert.equal((await view()).herbs,i+1);
    }
    await shot('harvest');
    const harvested=await view();
    assert.equal(harvested.count,3);
    assert.equal(Object.keys(harvested.garden.timers).length,3);
    console.log('after harvest',JSON.stringify(harvested));
    await page.waitForFunction(()=>window.__pixelIsekai.game.interactables.every(it=>it.kind!=='herb'||it.herbActive),null,{timeout:50000});
    await shot('regrown');
    console.log('regrown',JSON.stringify(await view()));
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      const n=g.npcs.find(n=>n.id==='vera');
      g.debugWarp((n.x-8)/16,(n.y-8)/16);
    });
    await press('e');
    const lines=await page.evaluate(()=>window.__pixelIsekai.game.dialogue?.lines.map(l=>l.text));
    console.log('lines',lines);
    assert.match(lines[0],/欢迎来药草园/);
    for(let i=0;i<10 && (await view()).mode==='dialogue';i++) await press('e');
    assert.equal((await view()).mode,'traveler_choice');
    await shot('choice');
    await page.touchscreen.tap(width/2,height*0.39);
    await page.waitForFunction(()=>window.__pixelIsekai.game.mode==='play',null,{timeout:2500});
    const accepted=await view();
    console.log('accepted',JSON.stringify(accepted));
    assert.equal(accepted.mode,'play');
    assert.ok(Number.isFinite(accepted.garden.vera.pending));
    assert.ok(await page.evaluate(()=>window.__pixelIsekai.game.debugLoadSlot(0)));
    assert.equal((await view()).garden.vera.pending,accepted.garden.vera.pending);
    // Matched saves at the same time, home positions and player coordinates.
    for(const outcome of ['kept','missed']){
      await page.evaluate(outcome=>{
        const g=window.__pixelIsekai.game;
        const data=g.debugCollectSave();
        data.garden={clock:44,vera:{trust:outcome==='kept'?2:-3,result:outcome,settled:43,facts:[]},nico:{facts:[],trust:0},timers:{}};
        data.hours=10;
        g.applySave(g.debugNormalizeSave(data));
        g.debugWarp(147,189);
      },outcome);
      await page.waitForFunction(()=>window.__pixelIsekai.game.debugCollectSave().garden.clock>=48.5);
      await shot(outcome);
      const after=await view();
      console.log(outcome,after.actors);
      const vera=after.actors.find(a=>a[0]==='vera');
      if(outcome==='kept')assert.ok(vera[1]<2330);
      else assert.ok(vera[1]>2340);
    }
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      const data=g.debugCollectSave();delete data.garden;g.applySave(g.debugNormalizeSave(data));
    });
    assert.equal((await view()).garden.vera.trust,0);
    console.log('errors',errors);
    assert.deepEqual(errors,[]);
    await page.close();
  }
}finally{await browser.close();await server.close()}
