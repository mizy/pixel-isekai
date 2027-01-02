import {chromium} from 'playwright-core';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const here=new URL('./',import.meta.url),base=new URL('../',here),quality=JSON.parse(readFileSync(new URL('quality.json',here))),manifest=JSON.parse(readFileSync(new URL('asset-manifest.json',base))),hash=b=>createHash('sha256').update(b).digest('hex');
const library=manifest.groups.flatMap(g=>g.variants.map(v=>{const b=readFileSync(new URL(v.path,base));assert.equal(hash(b),v.sha256);const row=quality.rows.find(x=>x.id===v.id),group=quality.groups.find(x=>x.id===g.id),rec=group.recommended.find(x=>x.id===v.id);
 return {id:v.id,frames:v.frames,source:b.toString('base64'),rms:row.metrics.rmsDbFS,peak:row.metrics.peakDbFS,active:row.metrics.activeRmsDbFS,gain:rec?.gainLinear??1,after:rec?.afterActiveRmsDbFS??row.metrics.activeRmsDbFS};
}));
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']}),views=[];
try{for(const width of [1440,390]){
 const ctx=await browser.newContext({offline:true,viewport:{width,height:900}}),page=await ctx.newPage(),errors=[],net=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))net.push(r.url())});await page.goto(new URL('review.html',here).href);await page.waitForFunction(()=>document.body.dataset.ready==='true');
 const rows=await page.evaluate(async lib=>{
   const db=x=>20*Math.log10(Math.max(x,1e-12));
   const metric=x=>{let peak=0,energy=0;for(const v of x){peak=Math.max(peak,Math.abs(v));energy+=v*v;}const count=Math.max(1,Math.round(x.length/960)),base=Math.floor(x.length/count),extra=x.length%count,win=[];let k=0;for(let j=0;j<count;j++){const n=base+(j<extra?1:0);let e=0;for(let i=0;i<n;i++)e+=x[k+i]*x[k+i];win.push(Math.sqrt(e/n));k+=n;}const active=win.filter(a=>a>=Math.max(...win)*.1);return {peakDbFS:db(peak),rmsDbFS:db(Math.sqrt(energy/x.length)),activeRmsDbFS:db(Math.sqrt(active.reduce((n,x)=>n+x*x,0)/active.length))}};
   const all=[];for(const v of lib){const bytes=Uint8Array.from(atob(v.source),x=>x.charCodeAt(0));const decoder=new OfflineAudioContext(1,v.frames,48000),buf=await decoder.decodeAudioData(bytes.buffer);
    async function render(gain){const context=new OfflineAudioContext(1,v.frames,48000),s=context.createBufferSource(),g=context.createGain();s.buffer=buf;g.gain.value=gain;s.connect(g).connect(context.destination);s.start();return (await context.startRendering()).getChannelData(0);}
    const old=await render(1),candidate=await render(v.gain);let maxError=0;for(let i=0;i<old.length;i++)maxError=Math.max(maxError,Math.abs(candidate[i]-old[i]*v.gain));
    all.push({id:v.id,frames:buf.length,rate:buf.sampleRate,channels:buf.numberOfChannels,old:metric(old),candidate:metric(candidate),maxLinearError:maxError});
   }return all;
 },library);
 for(const a of rows){const v=library.find(x=>x.id===a.id);assert(a.frames===v.frames&&a.rate===48000&&a.channels===1);assert(Math.abs(a.old.rmsDbFS-v.rms)<.03&&Math.abs(a.old.peakDbFS-v.peak)<.03&&Math.abs(a.old.activeRmsDbFS-v.active)<.03&&Math.abs(a.candidate.activeRmsDbFS-v.after)<.03&&a.maxLinearError<1e-6);}
 const scroll=rows.filter(r=>r.id.startsWith('scroll-turn-paper')),spread=k=>Math.max(...scroll.map(r=>r[k].activeRmsDbFS))-Math.min(...scroll.map(r=>r[k].activeRmsDbFS));assert(spread('old')>12&&spread('candidate')<.03);
 const played=[];for(const row of scroll){const card=page.locator('.card[data-id="'+row.id+'"]');for(const mode of ['original','balanced']){await card.locator('[data-mode='+mode+']').click();await page.waitForFunction(id=>document.body.dataset.playing===id,row.id+'/'+mode);await page.waitForFunction(()=>document.querySelector('#status').textContent==='试听结束');played.push(row.id+'/'+mode);}}
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);assert.deepEqual(net,[]);await page.screenshot({path:new URL('review-'+width+'.png',here).pathname,fullPage:true});views.push({width,decoded:rows,playback:played,scrollSpreadBefore:spread('old'),scrollSpreadCandidate:spread('candidate'),errors,network:net});await ctx.close();console.log(width,'27 original and gain paths decoded, 8 real UI A/B play events',spread('old'),spread('candidate'));
}}finally{await browser.close()}
writeFileSync(new URL('browser-review.json',here),JSON.stringify({scope:'Real offline browser decoded and rendered existing nonmusic foley, candidate gain only; not listening preference or runtime mix.',views},null,2)+'\n');
