import fs from 'node:fs';import path from 'node:path';import {spawn} from 'node:child_process';import {chromium} from 'playwright-core';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
const main=process.argv[2],aug=process.argv[3],snap=process.argv[4],root=path.resolve('art-source/chapter-one/A-male-headwear-v2'),port=5290,quick=process.argv.includes('--quick');
const sha=x=>createHash('sha256').update(x).digest('hex'),inputs=['tools/workbench/live/wardrobe.js','tools/workbench/live/wardrobe-sources.js','tools/workbench/live/wardrobe-workspace.js','src/assets/loading/assembly.ts','src/animation/skeletal/assembly.ts'];
const painter=Object.fromEntries(inputs.map(x=>[x,sha(fs.readFileSync(path.join(main,x)))]));
for(const name of ['town-kit.json','town-kit.webp','cast.json','male-base.json','female-base.json'])assert.equal(sha(fs.readFileSync(main+'/public/assets/actors/'+name)),sha(fs.readFileSync(snap+'/'+name)),name+' main source changed before isolated run');
const server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{cwd:main,env:{...process.env,STUDIO_PORT:String(port)},stdio:['ignore','pipe','pipe']});let browser;
const dirs=['down','se','right','ne','up','nw','left','sw'],actions=['idle','run','cut0','cast'],hats=['starfall-mage','ridgeguard-helm','wayfarer-turban','artificer-goggles'],styles=['navy','bob'],result={scope:'actual current main unified shared assembly kit, two isolated candidate requests, no shared file edits or formal registration',painter,checks:[],samples:[],workbench:[]},frames={};
try{
 await new Promise((resolve,reject)=>{server.stdout.on('data',x=>{if(String(x).includes('127.0.0.1:'+port))resolve()});server.on('exit',code=>reject(Error('server exited '+code)));server.on('error',reject);server.stderr.on('data',x=>console.log(String(x).slice(0,180)));setTimeout(()=>reject(Error('server timeout')),30000).unref()});
 browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
 for(const [body,actor] of [['male','roland'],['female','mira']]){
  const p=await browser.newPage({viewport:{width:1300,height:930}}),errs=[],intercepts=[];
  p.on('pageerror',e=>{errs.push(e.message);console.log('page error',e.message)});p.on('response',r=>{if(r.status()>=400)errs.push(r.url()+':'+r.status())});
  await p.route('**/assets/actors/town-kit.json',async route=>{intercepts.push('kit');await route.fulfill({status:200,contentType:'application/json',body:fs.readFileSync(aug+'/town-kit.json')})});
  await p.route('**/assets/actors/town-kit.webp',async route=>{intercepts.push('atlas');await route.fulfill({status:200,contentType:'image/png',body:fs.readFileSync(aug+'/town-kit.png')})});
  await p.goto('http://127.0.0.1:'+port+'/actor#actor-'+actor);
  await p.waitForFunction(()=>document.querySelectorAll('.forgeUI .part[data-slot=hat]').length>=4,{},{timeout:90000});
  assert(intercepts.includes('kit')&&intercepts.includes('atlas'),intercepts);
  // Actual workspace part catalogue; same normal click behavior for users.
  const clickPart=async(slot,id)=>{
   const btn=p.locator('.forgeUI .part[data-slot="'+slot+'"][data-id="'+id+'"]');await btn.click();await p.waitForFunction(([s,v])=>document.querySelector('#wardrobe-'+s)?.value===v,[slot,id]);
  };
  await p.locator('.forgeUI .part[data-slot="hat"][data-id="starfall-mage"]').click();
  await p.waitForFunction(()=>document.querySelector('#wardrobe-hat')?.value==='starfall-mage');
  assert.equal(await p.locator('.forgeUI .part[data-slot="hat"][data-id="starfall-mage"]').getAttribute('aria-pressed'),'true');
  // Several native slots in advanced controls are hidden by the new workspace.
  // Open the actual two nested UI details rather than patch shared UI.
  const top=p.getByText('骨点、逐帧与部件管理',{exact:true});if(await top.count())await top.click();
  const adv=p.getByText('分槽选择与搭配管理',{exact:true});if(await adv.count())await adv.click();
  // UI entry exposes both the selector and visible candidate tiles, set via normal input.
  const setField=async(slot,v)=>{const sel=p.locator('#wardrobe-'+slot);await sel.evaluate((e,value)=>{if(![...e.options].some(o=>o.value===value))throw Error('missing slot choice '+value);e.value=value;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))},v)};
  await p.locator('#pause').click();
  // Select repeatable source costume independent of hat. The shared kit chooses
  // actual actor's existing outfit, only change hair+hat and never overwrite casts.
  await p.locator('#wardrobe').evaluate(e=>{e.value='look';e.dispatchEvent(new Event('input',{bubbles:true}))});
  const cv=p.locator('#big');const seek=async n=>{await p.locator('#seek').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))},n);await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));return cv.evaluate(c=>c.toDataURL('image/png'))};
  for(const hat of hats)for(const hair of quick?['navy']:styles){
   await setField('hair',hair);await setField('hat',hat);
   const key=body+'--'+hat+'--'+hair;frames[key]={};
   for(const a of quick?['idle']:actions){
    await p.locator('#clip').selectOption(a);frames[key][a]={};
    for(const d of quick?['down','se','up']:dirs){
     await p.locator('#direction').selectOption(d);let seq=[];for(const t of [0,430,780])seq.push(await seek(t));assert(new Set(seq.map(sha)).size>=2,[key,a,d]);frames[key][a][d]=seq;result.checks.push({key,a,d,unique:new Set(seq.map(sha)).size})
    }
   }
   if(hair==='navy'){await p.locator('#clip').selectOption('idle');await p.locator('#direction').selectOption('se');await seek(430);await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:root+'/preview/factory-'+body+'-'+hat+'.png'})}
  }
  if(!quick){
   for(const hat of hats){await setField('hair','navy');await setField('hat',hat);const key=body+'--'+hat+'--navy';for(const a of ['run','idle']){await p.locator('#clip').selectOption(a);await p.locator('#direction').selectOption('se');let seq=[];for(let t=0;t<1000;t+=50)seq.push(await seek(t));result.samples.push({key,a,count:seq.length,unique:new Set(seq.map(sha)).size});frames[key]['motion-'+a]=seq}}
   for(const a of actions)for(const d of dirs)for(const hair of styles){let h=hats.map(hat=>sha(frames[body+'--'+hat+'--'+hair][a][d][1]));assert.equal(new Set(h).size,4,[body,a,d,hair])}
  }
  assert.equal(errs.length,0,errs);result.workbench.push({body,actor,actualNativePartClick:true,intercepts,errors:errs});await p.close()
 }
 fs.writeFileSync(root+(quick?'/.quick.json':'/.frames.json'),JSON.stringify(frames));if(!quick)fs.writeFileSync(root+'/preview/fit-report.json',JSON.stringify(result,null,2)+'\n');console.log('native fit',result.checks.length,result.samples.length)
}finally{if(browser)await browser.close();server.kill()}
