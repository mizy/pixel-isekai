import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
const require=createRequire(path.resolve('package.json'));
const {chromium}=require('playwright-core');
const server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{env:{...process.env,STUDIO_PORT:'5269'},stdio:['ignore','pipe','pipe']});
const data={skill:[]};
const dirs=['down','se','right','ne','up','nw','left','sw'];
const sha=x=>createHash('sha256').update(x).digest('hex');
async function setup(page,url,errors){
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
 await page.goto('http://127.0.0.1:5269/'+url);await page.waitForSelector('#direction',{timeout:20000});await page.waitForFunction(()=>document.querySelector('#direction')?.dataset.views.split(',').length===8);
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
 await new Promise((resolve,reject)=>{server.stdout.on('data',s=>{if(String(s).includes('127.0.0.1:5269'))resolve()});server.on('error',reject);setTimeout(()=>reject(Error('server timeout')),15000).unref()});
 const browser=await chromium.launch({headless:true,executablePath:process.env.DOT_CHROME,args:['--no-sandbox']});
 try{
 for(const [w,h] of [[844,390],[568,320]])for(const id of ["stone","parry"]){
  const page=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:1}),errors=[];
  await setup(page,'skill#candidate/B05-B07/skill/'+id+'/native-textured-v1',errors);
  const actions=[];
  for(const [action,t] of (id==='stone'?[['stone_hit',360],['stone_miss',360],['stone_cancel',45]]:[['parry_hit',180],['parry_miss',150],['parry_cancel',45]])){
   await page.locator('#clip').selectOption(action);await page.waitForTimeout(60);
   const r=await check(page,t);if(!r.eight||!r.changed)throw Error('actor direction invariant '+JSON.stringify({action,r}));
   actions.push({action,...r});
   await shot(page,path.resolve('art-source/chapter-one/B05-B07/factory-'+action+'-'+w+'x'+h+'.png'));
   if(action===id+'_hit'){await page.locator('#direction').selectOption('right');await seek(page,t);await shot(page,path.resolve('art-source/chapter-one/B05-B07/factory-'+id+'-single-'+w+'x'+h+'.png'));}
  }
  if(errors.length)throw Error(JSON.stringify(errors));data.skill.push({w,h,id,actions,errors});console.log(id,w,'PASS');
  await page.close()
 }
 }finally{await browser.close()}
}finally{server.kill();fs.writeFileSync('art-source/chapter-one/B05-B07/factory-check.json',JSON.stringify(data,null,2)+'\n')}
