import {createRequire} from 'node:module';import {spawn} from 'node:child_process';import {createHash} from 'node:crypto';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
const require=createRequire(path.resolve('package.json')),{chromium}=require('playwright-core'),root='art-source/chapter-one/D19',server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{env:{...process.env,STUDIO_PORT:'5265'},stdio:['ignore','pipe','pipe']}),data=[],dirs=['down','se','right','ne','up','nw','left','sw'],sha=x=>createHash('sha256').update(x).digest('hex');
try{await new Promise((ok,no)=>{server.stdout.on('data',x=>{if(String(x).includes('127.0.0.1:5265'))ok()});server.on('error',no);setTimeout(()=>no(Error('server timeout')),25000).unref()});
const b=await chromium.launch({headless:true,executablePath:process.env.DOT_CHROME,args:['--no-sandbox','--mute-audio']});try{
for(const [w,h] of [[844,390],[568,320]]){const p=await b.newPage({viewport:{width:w,height:h}}),errors=[];p.setDefaultTimeout(45000);p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
const ready=async (page,run)=>{await p.goto('http://127.0.0.1:5265/'+page+'#'+run);await p.waitForFunction(r=>document.querySelector('#big')?.dataset.ready===r,run)};
const seek=async v=>{await p.locator('#seek').evaluate((e,x)=>{e.value=x;e.dispatchEvent(new Event('input',{bubbles:true}))},v);await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))},hash=async()=>sha(await p.locator('#big').evaluate(c=>c.toDataURL())),shot=async n=>{await p.locator('#big').evaluate(e=>window.scrollBy(0,e.getBoundingClientRect().top-5));await p.screenshot({path:path.join(root,'factory-'+n+'-'+w+'x'+h+'.png')})};
const run='candidate/D19/actor/forest_hunter/hunter-role-v1-eight';await ready('actor',run);assert.equal(await p.locator('#direction option').count(),9);const checks=[];
for(const [name,t] of [["idle", 250], ["walk", 350], ["talk", 400], ["crouch_watch", 440], ["track_step", 350], ["inspect_track", 650], ["track_cancel", 380]]){await p.locator('#clip').selectOption(name);const rows=[];
for(const d of dirs){await p.locator('#direction').selectOption(d);await seek(0);const a=await hash();await seek(t);const b=await hash();assert.notEqual(a,b,name+' '+d);rows.push({dir:d,hash:b,changed:true})}
assert.equal(new Set(rows.map(r=>r.hash)).size,8);
await p.locator('#direction').selectOption('');await seek(t);await shot(name+'-eight');await p.locator('#direction').selectOption('ne');await seek(t);await shot(name+'-ne');checks.push({name,rows});
}
await ready('actor','candidate/D19/actor/forest_hunter/hunter-portrait-v1');await shot('portrait');const portraitHash=await hash();
assert.deepEqual(errors,[]);data.push({w,h,run,checks,portraitHash,errors});console.log(w,h,'PASS');await p.close();
}
}finally{await b.close()}}finally{server.kill();fs.writeFileSync(path.join(root,'factory-check.json'),JSON.stringify(data,null,2)+'\n')}
