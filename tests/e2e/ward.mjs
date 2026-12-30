import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { pounceTrial } from '../../scripts/balance/ward.mjs';

const dir = '.verify/balance';
await mkdir(dir,{recursive:true});
const server = await preview({preview:{host:'127.0.0.1',port:0}});
const browser = await chromium.launch({channel:'chrome'});
const errors = [], rows = [];
try {
  for (const [width,height] of [[568,320],[844,390],[960,540]]) {
    const page = await browser.newPage({viewport:{width,height},hasTouch:width!==960,isMobile:width!==960});
    page.on('pageerror', e=>errors.push(e.message));
    page.on('console', m=>{if(m.type()==='error')errors.push(m.text());});
    page.on('requestfailed', r=>errors.push(r.url()));
    page.on('response', r=>{if(r.status()>=400)errors.push(r.url());});
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    for (const [level,ward] of [[1,0],[2,0],[2,1],[3,2],[8,0],[8,1],[8,2],[8,3],[99,2]]) {
      for (const dodge of [0,1,2]) {
        const got = await page.evaluate(({level,ward,dodge})=>{
          const g = window.__pixelIsekai.game;
          g.debugNewGame(2,true);
          g.debugPlay();
          g.debugSetDayHour(1,11);
          g.progression.restore({...g.progression.read(),level,practice:{from:level,encounters:0,recent:[]},skills:{...g.skills,ward}});
          g.vitals.restore(level,false,9999,0);
          const king = g.monsters.find(m=>m.wolfKing);
          g.debugWarp((king.x-8)/16-2,(king.y-8)/16);
          const p=g.player, start=p.hp, locks=[], damage=[];
          for (let frame=0;frame<200;frame++) {
            const cast=king.castT,hp=p.hp;
            g.tickPlayerTimers(1/60);
            g.updateMonsters(1/60);
            if (!cast && king.castT) {
              locks.push(frame);
              if (dodge>=locks.length) g.motion.displace(g.activeCollision(),0,locks.length===1?21:-21);
            }
            if (hp!==p.hp) damage.push([frame,hp-p.hp]);
            if (king.attackCd>0 && !king.attackT && !king.castT && locks.length) {
              return {level:p.level,ward:g.skills.ward,locks,damage,rest:frame,cd:king.attackCd,loss:start-p.hp};
            }
          }
          throw Error('No cooldown');
        },{level,ward,dodge});
        const ref=pounceTrial(level,ward,dodge);
        const damage=ref.impacts.filter(i=>i.loss).map(i=>[i.frame,i.loss]);
        assert.deepEqual(got,{level,ward,locks:ref.locks,damage,rest:ref.rest,cd:ref.cd,loss:damage.reduce((n,i)=>n+i[1],0)});
        rows.push({width,dodge,...got});
      }
    }
    console.log(width,rows.length,'verified');
    await page.close();
  }
  assert.deepEqual(errors,[]);
  await writeFile(dir+'/ward-chrome.json',JSON.stringify({rows,errors},null,2)+'\n');
} finally {
  await browser.close();
  await server.close();
}
