const {chromium}=require('playwright-core'),path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const root=__dirname;
(async()=>{const browser=await chromium.launch({headless:true,executablePath:process.env.DOT_CHROME,args:['--no-sandbox']});const rows=[];try{for(const [w,h] of [[844,390],[568,320]]){
 const p=await browser.newPage({viewport:{width:w,height:h}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto('file://'+path.join(root,'review.html'));await p.waitForFunction(()=>window.evidenceReady===true);
 const hashes=()=>p.locator('canvas[data-new]').evaluateAll(a=>a.map(c=>c.toDataURL()));
 const before=await hashes(),old=await p.locator('canvas[data-old]').evaluateAll(a=>a.map(c=>c.toDataURL()));assert.equal(before.length,8);assert.equal(new Set(before).size,8);assert.ok(before.every((x,i)=>x!==old[i]));
 const changed=async(sel,v)=>{const prev=(await hashes())[0];await p.selectOption(sel,v);await p.waitForFunction(prev=>document.querySelector('canvas[data-new]').toDataURL()!==prev,prev)};
 await changed('#action','run');await p.selectOption('#speed','.5');await p.click('#play');await p.waitForFunction(()=>Number(document.querySelector('#seek').max)>4);await p.waitForTimeout(180);const slow=+(await p.locator('#seek').inputValue());await p.click('#play');await p.selectOption('#speed','1');await p.click('#play');await p.waitForTimeout(240);const full=+(await p.locator('#seek').inputValue());assert.ok(full>slow,[slow,full]);if((await p.locator('#play').innerText()).includes('暂停'))await p.click('#play');
 await p.selectOption('#action','idle');await p.waitForFunction(()=>document.querySelector('#seek').max==='4');const a=(await hashes())[0];await p.click('#next');assert.notEqual((await hashes())[0],a);
 for(const mode of ['coatBase','basePants','coatEmber','emberPants'])await changed('#mode',mode);
 await changed('#mode','silver');await p.locator('[data-zoom="1"]').click();assert.ok(await p.locator('#grid.zoom').count());await p.locator('[data-zoom="1"]').click();assert.equal(await p.locator('#grid.zoom').count(),0);
 await p.screenshot({path:path.join(root,'evidence-'+w+'x'+h+'.png')});assert.deepEqual(errors,[]);rows.push({w,h,dirs:8,mixes:5,slow,full,errors});console.log(w,h,'PASS',slow,full);await p.close()
}}finally{await browser.close();fs.writeFileSync(path.join(root,'browser-check.json'),JSON.stringify(rows,null,2)+'\n')}})().catch(e=>{console.error(e);process.exitCode=1})
