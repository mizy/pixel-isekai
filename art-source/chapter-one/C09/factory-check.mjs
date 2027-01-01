import {createRequire} from 'node:module';import {spawn} from 'node:child_process';import {createHash} from 'node:crypto';import fs from 'node:fs';import path from 'node:path';
const require=createRequire(path.resolve('package.json')),{chromium}=require('playwright-core'),root='art-source/chapter-one/C09',server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{env:{...process.env,STUDIO_PORT:'5272'},stdio:['ignore','pipe','pipe']}),rows=[];
const hash=x=>createHash('sha256').update(x).digest('hex');
try{
 await new Promise((ok,no)=>{server.stdout.on('data',s=>{if(String(s).includes('127.0.0.1:5272'))ok()});server.on('error',no);setTimeout(()=>no(Error('server timeout')),15000).unref()});
 const b=await chromium.launch({headless:true,executablePath:process.env.DOT_CHROME,args:['--no-sandbox']});
 try{for(const [w,h] of [[844,390],[568,320]]){
 const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:1}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('response',x=>{if(x.status()>=400)errors.push(x.url())});
 await p.goto('http://127.0.0.1:5272/quest#candidate/C09/quest/mira_old_order/mira-old-order-v1');await p.waitForSelector('#quest-step');
 const stage=p.locator('#quest-step'),event=p.locator('#event'),execute=p.getByRole('button',{name:'执行',exact:true}),reset=p.getByRole('button',{name:'复位',exact:true}),condition=p.getByLabel('前置');
 const step=async(e,s)=>{await event.selectOption(e);await execute.click();await p.waitForTimeout(70);if(await stage.inputValue()!==s)throw Error(e+' expected '+s+' got '+await stage.inputValue())};
 const shot=async n=>{await p.locator('#big').evaluate(el=>window.scrollBy(0,el.getBoundingClientRect().top-5));await p.screenshot({path:path.join(root,'factory-'+n+'-'+w+'x'+h+'.png')})};
 const hashes=[];const frame=async()=>hashes.push(hash(await p.locator('#big').evaluate(c=>c.toDataURL())));
 await shot('offer');await condition.selectOption('1');await step('accept','offer');await shot('denied');await condition.selectOption('0');
 await reset.click();await step('accept','inspect');await frame();await shot('inspect');
 if(await event.locator('option').evaluateAll(a=>a.some(x=>['report','unmatched','player_died'].includes(x.value))))throw Error('unverified event exposed');
 await condition.selectOption('1');await step('inspect_target','inspect');await shot('unverified');await condition.selectOption('0');
 await step('inspect_target','report_ready');await frame();await shot('report');
 if(await event.locator('option').evaluateAll(a=>a.some(x=>x.value==='inspect_target')))throw Error('duplicate observation remains');
 await step('report','returned');await frame();if(await event.locator('option').evaluateAll(a=>a.some(x=>x.value==='report')))throw Error('duplicate report remains');
 await step('revisit','closed');await frame();if(!await event.isDisabled())throw Error('completed event enabled');await shot('complete');
 await reset.click();if(await stage.inputValue()!=='offer')throw Error('reset failed');if(errors.length)throw Error(JSON.stringify(errors));
 rows.push({w,h,states:5,hashes,distinct:new Set(hashes).size,preconditionDenied:true,repeatHidden:true,completedDisabled:true,reset:true,errors});
 console.log(w,h,'PASS');await p.close();
 }}finally{await b.close()}
}finally{server.kill();fs.writeFileSync(path.join(root,'factory-check.json'),JSON.stringify(rows,null,2)+'\n')}
