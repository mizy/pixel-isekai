const {chromium}=require('playwright'),{pathToFileURL}=require('node:url'),path=require('node:path'),fs=require('node:fs');
const root=__dirname;
(async()=>{const b=await chromium.launch({headless:true,executablePath:process.env.DOT_CHROME||'/usr/bin/chromium',args:['--no-sandbox']});const rows=[];
try{for(const [w,h] of [[844,390],[568,320]]){
 const p=await b.newPage({viewport:{width:w,height:h},offline:true});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('requestfailed',r=>errors.push(r.url()));
 await p.goto(pathToFileURL(path.join(root,'review.html')).href);await p.waitForFunction(()=>window.evidenceReady===true);
 if(!await p.evaluate(()=>[...document.querySelectorAll('canvas')].every(o=>o.getContext('2d').getImageData(0,0,o.width,o.height).data.some((v,i)=>i%4===3&&v>0))))throw Error('empty preview');
 await p.screenshot({path:path.join(root,'evidence-'+w+'x'+h+'.png')});
 const old=await p.locator('#big').evaluate(o=>o.toDataURL());await p.locator('[data-dir=se]').click();if(await p.locator('#big').evaluate(o=>o.toDataURL())===old)throw Error('direction did not change');
 await p.locator('#prev').click();if(await p.locator('#seek').inputValue()!=='3')throw Error('step failed');await p.locator('#next').click();
 await p.locator('#speed').selectOption('.25');await p.locator('#play').click();await p.waitForTimeout(330);await p.locator('#play').click();const slow=Number(await p.locator('#seek').inputValue());if(slow<1||slow>4)throw Error('slow replay '+slow);
 await p.locator('#speed').selectOption('1');await p.locator('#play').click();await p.waitForFunction(()=>document.querySelector('#seek').value==='31',{},{timeout:2500});
 const set=async(n)=>{await p.locator('#seek').evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('input',{bubbles:true}))},n);await p.waitForTimeout(80)};
 await p.locator('[data-dir=right]').click();await set(4);if(w===844)await p.screenshot({path:path.join(root,'proof-teach-844x390.png')});
 await p.locator('#clip').selectOption('rewrite_ready');await p.waitForFunction(()=>document.querySelector('#seek').max==='15');await set(0);if(w===844)await p.screenshot({path:path.join(root,'proof-incoming-844x390.png')});await set(4);if(w===844)await p.screenshot({path:path.join(root,'proof-clear-844x390.png')});await p.locator('#clip').selectOption('rewrite_no_target');await p.waitForTimeout(200);await p.waitForFunction(()=>document.querySelector('#seek').max==='15');await set(4);if(w===844)await p.screenshot({path:path.join(root,'proof-empty-844x390.png')});
 await p.locator('#clip').selectOption('rewrite_cancel');await p.waitForFunction(()=>document.querySelector('#seek').max==='10');await set(3);if(w===844)await p.screenshot({path:path.join(root,'proof-cancel-844x390.png')});
 const widthFits=await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);if(errors.length||!widthFits)throw Error(JSON.stringify({widthFits,errors}));
 rows.push({width:w,height:h,allNineCanvasesNonempty:true,distinctDirection:true,step:true,slowAt330ms:slow,fullPlaybackLastFrame:31,emptyFrames:16,cancelFrames:11,widthFits,errors});console.log(w,h,'PASS');await p.close()
}}finally{await b.close()}fs.writeFileSync(path.join(root,'browser-check.json'),JSON.stringify(rows,null,2)+'\n')})().catch(e=>{console.error(e);process.exitCode=1})
