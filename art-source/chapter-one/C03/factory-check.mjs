import {createRequire} from 'node:module';import {spawn} from 'node:child_process';import {createHash} from 'node:crypto';import fs from 'node:fs';import path from 'node:path';
const require=createRequire(path.resolve('package.json')),{chromium}=require('playwright-core'),root='art-source/chapter-one/C03',server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{env:{...process.env,STUDIO_PORT:'5248'},stdio:['ignore','pipe','pipe']}),rows=[];
const hash=x=>createHash('sha256').update(x).digest('hex');
try{
 await new Promise((ok,no)=>{server.stdout.on('data',s=>{if(String(s).includes('127.0.0.1:5248'))ok()});server.on('error',no);setTimeout(()=>no(Error('server timeout')),15000).unref()});
 const b=await chromium.launch({headless:true,executablePath:process.env.DOT_CHROME,args:['--no-sandbox']});
 try{for(const [w,h] of [[844,390],[568,320]]){
 const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:1}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('response',x=>{if(x.status()>=400)errors.push(x.url())});
 await p.goto('http://127.0.0.1:5248/quest#candidate/C03/quest/tavern_lost_item/rosa-lost-clasp-v1');await p.waitForSelector('#quest-step');
 const stage=p.locator('#quest-step'),event=p.locator('#event'),execute=p.getByRole('button',{name:'执行',exact:true}),reset=p.getByRole('button',{name:'复位',exact:true}),condition=p.getByLabel('前置');
 const step=async(e,s)=>{await event.selectOption(e);await execute.click();await p.waitForTimeout(70);if(await stage.inputValue()!==s)throw Error(e+' expected '+s+' got '+await stage.inputValue())};
 const shot=async n=>{await p.locator('#big').evaluate(el=>window.scrollBy(0,el.getBoundingClientRect().top-5));await p.screenshot({path:path.join(root,'factory-'+n+'-'+w+'x'+h+'.png')})};
 const hashes=[];const frame=async()=>hashes.push(hash(await p.locator('#big').evaluate(c=>c.toDataURL())));
 await shot('offer');await condition.selectOption('1');await step('accept','offer');await shot('denied');await condition.selectOption('0');
 for(const [i,order] of [['ask_pip','ask_tom'],['ask_tom','ask_pip']].entries()){
  await reset.click();await step('accept','ask_0');await frame();const first=order[0]==='ask_pip'?'ask_1':'ask_2';await step(order[0],first);await frame();
  if(await event.locator('option').evaluateAll((a,k)=>a.some(x=>x.value===k),order[0]))throw Error('repeat option remains');
  await step(order[1],'ask_3');await frame();if(i===0)await shot('locate');await step('inspect_pack','found');await frame();await step('return_clasp','returned');await frame();await step('revisit','closed');await frame();if(!await event.isDisabled())throw Error('completed event enabled');if(i===0)await shot('complete');
 }
 await reset.click();if(await stage.inputValue()!=='offer')throw Error('reset failed');if(errors.length)throw Error(JSON.stringify(errors));
 rows.push({w,h,orders:2,hashes,distinct:new Set(hashes).size,preconditionDenied:true,repeatHidden:true,completedDisabled:true,reset:true,errors});
 console.log(w,h,'PASS');await p.close();
 }}finally{await b.close()}
}finally{server.kill();fs.writeFileSync(path.join(root,'factory-check.json'),JSON.stringify(rows,null,2)+'\n')}
