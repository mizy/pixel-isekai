// Run against a local Pixel Studio. Only a fresh, isolated browser context is used.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';

const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||5219)+'/map';
const out='.verify/maps';
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
try {
  const page=await browser.newPage({viewport:{width:1360,height:880},hasTouch:true});
  const problems=[];
  page.on('pageerror',e=>problems.push(e.message));
  page.on('console',m=>{if(m.type()==='error')problems.push(m.text())});
  page.on('response',r=>{if(r.status()>=400)problems.push(r.status()+' '+r.url())});
  page.on('requestfailed',r=>problems.push(r.url()));
  await page.goto(url);
  const frame=page.frameLocator('iframe[title="第一章地图审核"]');
  const get=s=>frame.locator(s);
  const ready=id=>get('#map[data-ready="'+id+'"]').waitFor({timeout:30000});
  const snap=async name=>{
    await get('#map').evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
    await page.screenshot({path:out+'/review-'+name+'.png'});
  };
  await ready('current');
  assert.match(await get('#report').textContent(),/0 错误.*孤立 0 格/);
  await snap('town');
  await get('#home').click();
  await snap('region');
  await get('#search').fill('159,131');
  await get('#tree button').click();
  assert.match(await get('#coords').textContent(),/159 , 131/);
  for(const mode of ['overlay','pass','reach']){
    await get('[data-mode='+mode+']').click();
    assert.equal(await get('[data-mode='+mode+']').getAttribute('aria-pressed'),'true');
    await snap(mode);
  }
  await get('#map').tap();
  assert.match(await get('#inspect').textContent(),/起点 159,131/);
  await get('#home').click();
  await get('#version').selectOption('original');
  await ready('original');
  await snap('before');
  await get('#diff').click();
  assert.match(await get('#legend').textContent(),/变化格/);
  await snap('delta');
  await get('#diff').click();
  await get('[data-mode=scene]').click();
  const upload=p=>get('#file').setInputFiles({name:'candidate.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(p))});
  await upload({schema:-1});
  await get('#inspect').filter({hasText:'候选无效'}).waitFor();
  await ready('original');
  const candidate=JSON.parse(readFileSync('src/world/generation/chapter-one.json','utf8'));
  candidate.features.push({id:'wall-test',kind:'lane',radius:1,path:[[126,155],[130,155]]});
  await upload(candidate);
  await ready('candidate');
  await get('#report summary').click();
  await get('#report button').filter({hasText:'wall-test'}).click();
  assert.match(await get('#coords').textContent(),/128 , 155/);
  await snap('issue');
  await get('#version').selectOption('current');
  await ready('current');
  await get('#report summary').click();
  await get('#search').fill('东门');
  await get('#tree button').first().click();
  const zoom=await get('#zoom').textContent();
  await get('#plus').click();
  await snap('gate');
  assert.notEqual(await get('#zoom').textContent(),zoom);
  for(const [width,height] of [[844,390],[568,320]]){
    await page.setViewportSize({width,height});
    await get('[data-mode=overlay]').tap();
    await snap(width);
    const dims=await get('#map').evaluate(c=>[c.clientWidth,c.clientHeight,document.documentElement.scrollWidth-innerWidth]);
    console.log(width,dims);
    assert(dims[0]>300&&dims[1]>105&&dims[2]===0);
    assert(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1));
  }
  await page.setViewportSize({width:1360,height:880});
  await get('#archive').click();
  await page.locator('#library button').first().waitFor({timeout:20000});
  await page.goBack();
  await ready('current');
  console.log('Chrome',await get('#report').textContent());
  assert.deepEqual(problems,[]);
}finally{await browser.close()}
