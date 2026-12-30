// Actual open-world boss locks, real touch avoidance, unchanged damage, separate registered identity and bad-PNG fallback.
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { installAtlasProbe } from './creature-quality-probe.mjs';
import { observeCreaturePage, withCreaturePreview } from '../../scripts/verify/creature-preview.mjs';

const dir=process.argv[2]??'.verify/dot-creatures-264-266';
const kinds=(process.argv[3]??'slime_king,moon_water_demon').split(',');
const expected=(process.argv[4]??'').split(',');const broken=process.argv[5],results=[];
assert.ok(kinds.length && kinds.every(id=>['slime_king','stone_guardian','moon_water_demon'].includes(id)),'unsupported boss selection');
if(broken)assert.ok(expected.includes(broken)&&kinds.includes(broken),'corrupted texture must refer to a registered test boss');
await mkdir(dir,{recursive:true});
const errors=[];
await withCreaturePreview(async ({browser,server}) => {
  for (const [width,height] of [[844,390],[568,320]]) {
    const touch=width!==960;
    if (!touch && process.argv.includes("--phone")) continue;
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch});
    const subject=process.env.DOT_MATERIAL_SUBJECT??'moon_water_demon';
    const requests=await installAtlasProbe(page,subject,expected.includes(subject),broken,kinds);
    await observeCreaturePage(page, errors, broken);
    await page.goto(server.resolvedUrls.local[0]+(process.env.DOT_MATERIAL_LOW==='1'?'?quality=low':''));
    await page.waitForSelector('body[data-ready="1"]');
    if(process.env.DOT_MATERIAL_LOW==='1')assert.equal(await page.evaluate(()=>window.__pixelIsekai.game.lowDetail),true);
    const cdp=touch?await page.context().newCDPSession(page):null;
    const wait=fn=>page.waitForFunction(fn,null,{timeout:4500});
    for(const [id,dmg,life] of [['slime_king',11,84],['stone_guardian',15,148],['moon_water_demon',13,124]]) {
      if(!kinds.includes(id))continue;
      for (const avoid of [false,true]) {
        const start=await page.evaluate(({id,night})=>{
          const g=window.__pixelIsekai.game;
          g.debugNewGame(2,true);g.debugPlay();g.debugGiveWeapon('apprentice_sword');g.fadeIn=0;
          g.debugSetDayHour(1,night?22:11);
          const bosses=g.monsters.filter(m=>m.fieldBoss===id);
          if(bosses.length!==1) throw Error('Spawn count '+id+': '+bosses.length);
          const m=window.field=bosses[0];
          const sheet=g.assets.sprites[id];
          const skins=Object.getOwnPropertySymbols(g.assets.sprites).map(s=>g.assets.sprites[s]).find(k=>k?.slime);
          const rig=skins?.[id];
          if (!sheet || sheet.naturalWidth!==1152 || sheet.naturalHeight!==384 ||
            !sheet.src.endsWith('/monsters/'+id+'.png')) throw Error('Missing atlas '+id);
          const vertical=id==='stone_guardian';
          const direction=[1,-1].find(d=>Array.from({length:vertical?33:52},(_,i)=>i)
            .every(i=>!g.world.circleBlocked(m.x+(vertical?0:i*d),m.y+(vertical?i*d:0),5)));
          if(!direction)throw Error('No horizontal lane at '+m.x+','+m.y);
          g.debugWarp((m.x+(vertical?0:24*direction)-8)/16,(m.y+(vertical?32*direction:0)-8)/16);
          return {life:m.hp,hero:g.player.hp,direction,name:m.name,anchor:[m.x,m.y],rig:rig?.kind??null,source:rig?.image.src??null,normalSkin:skins?.slime?.kind??null};
        },{id,night:process.env.DOT_MATERIAL_NIGHT==='1'});
        console.log(width,id,avoid,start);
        assert.equal(start.life,life);
        assert.equal(start.rig,expected.includes(id)&&id!==broken?id:null);
        assert.equal(start.normalSkin,'slime');
        if(start.rig)assert.ok(start.source.includes('/rigs/'+id+'-'));
        await wait(()=>window.field.castT>0);
        if (!avoid) await page.screenshot({path:dir+'/'+width+'-'+id+'-cast.png'});
        else {
          const sign=start.direction*(id==='stone_guardian'?-1:1);
          const vertical=id==='stone_guardian';
          const key=vertical?(sign===1?'s':'w'):(sign===1?'d':'a');
          if (touch) {
            const b=await page.locator('#joystick').boundingBox();
            const x=b.x+b.width/2,y=b.y+b.height/2;
            await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
            await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+(vertical?0:sign*b.width/2),y:y+(vertical?sign*b.height/2:0)}]});
          } else await page.keyboard.down(key);
          try {
            await wait(()=>{
              const p=window.__pixelIsekai.game.player,m=window.field;
              const d=Math.hypot(p.x-m.x,p.y-m.y);
              return m.fieldBoss==='stone_guardian'?d<13:d>45;
            });
          } finally {
            if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
            else await page.keyboard.up(key);
          }
        }
        await wait(()=>window.field.attackT>0.1);
        assert.equal(await page.evaluate(()=>window.__pixelIsekai.game.player.hp),start.hero);
        await wait(()=>window.field.attackCd>0.8 && !window.field.attackT);
        const result=await page.evaluate(()=>{
          const g=window.__pixelIsekai.game,m=window.field;
          return {hp:g.player.hp,anchor:[m.x,m.y],at:[g.player.x,g.player.y],
            snapshot:g.sceneSnapshot().actors.find(a=>a.fieldBoss===m.fieldBoss)?.fieldBoss,creature:g.sceneSnapshot().actors.find(a=>a.fieldBoss===m.fieldBoss)?.creature};
        });
        console.log('rest',result);
        assert.equal(result.snapshot,id);
        assert.deepEqual(result.anchor,start.anchor);
        assert.equal(result.hp,start.hero-(avoid?0:dmg));
        assert.equal(result.creature,id);
        await page.screenshot({path:dir+'/'+width+'-'+id+'-'+(avoid?'evade':'stand')+'.png'});
        results.push({width,id,avoid,start,result,materialRequests:requests(id)});
      }
    }
    if(process.env.DOT_QUALITY_ATLAS)assert.ok(requests()>0);
    await cdp?.detach();
    await page.close();
  }
});
assert.deepEqual(errors, []);
assert.equal(results.length, kinds.length * 4);
await writeFile(dir+'/receipt.json',JSON.stringify({results,errors},null,2)+'\n');
