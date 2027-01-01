import {createRequire} from 'node:module';import {spawn} from 'node:child_process';import {createHash} from 'node:crypto';import fs from 'node:fs';import path from 'node:path';const require=createRequire(path.resolve('package.json')),{chromium}=require('playwright-core'),root='art-source/chapter-one/E1-E2',server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{env:{...process.env,STUDIO_PORT:'5251'},stdio:['ignore','pipe','pipe']}),rows=[];
const sha=x=>createHash('sha256').update(x).digest('hex');
try{await new Promise((ok,no)=>{server.stdout.on('data',x=>{if(String(x).includes('127.0.0.1:5251'))ok()});server.on('error',no);setTimeout(()=>no(Error('server timeout')),25000).unref()});const b=await chromium.launch({headless:true,executablePath:process.env.DOT_CHROME,args:['--no-sandbox']});try{
for(const [w,h] of [[844,390],[568,320]]){
 const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:1}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 const ready=async run=>{await p.goto('http://127.0.0.1:5251/scene#'+run,{timeout:45000});await p.waitForFunction(r=>document.querySelector('#big')?.dataset.ready===r,run,{timeout:45000})};
 const image=async()=>sha(await p.locator('#big').evaluate(c=>c.toDataURL())),shot=async n=>{await p.locator('#big').evaluate(e=>window.scrollBy(0,e.getBoundingClientRect().top-4));await p.screenshot({path:path.join(root,'factory-'+n+'-'+w+'x'+h+'.png')})};
 await ready('scene-batch/783361e0790bb1c8/assets/kit-hall');await shot('original-kit-hall');
 const checks=[];for(const [name,run,clip,still] of [['hall','candidate/E1-E2/scene/town_banner/hall-banner-wind-v1','wind_breeze','wind_still'],['fountain','candidate/E1-E2/scene/town_fountain_water/original-fountain-flow-v1','water_flow','water_still']]){
  await ready(run);await p.locator('#direction').selectOption('down');await p.locator('#clip').selectOption(clip);
  const seek=async v=>{await p.locator('#seek').evaluate((e,x)=>{e.value=x;e.dispatchEvent(new Event('input',{bubbles:true}))},v);await p.waitForTimeout(90);return image()};
  const a=await seek(0),b1=await seek(190),c=await seek(530);if(new Set([a,b1,c]).size<2)throw Error('no visible motion '+name);await shot(name+'-motion');
  await p.locator('#clip').selectOption(still);const s1=await seek(0),s2=await seek(550);if(s1!==s2)throw Error('still drift '+name);await shot(name+'-still');checks.push({name,run,motionHashes:[a,b1,c],stillHashes:[s1,s2]})
 }
 if(errors.length)throw Error(JSON.stringify(errors));rows.push({w,h,checks,errors});console.log(w,h,'PASS');await p.close();
}
}finally{await b.close()}}finally{server.kill();fs.writeFileSync(path.join(root,'factory-check.json'),JSON.stringify(rows,null,2)+'\n')}
