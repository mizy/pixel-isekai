import{chromium}from'playwright-core';import path from'node:path';import fs from'node:fs';import{pathToFileURL}from'node:url';import assert from'node:assert/strict';import{createHash}from'node:crypto';
const r=path.resolve('art-source/audio-atoms-v1/cc0-foley-01'),g=JSON.parse(fs.readFileSync(r+'/asset-manifest.json')).groups,receipts=JSON.parse(fs.readFileSync(r+'/source-receipts.json')),variants=g.flatMap(x=>x.variants),sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(g.length,8);assert.equal(variants.length,27);assert.equal(new Set(variants.map(x=>x.sha256)).size,27);
for(const a of Object.values(receipts)){assert.equal(a.license,'CC0-1.0');assert(a.archiveSha256&&a.pageSha256&&fs.existsSync(path.join(r,a.bundleLicense)))}
for(const v of variants){const raw=fs.readFileSync(r+'/'+v.sourceFile),wav=fs.readFileSync(r+'/'+v.path);assert.equal(sha(raw),v.sourceSha256);assert.equal(sha(wav),v.sha256);assert.equal(v.license,'CC0-1.0');assert.equal(wav.toString('ascii',0,4),'RIFF');assert.equal(wav.readUInt16LE(22),1);assert.equal(wav.readUInt32LE(24),48000);assert.equal(wav.readUInt16LE(34),16);assert.equal(wav.readUInt32LE(40)/2,v.frames)}
const report={events:8,variants:27,licenseReceipts:Object.keys(receipts),offline:[]};
const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox','--mute-audio']});
try{
 for(const width of [1120,568]){
 const c=await browser.newContext({offline:true,viewport:{width,height:820}}),p=await c.newPage(),err=[],net=[];p.on('pageerror',e=>err.push(e.message));p.on('request',x=>{if(/^https?:/.test(x.url()))net.push(x.url())});await p.goto(pathToFileURL(process.argv[2]).href);await p.waitForFunction(()=>document.body.dataset.ready==='true');
 const decoded=await p.evaluate(async()=>{
  const out=[];for(const group of G)for(const v of group.variants){const bytes=Uint8Array.from(atob(v.path.split(',')[1]),x=>x.charCodeAt(0)),ctx=new OfflineAudioContext(1,v.frames,48000),buf=await ctx.decodeAudioData(bytes.buffer),node=ctx.createBufferSource();node.buffer=buf;node.connect(ctx.destination);node.start();const res=await ctx.startRendering();let peak=0,energy=0,active=0;
    for(const x of res.getChannelData(0)){peak=Math.max(peak,Math.abs(x));energy+=x*x;if(Math.abs(x)>1e-5)active++}
    out.push({id:v.id,channels:buf.numberOfChannels,rate:buf.sampleRate,frames:buf.length,peakDbFS:20*Math.log10(peak),rmsDbFS:20*Math.log10(Math.sqrt(energy/buf.length)),active});
  }return out;
 });
 for(const a of decoded){const v=variants.find(x=>x.id===a.id);assert.equal(a.channels,1);assert.equal(a.rate,48000);assert.equal(a.frames,v.frames);assert(Math.abs(a.peakDbFS-v.peakDbFS)<.03);assert(a.active>100&&a.rmsDbFS>-44);}
 const play=[];
 // Each candidate is selected via the real interactive option and played to ended.
 for(const group of g){const card=p.locator('.card[data-id="'+group.id+'"]');
  for(let i=0;i<group.variants.length;i++){const v=group.variants[i];await card.locator('select').selectOption(String(i));assert.equal(await card.getAttribute('data-selected'),v.id);assert.equal(await card.locator('.source').getAttribute('href'),v.sourcePage);assert.equal(await card.locator('.download').getAttribute('download'),v.id+'.wav');await card.locator('.btn').click();await p.waitForFunction(id=>document.body.dataset.playing===id,v.id);await p.waitForFunction(()=>document.querySelector('#status').textContent==='试听结束');play.push(v.id)}
  await card.locator('select').selectOption('0');
 }
 // Verify actual sequential material variants and trade reuse with interactive controls.
 await p.locator('#walk').click();await p.waitForFunction(()=>document.body.dataset.playing==='door-open-wood-v01');
 await p.waitForFunction(()=>document.body.dataset.playing==='footstep-wood-v02',{}, {timeout:6000});await p.locator('#stop').click();assert.equal(await p.locator('#status').innerText(),'已停止');
 await p.locator('#trade').click();await p.waitForFunction(()=>document.body.dataset.playing==='coin-pouch-v03');await p.waitForFunction(()=>document.body.dataset.playing==='scroll-turn-paper-v02',{}, {timeout:6000});await p.locator('#stop').click();
 const card=p.locator('.card[data-id="footstep-wood"]');await card.locator('.variants').click();await p.waitForFunction(()=>document.body.dataset.playing==='footstep-wood-v02',{}, {timeout:6000});await p.locator('#stop').click();
 await p.locator('#volume').evaluate(e=>{e.value=40;e.dispatchEvent(new Event('input',{bubbles:true}))});assert.equal(await p.locator('#vol').innerText(),'40%');assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);assert.equal(err.length+net.length,0);await p.screenshot({path:r+'/preview/offline-'+width+'.png',fullPage:true});report.offline.push({width,decoded,played:play,materialCombination:true,tradeCombination:true,perGroupSequence:true,volume:true,errors:err,network:net});await c.close();console.log(width,'all 27 actual variants PASS');
 }
 fs.writeFileSync(r+'/verify-report.json',JSON.stringify(report,null,2)+'\n');
}finally{await browser.close()}
