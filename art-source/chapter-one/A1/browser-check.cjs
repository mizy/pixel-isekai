const {chromium}=require('playwright-core'),path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.resolve(__dirname),rows=[],sha=x=>crypto.createHash('sha256').update(x).digest('hex');
(async()=>{const b=await chromium.launch({headless:true,executablePath:process.env.DOT_CHROME,args:['--no-sandbox','--mute-audio']});try{
for(const [w,h] of [[844,390],[568,320]]){
 const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:1}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto('file://'+path.join(root,'review.html'));await p.waitForFunction(()=>window.reviewReady===true);
 const snap=async id=>sha(await p.locator(id).evaluate(c=>c.toDataURL())),step=async x=>{await p.locator('#seek').evaluate((e,x)=>{e.value=x;e.dispatchEvent(new Event('input',{bubbles:true}))},x);return snap('#new')};
 const check=[];
 for(const id of ['road_short_sword','fine_steel_sword','silver_mane_sword','ancient_ruin_sword']){
   await p.selectOption('#weapon',id);await p.waitForFunction(id=>document.querySelector('#name').textContent===({road_short_sword:'巡路短剑',fine_steel_sword:'精钢剑',silver_mane_sword:'银鬃剑',ancient_ruin_sword:'遗迹古剑'})[id],id);
   await p.selectOption('#action','cut0');await p.selectOption('#dir','1');const a=await step(0),old=await snap('#old'),b1=await step(4);assert.notEqual(a,b1);assert.notEqual(a,old);
   await p.selectOption('#dir','5');assert.notEqual(await step(4),b1);
   await p.screenshot({path:path.join(root,'review-'+id+'-'+w+'x'+h+'.png')});
   check.push({id,step:true,changeDir:true,differentFromOld:true});
 }
 await p.selectOption('#action','walk');await p.waitForTimeout(100);await p.selectOption('#speed','.5');await p.click('#play');await p.waitForTimeout(350);let slow=+(await p.locator('#seek').inputValue());await p.click('#play');await p.selectOption('#speed','1');await p.click('#play');await p.waitForTimeout(350);let full=+(await p.locator('#seek').inputValue());await p.click('#play');assert.ok(full>slow&&slow>0,[slow,full]);
 assert.deepEqual(errors,[]);rows.push({w,h,actors:check,slow,full,errors});console.log(w,h,'PASS');await p.close();
}
}finally{await b.close();fs.writeFileSync(path.join(root,'browser-check.json'),JSON.stringify(rows,null,2)+'\n')}})().catch(e=>{console.error(e);process.exitCode=1});
