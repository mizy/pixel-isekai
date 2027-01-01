import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
const require=createRequire(path.resolve('package.json'));
const {chromium}=require('playwright-core');
const server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{env:{...process.env,STUDIO_PORT:'5267'},stdio:['ignore','pipe','pipe']});
const only=process.env.SKILL_ONLY;const data=only?JSON.parse(fs.readFileSync('art-source/chapter-one/B04-B06/factory-check.json')):{skill:[]};if(only)data.skill=data.skill.filter(x=>x.id!==only);
const dirs=['down','se','right','ne','up','nw','left','sw'];
const sha=x=>createHash('sha256').update(x).digest('hex');
async function setup(page,url,errors){
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
 await page.goto('http://127.0.0.1:5267/'+url);await page.waitForSelector('#direction',{timeout:20000});await page.waitForFunction(()=>document.querySelector('#direction')?.dataset.views.split(',').length===8);
}
async function seek(page,val){await page.locator('#seek').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))},val);await page.waitForTimeout(70)}
const frame=async p=>sha(await p.locator('#big').evaluate(c=>c.toDataURL()));
async function check(page,val){
 const hash=[];
 for(const d of dirs){await page.locator('#direction').selectOption(d);await seek(page,0);const a=await frame(page);await seek(page,val);const b=await frame(page);hash.push({d,changed:a!==b,hash:b})}
 await page.locator('#direction').selectOption('');await seek(page,val);
 return {hash,eight:new Set(hash.map(x=>x.hash)).size===8,changed:hash.every(x=>x.changed)};
}
async function shot(page,file){await page.locator('#big').evaluate(e=>window.scrollBy(0,e.getBoundingClientRect().top-5));await page.screenshot({path:file})}
try{
 await new Promise((resolve,reject)=>{server.stdout.on('data',s=>{if(String(s).includes('127.0.0.1:5267'))resolve()});server.on('error',reject);setTimeout(()=>reject(Error('server timeout')),15000).unref()});
 const browser=await chromium.launch({headless:true,executablePath:process.env.DOT_CHROME,args:['--no-sandbox']});
 try{
 for(const [w,h] of [[844,390],[568,320]])for(const id of ["frost","starlight"].filter(x=>!only||x===only)){
  const page=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:1}),errors=[];
  await setup(page,'skill#candidate/B04-B06/skill/'+id+'/native-textured-v1',errors);
  const actions=[];
  for(const [action,t] of ([[id+'_hit',id==='frost'?280:200],[id+'_miss',id==='frost'?280:200],[id+'_cancel',id==='frost'?40:40]])){
   await page.locator('#clip').selectOption(action);await page.waitForTimeout(60);
   const r=await check(page,t);if(!r.eight||!r.changed)throw Error('actor direction invariant '+JSON.stringify({action,r}));
   actions.push({action,...r});
   await shot(page,path.resolve('art-source/chapter-one/B04-B06/factory-'+action+'-'+w+'x'+h+'.png'));
   if(action===id+'_hit'){await page.locator('#direction').selectOption('right');await seek(page,t);await shot(page,path.resolve('art-source/chapter-one/B04-B06/factory-'+id+'-single-'+w+'x'+h+'.png'));}
  }
  if(id==='starlight'){const durationEvidence={};await page.locator('#clip').selectOption('starlight_hit');await seek(page,Math.round(850/1280*1000));durationEvidence.block=await page.locator('#count').innerText();await shot(page,path.resolve('art-source/chapter-one/B04-B06/factory-starlight-block-'+w+'x'+h+'.png'));await page.locator('#clip').selectOption('starlight_miss');await seek(page,Math.round(5600/6160*1000));durationEvidence.held=await page.locator('#count').innerText();await shot(page,path.resolve('art-source/chapter-one/B04-B06/factory-starlight-held-'+w+'x'+h+'.png'));await seek(page,Math.round(6000/6160*1000));durationEvidence.end=await page.locator('#count').innerText();await shot(page,path.resolve('art-source/chapter-one/B04-B06/factory-starlight-ended-'+w+'x'+h+'.png'));actions.push({durationEvidence});}if(errors.length)throw Error(JSON.stringify(errors));data.skill.push({w,h,id,actions,errors});console.log(id,w,'PASS');
  await page.close()
 }
 }finally{await browser.close()}
}finally{server.kill();fs.writeFileSync('art-source/chapter-one/B04-B06/factory-check.json',JSON.stringify(data,null,2)+'\n')}
