import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
const require=createRequire(path.resolve('package.json'));
const {chromium}=require('playwright-core');
const server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{env:{...process.env,STUDIO_PORT:'5249'},stdio:['ignore','pipe','pipe']});
const data={actor:[],portrait:[]};
const dirs=['down','se','right','ne','up','nw','left','sw'];
const candidateCoat='candidate/A7-A8/dress/silver-coat/silver-mane-cut-v1',candidatePants='candidate/A7-A8/dress/silver-trousers/silver-mane-cut-v1';
const combos=[
 ['both',candidateCoat,'银鬃裤',candidatePants],['coatBase',candidateCoat,null,null],['basePants',candidatePants,null,null],['coatEmber',candidateCoat,'星火裤',null],['emberPants',candidatePants,'星火衣',null]
];
const sha=x=>createHash('sha256').update(x).digest('hex');
async function setup(page,url,errors){
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
 await page.goto('http://127.0.0.1:5249/'+url);await page.waitForSelector('#direction',{timeout:20000});await page.waitForFunction(()=>document.querySelector('#direction')?.dataset.views.split(',').length===8);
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
 await new Promise((resolve,reject)=>{server.stdout.on('data',s=>{if(String(s).includes('127.0.0.1:5249'))resolve()});server.on('error',reject);setTimeout(()=>reject(Error('server timeout')),15000).unref()});
 const browser=await chromium.launch({headless:true,executablePath:process.env.DOT_CHROME,args:['--no-sandbox']});
 try{
 for(const [w,h] of [[844,390],[568,320]])for(const actor of ["farmer","child"]){
  const page=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:1}),errors=[];
  await setup(page,'actor#candidate/D14-D15/actor/'+(actor==='farmer'?'farmer':'town_child')+'/'+actor+'-role-v1-eight',errors);
  const actions=[];
  for(const [action,t] of (actor==='farmer'?[['idle',250],['walk',286],['talk',400],['hoe_soil',500],['harvest_crop',452],['work_cancel',421]]:[['idle',250],['walk',286],['talk',400],['run_play',286],['ball_bounce',484],['play_cancel',421]])){
   await page.locator('#clip').selectOption(action);await page.waitForTimeout(60);
   const r=await check(page,t);if(!r.eight||!r.changed)throw Error('actor direction invariant '+JSON.stringify({action,r}));
   actions.push({action,...r});
   await shot(page,path.resolve('art-source/chapter-one/D14-D15/factory-'+actor+'-'+action+'-'+w+'x'+h+'.png'));
   if(action===(actor==='farmer'?'hoe_soil':'ball_bounce')){await page.locator('#direction').selectOption('right');await seek(page,t);await shot(page,path.resolve('art-source/chapter-one/D14-D15/factory-'+actor+'-contact-single-'+w+'x'+h+'.png'));}
  }
  if(errors.length)throw Error(JSON.stringify(errors));data.actor.push({w,h,actor,actions,errors});console.log('actor',actor,w,'PASS');
  const target=actor==='farmer'?'farmer':'town_child';
  const response=page.waitForResponse(r=>r.url().endsWith('/candidate/D14-D15/source/'+actor+'-portrait.png')&&r.status()===200);
  await page.goto('http://127.0.0.1:5249/actor#candidate/D14-D15/actor/'+target+'/'+actor+'-portrait-v1');await response;await page.waitForTimeout(250);
  const portrait=await frame(page);if(errors.length)throw Error(JSON.stringify(errors));await shot(page,path.resolve('art-source/chapter-one/D14-D15/factory-'+actor+'-portrait-'+w+'x'+h+'.png'));data.portrait.push({w,h,actor,hash:portrait,errors});
  await page.close()
 }
 }finally{await browser.close()}
}finally{server.kill();fs.writeFileSync('art-source/chapter-one/D14-D15/factory-check.json',JSON.stringify(data,null,2)+'\n')}
