const {chromium}=require('playwright-core'),{pathToFileURL}=require('node:url'),path=require('node:path'),fs=require('node:fs');
const root=__dirname,dirs=['down','se','right','ne','up','nw','left','sw'];
(async()=>{const b=await chromium.launch({headless:true,executablePath:process.env.DOT_CHROME,args:['--no-sandbox']});const rows=[];
try{for(const [w,h] of [[844,390],[568,320]]){
 const p=await b.newPage({viewport:{width:w,height:h},offline:true}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('requestfailed',r=>errors.push(r.url()));
 await p.goto(pathToFileURL(path.join(root,'review.html')).href);await p.waitForFunction(()=>window.evidenceReady===true);
 const data=()=>p.locator('#big').evaluate(c=>c.toDataURL());let old=await data();
 for(const actor of ['vera','nico']){
  if(actor==='nico'){await p.locator('#clip').selectOption('gather');await p.waitForFunction(()=>document.querySelector('#seek').max==='36');old=await data();await p.locator('#actor').selectOption(actor);await p.waitForFunction(old=>document.querySelector('#big').toDataURL()!==old,old);}
  const seek=async(i)=>{await p.locator('#seek').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))},i);await p.waitForTimeout(60)};
  const check=async()=>{const hashes=[];for(const d of dirs){await p.locator('[data-dir='+d+']').click();hashes.push(await data());}if(new Set(hashes).size!==8)throw Error('not eight directions '+actor);return hashes;};
  if(!await p.evaluate(()=>[...document.querySelectorAll('canvas')].every(o=>o.getContext('2d').getImageData(0,0,o.width,o.height).data.some((v,i)=>i%4===3&&v>0))))throw Error('empty preview');
  await seek(14);await check();await p.locator('[data-dir=right]').click();await p.screenshot({path:path.join(root,'evidence-'+actor+'-'+w+'x'+h+'.png')});
  await p.locator('#prev').click();if(await p.locator('#seek').inputValue()!=='13')throw Error('back');await p.locator('#next').click();if(await p.locator('#seek').inputValue()!=='14')throw Error('forward');
  await p.locator('#speed').selectOption('.25');await p.locator('#play').click();await p.waitForTimeout(330);await p.locator('#play').click();const slow=+await p.locator('#seek').inputValue();if(slow<1||slow>4)throw Error('slow '+slow);
  await p.locator('#speed').selectOption('1');await p.locator('#play').click();await p.waitForFunction(()=>document.querySelector('#seek').value==='36',{},{timeout:2800});
  await seek(actor==='vera'?26:22);if(w===844)await p.screenshot({path:path.join(root,'proof-'+actor+'-hold-844x390.png')});
  await p.locator('#clip').selectOption('empty_bed');await p.waitForFunction(()=>document.querySelector('#seek').max==='27');await seek(14);await check();if(w===568)await p.screenshot({path:path.join(root,'proof-'+actor+'-empty-568x320.png')});
  await p.locator('#clip').selectOption('gather_cancel');await p.waitForFunction(()=>document.querySelector('#seek').max==='18');await seek(10);await check();if(w===844)await p.screenshot({path:path.join(root,'proof-'+actor+'-cancel-844x390.png')});
  const fits=await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);if(!fits||errors.length)throw Error(JSON.stringify({fits,errors}));
  rows.push({w,h,actor,eightDirectionsPerClip:3,step:true,slowAt330ms:slow,fullPlaybackLastFrame:36,emptyFrames:28,cancelFrames:19,errors:[...errors]});console.log(w,h,actor,'PASS');
 }
 await p.close();
}}finally{await b.close()}fs.writeFileSync(path.join(root,'browser-check.json'),JSON.stringify(rows,null,2)+'\n')})().catch(e=>{console.error(e);process.exitCode=1});
