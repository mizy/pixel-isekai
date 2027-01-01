const {chromium}=require('playwright-core'),{pathToFileURL}=require('node:url'),path=require('node:path'),fs=require('node:fs'),root=__dirname;
(async()=>{const b=await chromium.launch({headless:true,executablePath:process.env.DOT_CHROME,args:['--no-sandbox']});const rows=[];
try{for(const [w,h] of [[844,390],[568,320]]){
 const p=await b.newPage({viewport:{width:w,height:h},offline:true}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('requestfailed',r=>errors.push(r.url()));
 await p.goto(pathToFileURL(path.join(root,'review.html')).href);await p.waitForFunction(()=>window.evidenceReady===true&&document.querySelector('#map').getContext('2d').getImageData(250,200,1,1).data[3]>0);
 const state=()=>p.evaluate(()=>window.evidenceState),press=async(id,s)=>{await p.locator('#'+id).click();if(await state()!==s)throw Error(id+' expected '+s+' got '+await state())};
 const shot=n=>p.screenshot({path:path.join(root,'review-'+n+'-'+w+'x'+h+'.png')});
 await shot('offer');
 const orders=[['ask_pip','ask_tom'],['ask_tom','ask_pip']];
 for(let i=0;i<orders.length;i++){
  const order=orders[i];await press('reset','offer');await press('inspect_pack','offer');await press('return_clasp','offer');await press('accept','ask_0');await press('inspect_pack','ask_0');
  const s=order[0]==='ask_pip'?'ask_1':'ask_2';await press(order[0],s);await press(order[0],s);await press('return_clasp',s);await press(order[1],'ask_3');if(i===0)await shot('locate');
  await press('inspect_pack','found');await press('inspect_pack','found');await p.locator('#stock').uncheck();await press('return_clasp','found');if(i===0)await shot('missing');await p.locator('#stock').check();
  await press('return_clasp','returned');await press('return_clasp','returned');await press('revisit','closed');await press('return_clasp','closed');await press('revisit','closed');if(i===0)await shot('complete');
 }
 const widthFits=await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);if(errors.length||!widthFits)throw Error(JSON.stringify({widthFits,errors}));rows.push({w,h,orders,prematureDenied:true,repeatedDenied:true,missingDenied:true,returnOnce:true,postCompleteDenied:true,widthFits,errors});console.log(w,h,'PASS');await p.close();
}}finally{await b.close()}fs.writeFileSync(path.join(root,'browser-check.json'),JSON.stringify(rows,null,2)+'\n')})().catch(e=>{console.error(e);process.exitCode=1})
