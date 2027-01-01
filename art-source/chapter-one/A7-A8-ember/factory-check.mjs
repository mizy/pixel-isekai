import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
const require=createRequire(path.resolve('package.json'));
const {chromium}=require('playwright-core');
const server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{env:{...process.env,STUDIO_PORT:'5265'},stdio:['ignore','pipe','pipe']});
const data={dress:[],skill:[]};
const dirs=['down','se','right','ne','up','nw','left','sw'];
const candidateCoat='candidate/A7-A8-ember/dress/ember-coat/ember-cut-v1',candidatePants='candidate/A7-A8-ember/dress/ember-trousers/ember-cut-v1';
const combos=[
 ['both',candidateCoat,'星火裤',candidatePants],['coatBase',candidateCoat,null,null],['basePants',candidatePants,null,null],['coatEmber',candidateCoat,'银鬃裤',null],['emberPants',candidatePants,'银鬃衣',null]
];
const sha=x=>createHash('sha256').update(x).digest('hex');
async function setup(page,url,errors){
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
 await page.goto('http://127.0.0.1:5265/'+url);await page.waitForSelector('#direction',{timeout:20000});await page.waitForFunction(()=>document.querySelector('#direction')?.dataset.views.split(',').length===8);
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
 await new Promise((resolve,reject)=>{server.stdout.on('data',s=>{if(String(s).includes('127.0.0.1:5265'))resolve()});server.on('error',reject);setTimeout(()=>reject(Error('server timeout')),15000).unref()});
 const browser=await chromium.launch({headless:true,executablePath:process.env.DOT_CHROME,args:['--no-sandbox']});
 try{
 for(const [w,h] of [[844,390],[568,320]])for(const [mode,route,leaf,second] of combos){
  const page=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:1}),errors=[];
  await setup(page,'dress#'+route,errors);
  if(leaf){
   const button=page.locator('#library button').filter({hasText:leaf}).first();
   await button.click();await page.waitForFunction(()=>!!document.querySelector('#seek')&&!document.querySelector('#hint')?.textContent);await page.waitForTimeout(350);
   if(second){await page.locator('#groups').selectOption(second);await page.waitForTimeout(500); await page.waitForFunction(()=>!!document.querySelector('#seek')&&!document.querySelector('#hint')?.textContent,{timeout:30000}).catch(async e=>{console.log('FACTORY STATE',await page.locator('#hint').textContent(),await page.locator('#name').textContent(),await page.locator('#groups').evaluate(e=>Array.from(e.options).map(o=>[o.value,o.text])),errors);throw e});}
  }
  const name=await page.locator('#name').innerText();
  if(mode==='both'&&!(name.includes('星火衣')&&name.includes('星火裤')))throw Error('mix failed '+name);
  const actions=[];
  for(const [action,t] of [['idle',430],['run',420],['cut',450]]){
   await page.locator('#clip').selectOption(action);await page.waitForTimeout(100);
   const r=await check(page,t);actions.push({action,...r});
   if(!r.eight||!r.changed)throw Error('garment action invariant '+JSON.stringify({mode,action,r}));
   if(mode==='both'){
    if(action==='idle')await shot(page,path.resolve('art-source/chapter-one/A7-A8-ember/factory-'+w+'x'+h+'.png'));
    if(w===844&&action==='run')await shot(page,path.resolve('art-source/chapter-one/A7-A8-ember/factory-run-844x390.png'));
    if(w===568&&action==='cut')await shot(page,path.resolve('art-source/chapter-one/A7-A8-ember/factory-cut-568x320.png'));
   }
  }
  if(errors.length)throw Error(JSON.stringify(errors));data.dress.push({w,h,mode,name,actions,errors});console.log('dress',w,mode,'PASS',name);
  await page.close()
 }
 }finally{await browser.close()}
}finally{server.kill();fs.writeFileSync('art-source/chapter-one/A7-A8-ember/factory-check.json',JSON.stringify(data,null,2)+'\n')}
