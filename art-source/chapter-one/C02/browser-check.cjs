const {chromium}=require('playwright-core'),{pathToFileURL}=require('node:url'),path=require('node:path'),fs=require('node:fs');
const root=__dirname;
(async()=>{const b=await chromium.launch({headless:true,executablePath:process.env.DOT_CHROME,args:['--no-sandbox']});const rows=[];
try{for(const [w,h] of [[844,390],[568,320]]){
 const p=await b.newPage({viewport:{width:w,height:h},offline:true});const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('requestfailed',r=>errors.push(r.url()));
 await p.goto(pathToFileURL(path.join(root,'review.html')).href);await p.waitForFunction(()=>window.evidenceReady===true);
 const state=()=>p.evaluate(()=>window.evidenceState);const press=async(id,expect)=>{await p.locator('#'+id).click();if(await state()!==expect)throw Error(id+' expected '+expect+' got '+await state())};
 await p.screenshot({path:path.join(root,'review-'+w+'x'+h+'.png')});
 await press('herb_0','offer');await press('hand','offer');await press('accept','collect_0');await press('hand','collect_0');
 for(const [i,key] of [[1,'collect_2'],[0,'collect_3'],[2,'collect_7']]){await press('herb_'+i,key);await press('herb_'+i,key)}
 await p.locator('#stock').uncheck();await press('hand','collect_7');if(w===568)await p.screenshot({path:path.join(root,'review-short-568x320.png')});
 await p.locator('#stock').check();await press('hand','returned');await press('hand','returned');await press('revisit','closed');await press('hand','closed');await press('revisit','closed');if(w===844)await p.screenshot({path:path.join(root,'review-complete-844x390.png')});
 await press('reset','offer');
 const widthFits=await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);if(errors.length||!widthFits)throw Error(JSON.stringify({widthFits,errors}));
 rows.push({width:w,height:h,accept:true,realThreePointOrder:[1,0,2],prematureDenied:true,repeatDenied:true,stockShortDenied:true,handoverOnce:true,followup:true,postCompleteDenied:true,reset:true,widthFits,errors});console.log(w,h,'PASS');await p.close()
}}finally{await b.close()}fs.writeFileSync(path.join(root,'browser-check.json'),JSON.stringify(rows,null,2)+'\n')})().catch(e=>{console.error(e);process.exitCode=1})
