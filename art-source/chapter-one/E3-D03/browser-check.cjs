const {chromium}=require('playwright-core'),{pathToFileURL}=require('node:url'),path=require('node:path'),fs=require('node:fs');
const root=__dirname,dirs=['down','se','right','ne','up','nw','left','sw'];
(async()=>{const b=await chromium.launch({headless:true,executablePath:process.env.DOT_CHROME,args:['--no-sandbox']});const rows=[];
try{for(const [w,h] of [[844,390],[568,320]]){
 const p=await b.newPage({viewport:{width:w,height:h},offline:true});const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('requestfailed',r=>errors.push(r.url()));
 await p.goto(pathToFileURL(path.join(root,'review.html')).href);await p.waitForFunction(()=>window.evidenceReady===true);
 const hash=()=>p.locator('#big').evaluate(o=>o.toDataURL());
 if(!await p.evaluate(()=>[...document.querySelectorAll('canvas')].every(o=>o.getContext('2d').getImageData(0,0,o.width,o.height).data.some((v,i)=>i%4===3&&v>0))))throw Error('empty preview');
 // All eight directions must render different genuine native frames at the contact.
 const hashes=[];for(const d of dirs){await p.locator('[data-dir='+d+']').click();hashes.push(await hash())}
 if(new Set(hashes).size!==8)throw Error('direction not distinct');
 await p.locator('[data-dir=right]').click();await p.screenshot({path:path.join(root,'evidence-'+w+'x'+h+'.png')});
 await p.locator('#prev').click();if(await p.locator('#seek').inputValue()!=='13')throw Error('frame back');
 await p.locator('#next').click();if(await p.locator('#seek').inputValue()!=='14')throw Error('frame forward');
 await p.locator('#speed').selectOption('.25');await p.locator('#play').click();await p.waitForTimeout(330);await p.locator('#play').click();const slow=Number(await p.locator('#seek').inputValue());if(slow<1||slow>4)throw Error('slow '+slow);
 await p.locator('#speed').selectOption('1');await p.locator('#play').click();await p.waitForFunction(()=>document.querySelector('#seek').value==='29',{},{timeout:2500});
 const set=async(n)=>{await p.locator('#seek').evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('input',{bubbles:true}))},n);await p.waitForTimeout(80)};
 await set(14);if(w===844)await p.screenshot({path:path.join(root,'strike-844x390.png')});
 await p.locator('#clip').selectOption('forge_cancel');await p.waitForFunction(()=>document.querySelector('#seek').max==='19');await set(11);if(w===844)await p.screenshot({path:path.join(root,'cancel-844x390.png')});
 const widthFits=await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);if(errors.length||!widthFits)throw Error(JSON.stringify({widthFits,errors}));
 rows.push({width:w,height:h,allNineCanvasesNonempty:true,eightDistinct:true,step:true,slowAt330ms:slow,fullPlaybackLastFrame:29,cancelFrames:20,widthFits,errors});console.log(w,h,'PASS');await p.close()
}}finally{await b.close()}fs.writeFileSync(path.join(root,'browser-check.json'),JSON.stringify(rows,null,2)+'\n')})().catch(e=>{console.error(e);process.exitCode=1})
