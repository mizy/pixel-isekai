import{chromium}from'playwright-core';import path from'node:path';import fs from'node:fs';import{pathToFileURL}from'node:url';import assert from'node:assert/strict';import{createHash}from'node:crypto';
const r=path.resolve('art-source/audio-atoms-v1/interaction-01'),m=JSON.parse(fs.readFileSync(r+'/asset-manifest.json')).items;
const sha=b=>createHash('sha256').update(b).digest('hex');const seen=new Set;
for(const x of m){const b=fs.readFileSync(r+'/'+x.path);assert.equal(sha(b),x.sha256);assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WAVE');assert.equal(b.readUInt16LE(22),1);assert.equal(b.readUInt32LE(24),48000);assert.equal(b.readUInt16LE(34),16);assert.equal(b.readUInt32LE(40)/2,x.frames);seen.add(x.sha256)}assert.equal(seen.size,8);
const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox','--mute-audio']});
const report={sourceWav:8,distinct:8,offline:[]};
try{
 for(const width of [1120,568]){
 const c=await browser.newContext({offline:true,viewport:{width,height:800}}),p=await c.newPage(),errors=[],network=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',q=>{if(/^https?:/.test(q.url()))network.push(q.url())});await p.goto(pathToFileURL(process.argv[2]).href);await p.waitForFunction(()=>document.querySelectorAll('.card[data-decoded=true]').length===8);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
 // Decode the exact HTML-embedded original bytes with WebAudio, render them to an
 // OfflineAudioContext at native rate, and measure the actual decoded waveform.
 const decoded=await p.evaluate(async()=>{
  const rows=[];
  for(const card of document.querySelectorAll('.card')){
   const src=card.querySelector('a').href;const bytes=Uint8Array.from(atob(src.split(',')[1]),x=>x.charCodeAt(0));
   const ctx=new OfflineAudioContext(1,48000,48000);const buf=await ctx.decodeAudioData(bytes.buffer);const srcNode=ctx.createBufferSource();srcNode.buffer=buf;srcNode.connect(ctx.destination);srcNode.start();const out=await ctx.startRendering();const samples=out.getChannelData(0);
   let peak=0,sum=0,nonzero=0;for(let i=0;i<samples.length;i++){let x=samples[i];peak=Math.max(peak,Math.abs(x));sum+=x*x;if(Math.abs(x)>1e-5)nonzero++;}
   rows.push({id:card.dataset.id,duration:buf.duration,sampleRate:buf.sampleRate,channels:buf.numberOfChannels,length:buf.length,peak,rms:Math.sqrt(sum/samples.length),nonzero});
  }
  return rows;
 });
 for(const a of decoded){const b=m.find(x=>x.id===a.id);assert.equal(a.sampleRate,48000);assert.equal(a.channels,1);assert.equal(a.length,b.frames);assert(Math.abs(20*Math.log10(a.peak)-b.peakDbFS)<.03);assert(a.nonzero>100&&a.peak<.71&&a.rms>0.005);}
 // Actual HTMLAudioElement play timing and control for every cue (headless muted
 // output only; original bytes and real media time advance, no user volume changes).
 const playback=[];
 for(const card of await p.locator('.card').all()){
  const id=await card.getAttribute('data-id');await card.locator('button').click();await p.waitForFunction(name=>document.querySelector('#global').textContent.startsWith('正在播放：')&&document.querySelector('.card[data-id="'+name+'"]').classList.contains('playing'),id);
  await p.waitForFunction(()=>document.querySelector('#global').textContent==='试听结束');playback.push(id);
 }
 await p.locator('#all').click();await p.waitForFunction(()=>document.querySelector('#global').textContent.includes('木门开启'));await p.waitForFunction(()=>document.querySelector('#global').textContent.includes('木门合拢'),{},{timeout:5000});await p.locator('#stop').click();assert.equal(await p.locator('#global').innerText(),'已停止');await p.locator('#enter').click();await p.waitForFunction(()=>document.querySelector('#global').textContent.includes('木门开启'));await p.waitForFunction(()=>document.querySelector('#global').textContent.includes('木地板脚步'),{},{timeout:5000});await p.locator('#stop').click();await p.locator('#trade').click();await p.waitForFunction(()=>document.querySelector('#global').textContent.includes('金币收纳'));await p.waitForFunction(()=>document.querySelector('#global').textContent.includes('纸页翻动'),{},{timeout:5000});await p.locator('#stop').click();
 await p.locator('#volume').evaluate(e=>{e.value=40;e.dispatchEvent(new Event('input',{bubbles:true}))});assert.equal(await p.locator('#vol').innerText(),'40%');assert.equal(errors.length+network.length,0);await p.screenshot({path:r+'/preview/offline-'+width+'.png',fullPage:true});
 report.offline.push({width,decoded,playback,sequenceAdvance:true,sceneSequence:true,tradeSequence:true,stop:true,volume:true,errors,network});await c.close();
 }
 fs.writeFileSync(r+'/verify-report.json',JSON.stringify(report,null,2)+'\n');console.log('PASS',report.offline.length,'actual decoded 8 and playback controls each')
}finally{await browser.close()}
