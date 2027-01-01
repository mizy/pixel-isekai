import {createRequire} from 'node:module';import {spawn} from 'node:child_process';import {createHash} from 'node:crypto';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
const require=createRequire(path.resolve('package.json')),{chromium}=require('playwright-core'),root='art-source/chapter-one/A2-A3',server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{env:{...process.env,STUDIO_PORT:'5254'},stdio:['ignore','pipe','pipe']}),rows=[];
const sha=x=>createHash('sha256').update(x).digest('hex'),items=JSON.parse(fs.readFileSync(path.join(root,'studio.json'))),dirs=['down','se','right','ne','up','nw','left','sw'];
try{await new Promise((ok,no)=>{server.stdout.on('data',x=>{if(String(x).includes('127.0.0.1:5254'))ok()});server.on('error',no);setTimeout(()=>no(Error('server timeout')),30000).unref()});const b=await chromium.launch({headless:true,executablePath:process.env.DOT_CHROME,args:['--no-sandbox','--mute-audio']});try{
for(const [w,h] of [[844,390],[568,320]]){
 const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:1}),errors=[];p.setDefaultTimeout(45000);p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
 const ready=async run=>{await p.goto('http://127.0.0.1:5254/weapon#'+run);await p.waitForFunction(r=>document.querySelector('#big')?.dataset.ready===r,run)};
 const tick=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const shot=async(name,sel='#big')=>{await p.locator(sel).evaluate(e=>window.scrollBy(0,e.getBoundingClientRect().top-4));await p.screenshot({path:path.join(root,'factory-'+name+'-'+w+'x'+h+'.png')})};
 const img=async()=>sha(await p.locator('#big').evaluate(c=>c.toDataURL()));
 const seek=async x=>{await p.locator('#seek').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))},x);await tick();return img()};
 for(const o of items){
  const run=['candidate','A2-A3','weapon',o.target,o.version].join('/');
  await ready(run);if(await p.locator('#comboTemplate').count())await p.locator('#comboTemplate').selectOption('base');const trail=p.locator('label').filter({hasText:'特效'}).locator('select');await trail.selectOption('1');assert.equal(await p.locator('#direction option').count(),9);
  const checks={id:o.target,run,samples:[],practice:[]};
  for(const d of dirs){
   await p.locator('#direction').selectOption(d);
   for(const c of ['cut0','cut1','cut2']){
    await p.locator('#clip').selectOption(c);const samples=[];for(const t of [0,360,720])samples.push(await seek(t));
    assert.ok(new Set(samples).size>=2,o.target+' '+d+' '+c+' no motion');checks.samples.push({d,c,samples});
   }
  }
  // Actual authored candidate renders across every direction. All-direction and profile contact proof.
  await p.locator('#direction').selectOption('');await p.locator('#clip').selectOption('cut0');await seek(360);await shot(o.target+'-eight');
  await p.locator('#direction').selectOption('se');await p.locator('#clip').selectOption('cut2');await seek(520);await shot(o.target+'-cut2');
  await trail.selectOption('0');await p.locator('#practice').click();
  const action=async(id,dir)=>p.waitForFunction(({id,dir})=>{const c=document.querySelector('#stageCanvas');return c?.dataset.action===id&&(!dir||c.dataset.direction===dir)},{id,dir},{timeout:12000}).catch(async e=>{throw Error(id+'/'+dir+' actual '+JSON.stringify(await p.locator('#stageCanvas').evaluate(c=>({...c.dataset})))+' '+await p.locator('#motion').textContent()+' '+e.message)});
  const practiceDirections={down:['s'],se:['s','d'],right:['d'],ne:['w','d'],up:['w'],nw:['w','a'],left:['a'],sw:['s','a']};
  for(const [d,keys] of Object.entries(practiceDirections)){await p.keyboard.down('Shift');for(const k of keys)await p.keyboard.down(k);await action('walk',d);await p.keyboard.up('Shift');await action('run',d);await Promise.all(keys.map(k=>p.keyboard.up(k)));await action('idle');const stopDir=await p.locator('#stageCanvas').getAttribute('data-direction');const accepted=[d,...keys.map(k=>({s:'down',d:'right',w:'up',a:'left'}[k]))];assert.ok(accepted.includes(stopDir),d+' stop '+stopDir);checks.practice.push({d,walk:true,run:true,stop:true,stopDir});}
  await p.keyboard.down('d');await action('run','right');await p.keyboard.up('d');await action('idle','right');
  await shot(o.target+'-practice','#stageCanvas');
  await p.locator('#move').selectOption('cut0');await p.locator('#once').click();await action('cut0','right');await p.keyboard.press('j');await action('cut1','right');await p.keyboard.press('j');await action('cut2','right');await action('idle','right');

  await p.keyboard.down('j');await p.waitForTimeout(120);await p.keyboard.press('k');await p.keyboard.up('j');await action('jump','right');await action('idle','right');
  checks.combo='cut0->cut1->cut2->idle';checks.cancelChargeViaJump=true;
  await p.keyboard.down('j');await p.getByText(/蓄满，松手释放/).waitFor({timeout:4000});
  await shot(o.target+'-charge','#stageCanvas');
  await p.keyboard.up('j');await p.getByText(o.base==='gale_dualblade'?/右 · 双刃交剪/:/右 · 沉身贯刺/).waitFor({timeout:4000});
  await action('idle','right');checks.actualFullChargeAndRelease=true;
  await p.locator('#practice').click();rows.push({w,h,...checks});console.log(w,h,o.target,'PASS',checks.samples.length,checks.practice.length);
 }
 if(errors.length)throw Error(JSON.stringify(errors));await p.close();
}
}finally{await b.close()}}finally{server.kill();fs.writeFileSync(path.join(root,'factory-check.json'),JSON.stringify(rows,null,2)+'\n')}
