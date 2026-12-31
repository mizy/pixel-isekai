import assert from 'node:assert/strict';
import fs from 'node:fs';import {resolve,join} from 'node:path';
import {chromium} from 'playwright-core';import {preview} from 'vite';import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
const out=resolve(process.argv[2]);fs.mkdirSync(out,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({executablePath:process.env.DOT_CHROME,args:['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--enable-features=Vulkan','--use-vulkan=swiftshader']});
const rows=[],errors=[];
try{
 for(const [width,height] of [[844,390],[568,320]]){
  const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
  p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:90000});assert.equal(await p.locator('body').getAttribute('data-renderer'),'webgpu');
  const state=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,b=g.player;return {x:b.x,y:b.y,mode:g.mode,area:g.activeSceneId(),prompt:g.valleyStoryPrompt(),stage:g.quest.stage,choice:g.quest.valleyChoice??null,bridge:g.valley?.data.query.bridgeRestored,items:{...g.items},blocked:g.valley?.data.query.circleBlocked(b.x,b.y,6)};});
  const setup=async({tx,tz,bridge,choice})=>p.evaluate(({tx,tz,bridge,choice})=>{const g=window.__pixelIsekai.game,s=g.debugDefaultSave(0);s.prologueSeen=true;s.prologueMode='skipped';s.quest={...s.quest,stage:10,portalUsed:true,...(choice?{valleyChoice:choice}:{})};s.flags={...s.flags,rewriteUnlocked:true,bossDefeated:true,firstPageFinalized:true,endingSeen:true,epilogue:true};s.player={...s.player,level:8,hp:150,mp:65};s.pages=bridge?['valley_bridge']:[];s.region={id:'faded-valley',x:tx*16+8,y:tz*16+8};s.items={...s.items,coin:20,ink:0};return{imported:g.debugImportSave(JSON.stringify(s),0),loaded:g.debugLoadSlot(0)};},{tx,tz,bridge,choice});
  const interact=async()=>{const b=await p.locator('[data-act="interact"]').boundingBox();assert.ok(b);await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);await p.waitForTimeout(220);};
  const dialog=()=>p.evaluate(()=>{const d=window.__pixelIsekai.game.dialogue;return d?{lines:d.lines.map(l=>l.text),index:d.index,charT:d.charT}:null;});
  const next=async()=>{await tapPanel(p,await p.locator('#game-canvas-webgpu').boundingBox(),240,213);await p.waitForTimeout(180);};
  async function reveal(index){let d;for(let n=0;n<20;n++){d=await dialog();assert.ok(d);if(d.index===index&&d.charT*36>=d.lines[index].length)return d;if(d.index>index)throw Error('skipped intended line');await next();}throw Error('not revealed');}
  async function finish(){for(let i=0;i<26&&(await state()).mode==='dialogue';i++)await next();assert.equal((await state()).mode,'play');}
  const cases=width===844?[
   {label:'clue-unrepaired',tx:19,tz:63,bridge:false,choice:null,kind:'clue',match:/破损木板纹朝北.*免费补绘.*圆石纹指向南石道.*没有墨/},
   {label:'bridge-east-restored',tx:53,tz:49,bridge:true,choice:null,kind:'bridge'},
   {label:'ferry-lamp',tx:78,tz:33,bridge:false,choice:'lamp',kind:'ferry',match:/灯亮了.*从渡口往南偏东走.*断剑.*返镇则循石路往西/},
  ]:[
   {label:'clue-restored',tx:19,tz:63,bridge:true,choice:null,kind:'clue',match:/连起来的木板纹朝北.*北桥已经补绘.*直接通行.*圆石纹指向南石道/},
   {label:'bridge-west-restored',tx:42,tz:49,bridge:true,choice:null,kind:'bridge'},
   {label:'ferry-memory',tx:78,tz:33,bridge:true,choice:'memory',kind:'ferry',match:/小时候的我自己.*从渡口往南偏东走.*断剑.*返镇则循石路往西/},
  ];
  for(const c of cases){
   const z=await setup(c);assert.ok(z.imported&&z.loaded);await p.waitForTimeout(450);
   const before=await state();assert.equal(before.area,'faded-valley');assert.equal(before.bridge,c.bridge);assert.equal(before.choice,c.choice);assert.equal(before.items.ink,0);assert.equal(before.blocked,false);
   let lines=null;
   if(c.kind==='bridge'){assert.match(before.prompt??'',/北桥已补绘 · 可通行/);await interact();await p.waitForTimeout(350);await p.screenshot({path:join(out,width+'-'+c.label+'.png'),timeout:120000});}
   else{assert.match(before.prompt??'',c.kind==='clue'?/阅读雨洗残稿/:/与摆渡人重逢/);await interact();assert.equal((await state()).mode,'dialogue');lines=(await dialog()).lines;assert.match(lines.join(''),c.match);
    const idx=c.kind==='clue'?1:2;await reveal(idx);await p.screenshot({path:join(out,width+'-'+c.label+'.png'),timeout:120000});
    await finish();
   }
   const after=await state();assert.equal(after.mode,'play');assert.equal(after.choice,before.choice);assert.equal(after.bridge,before.bridge);assert.equal(after.stage,before.stage);assert.deepEqual(after.items,before.items);
   rows.push({width,height,label:c.label,before,lines,after});fs.writeFileSync(join(out,'progress.json'),JSON.stringify({rows,errors},null,2));console.log('actual valley guidance',width,c.label,before.prompt);
  }
  await p.close();
 }
 assert.equal(rows.length,6);assert.deepEqual(errors,[]);console.log('DOT_VALLEY_CURRENT_GUIDANCE_PASS',rows.length);
}finally{fs.writeFileSync(join(out,'receipt.json'),JSON.stringify({scope:'six independent controlled original legal current scene positions, actual touch dialogue or restored bridge inspection, zero ink and no actual full routes or new choice',rows,errors},null,2));await browser.close();await server.close();}
