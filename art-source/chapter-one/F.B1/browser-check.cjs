const {chromium}=require('playwright');const fs=require('node:fs');const path=require('node:path');const {pathToFileURL}=require('node:url');
(async()=>{
const root=__dirname;
const browser=await chromium.launch({headless:true,executablePath:process.env.DOT_CHROME||'/usr/bin/chromium',args:['--no-sandbox']});
const results=[];
try{
for(const [width,height] of [[844,390],[568,320]]){
 const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,offline:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('requestfailed',r=>errors.push(r.url()));
 await page.goto(pathToFileURL(path.join(root,'bat-review.html')).href);
 await page.waitForFunction(()=>window.evidenceReady===true);
 const frames=await page.locator('canvas[data-dir]').evaluateAll(els=>els.map(e=>e.getContext('2d').getImageData(0,0,144,100).data.some((v,i)=>i%4===3&&v>0)));
 if(frames.length!==8||!frames.every(Boolean))throw Error('empty preview');
 await page.screenshot({path:path.join(root,'evidence-'+width+'x'+height+'.png')});
 const old=await page.locator('canvas[data-dir=right]').evaluate(e=>e.toDataURL());
 await page.locator('#prev').click(); if(await page.locator('#seek').inputValue()!=='11')throw Error('previous control');
 await page.locator('#next').click();if(await page.locator('#seek').inputValue()!=='12')throw Error('next control');
 if(await page.locator('canvas[data-dir=right]').evaluate(e=>e.toDataURL())!==old)throw Error('frame replay inconsistent');
 await page.locator('#speed').selectOption('.25');
 await page.locator('#play').click(); await page.waitForTimeout(340);await page.locator('#play').click();
 const slow=Number(await page.locator('#seek').inputValue());if(slow<1||slow>4)throw Error('slow playback: '+slow);
 await page.locator('#speed').selectOption('1');
 await page.locator('#play').click();await page.waitForFunction(()=>document.querySelector("#seek").value==="31",{},{timeout:3500});
 if(await page.locator('#seek').inputValue()!=='31')throw Error('original playback completion');
 const widthFits=await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
 if(!widthFits||errors.length)throw Error(JSON.stringify({widthFits,errors}));
 results.push({width,height,frames,slowAt340ms:slow,fullPlaybackLastFrame:31,widthFits,errors});
 await page.close();
}
}finally{await browser.close();}
fs.writeFileSync(path.join(root,'browser-check.json'),JSON.stringify(results,null,2)+'\n');console.log(results);
})().catch(e=>{console.error(e);process.exitCode=1});
