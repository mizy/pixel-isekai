// Natural wolf king encounter, native second lock and single corrupted-image recovery.
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { installAtlasProbe } from './creature-quality-probe.mjs';
import { observeCreaturePage, withCreaturePreview } from '../../scripts/verify/creature-preview.mjs';
const dir=process.argv[2]??'.verify/dot-creatures-263';
const native=process.argv.includes('--native'),broken=process.argv.includes('--broken'),results=[];
if(broken)assert.ok(native,'the wolf king fault requires a registered texture');
await mkdir(dir, { recursive: true });
const errors = [];
await withCreaturePreview(async ({browser,server}) => {
  for (const [width, height] of [
    [568, 320],
    [844, 390],
  ]) {
    const touch = width < 960;
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
    const requests=await installAtlasProbe(page,'wolf_king',native,broken&&'wolf_king');
    await observeCreaturePage(page, errors, broken && 'wolf_king');
    const loaded = Promise.all(['forest_wolf','wolf_king'].map(name =>
      page.waitForResponse(r => r.url().endsWith('/monsters/' + name + '.png') && r.ok())));
    await page.goto(server.resolvedUrls.local[0]+(process.env.DOT_MATERIAL_LOW==='1'?'?quality=low':''));
    await page.waitForSelector('body[data-ready="1"]');
    if(process.env.DOT_MATERIAL_LOW==='1')assert.equal(await page.evaluate(()=>window.__pixelIsekai.game.lowDetail),true);
    await loaded;
    const wait = (fn) => page.waitForFunction(fn, null, { timeout: 5000 });
    const cdp = touch ? await page.context().newCDPSession(page) : null;
    const send = (type, touchPoints=[]) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    const shot = tag => page.screenshot({path:dir+'/'+width+'-'+tag+'.png'});
    const read = () => page.evaluate(()=>{
      const g=window.__pixelIsekai.game,m=window.king;
      return {hp:g.player.hp,life:m.hp,x:m.x,y:m.y,target:[m.targetX,m.targetY],
        cd:m.attackCd,attack:m.attackT,cast:m.castT,second:m.secondPounce,hero:[g.player.x,g.player.y]};
    });
    async function dodge(down){
      const key=down?'s':'w';
      if(touch){
        const r=await page.locator('#joystick').boundingBox();
        const x=r.x+r.width/2,y=r.y+r.height/2;
        await send('touchStart',[{x,y}]);
        await send('touchMove',[{x,y:y+(down?1:-1)*r.height/2}]);
      }else await page.keyboard.down(key);
      await wait(()=>Math.abs(window.__pixelIsekai.game.player.y-window.king.targetY)>17);
      if(touch)await send('touchEnd');else await page.keyboard.up(key);
    }
    for(const avoid of [false,true]){
      const pos=await page.evaluate(night=>{
        const g=window.__pixelIsekai.game;
        g.debugNewGame(2,true);g.debugPlay();g.debugGiveWeapon('apprentice_sword');g.debugGiveWeapon('iron_sword');
        g.fadeIn=0;g.debugSetDayHour(1,night?22:11);
        const m=window.king=g.monsters.find(m=>m.wolfKing);
        g.debugWarp((m.x-8)/16-2,(m.y-8)/16);
        return [m.x,m.y,m.hp,m.name];
      },process.env.DOT_MATERIAL_NIGHT==='1');
      const rendered=await page.evaluate(()=>{
        const g=window.__pixelIsekai.game;
        const {forest_wolf,wolf_king}=g.assets.sprites;
        const wolves=g.sceneSnapshot().actors.filter(a=>a.type==='forest_wolf');
        const skin=Object.getOwnPropertySymbols(g.assets.sprites).map(s=>g.assets.sprites[s]).find(x=>x?.forest_wolf);
        const kingSkin=skin?.wolf_king,normalSkin=skin?.forest_wolf;
        return {renderer:document.body.dataset.renderer,unique:forest_wolf!==wolf_king,
          size:[wolf_king.naturalWidth,wolf_king.naturalHeight],skin:kingSkin?.kind??null,normalSkin:normalSkin?.kind??null,
          source:kingSkin?.image.src??null,clips:kingSkin?.rig.clips.map(c=>c.id)??[],creature:wolves.find(a=>a.wolfKing)?.creature,kings:wolves.filter(a=>a.wolfKing).map(a=>a.id),
          ordinary:wolves.filter(a=>!a.wolfKing).length,id:'monster:'+g.monsterId(window.king)};
      });
      assert.ok(rendered.unique && rendered.ordinary>=2);
      assert.deepEqual(rendered.size,[1152,384]);
      assert.deepEqual(rendered.kings,[rendered.id]);
        assert.equal(rendered.creature,'wolf_king');assert.equal(rendered.normalSkin,'forest_wolf');
      assert.equal(rendered.skin,native&&!broken?'wolf_king':null);
      if(rendered.skin){assert.ok(rendered.clips.includes('second_windup')&&rendered.clips.includes('second_attack'));assert.match(rendered.source,/wolf_king-/);}
      console.log(width,pos,rendered.renderer,rendered.kings);
      await wait(()=>window.king.castT>0);
      const first=await read();
      assert.equal(first.hp,60);
      if(avoid)await dodge(true);else await shot('first');
      await wait(()=>window.king.attackT>0.1);
      assert.equal((await read()).hp,60);
      await wait(()=>window.king.secondPounce && window.king.castT>0);
      const second=await read();
      console.log('second',second);
      assert.equal(second.hp,avoid?60:44);
      assert.ok(Math.hypot(second.x-first.target[0],second.y-first.target[1])<0.1);
      if(avoid){
        assert.ok(second.target[1]-first.target[1]>14);
        await dodge(false);
      }else await shot('second');
      await wait(()=>window.king.attackT>0.1);
      assert.equal((await read()).hp,second.hp);
      await wait(()=>window.king.attackCd>1.35);
      const counter=await read();
      if(avoid)await shot('counter');else if(process.env.DOT_MATERIAL_REVIEW==='1')await shot('counter-stand');
      console.log('counter',counter);
      assert.equal(counter.hp,avoid?60:28);
      assert.ok(Math.hypot(counter.x-second.target[0],counter.y-second.target[1])<0.1);
      results.push({width,avoid,rendered,first,second,counter,materialRequests:requests()});
    }
    if(process.env.DOT_QUALITY_ATLAS)assert.ok(requests()>0);
    await cdp?.detach();
    await page.close();
  }
});
assert.deepEqual(errors, []);
assert.equal(results.length, 4);
await writeFile(dir+'/receipt.json',JSON.stringify({results,errors},null,2)+'\n');
