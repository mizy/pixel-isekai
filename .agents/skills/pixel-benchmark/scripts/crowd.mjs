import {productionBundle,traceGC} from './crowd-tools.mjs';
import {runnerImport,createServer} from 'vite';
import {chromium} from 'playwright-core';
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';
import {rulesDigest} from '../../../../scripts/simulation/evidence.mjs';
import {measureCrowd} from './crowd-browser.mjs';

export function options(args){
  const settings={counts:[1,10,30,50,100,1000],frames:120,warmup:30,width:1280,height:720};
  for(const arg of args){
    if(arg==='--gpu-time'){settings.gpuTime=true;continue}
    if(['--production','--gc','--verify','--varied'].includes(arg)){settings[arg.slice(2)]=true;continue}
    if(arg==='--compare'){settings.compare=true;continue}
    const [key,value,...rest]=arg.split('=');
    if(rest.length||!['--counts','--frames','--warmup'].includes(key)||!value)throw Error('Invalid argument '+arg);
    if(key==='--counts')settings.counts=value.split(',').map(Number);
    else settings[key.slice(2)]=Number(value);
  }
  if([...settings.counts,settings.frames,settings.warmup].some(n=>!Number.isSafeInteger(n)||n<1)
    ||new Set(settings.counts).size!==settings.counts.length||settings.frames<20)throw Error('Invalid sample size');
  return settings;
}
export {summarize} from './crowd-browser.mjs';
import {summarize} from './crowd-browser.mjs';
export async function runCrowd(args){
  const config=options(args);
  const before=rulesDigest();
  mkdirSync('.verify/arena-bench',{recursive:true});
  const folder=mkdtempSync('.verify/arena-bench/crowd-');
  console.log(folder);
  const shader={};
  if(config.verify){
    const {module}=await runnerImport('./src/graphics/shaders/actor.ts',{configFile:false});
    for(const k of ['actorTransform','pointTransform','residentTransform'])shader[k]=module[k];
  }
  const bundle=config.production?await productionBundle():null;
  const server=await createServer({configFile:config.production?false:undefined,server:{host:'127.0.0.1',port:0,open:false,hmr:false},logLevel:'error'});
  let browser;
  try{
    await server.listen();
    browser=await chromium.launch({channel:'chrome'});
    const report={id:'GPU-CROWD-001',config,before,chrome:browser.version(),platform:process.platform,arch:process.arch,results:[]};
    for(const count of config.counts){
      const page=await browser.newPage({viewport:{width:config.width,height:config.height},serviceWorkers:'block'});
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.on('console',m=>{if(m.type()==='error'||m.text().includes('ValidationError'))errors.push(m.text())});
      page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
      try{
        await page.route('**/src/main.ts*',route=>route.fulfill({contentType:'text/javascript',body:'export {}'}));
        if(bundle)await page.route('**/crowd-prod.js',r=>r.fulfill({contentType:'text/javascript',body:bundle}));
        if(config.verify)await page.route('**/crowd-probe.js',r=>r.fulfill({contentType:'text/javascript',
          path:process.cwd()+'/.agents/skills/pixel-benchmark/scripts/crowd-probe.mjs'}));
        await page.goto(server.resolvedUrls.local[0]);
        const finish=config.gc?await traceGC(page):null;
        const raw=await page.evaluate(measureCrowd,{...config,count,shader});
        raw.gc=finish?await finish():null;
        if(errors.length)throw Error(errors.slice(0,5).join('\n'));
        const summary=summarize(raw,config.frames);
        console.log(summary,raw.samples.at(-1).actorStats,raw.sourceBytes,raw.comparisons);
        report.results.push({summary,...raw});
        report.after=rulesDigest();
        writeFileSync(folder+'/report.json',JSON.stringify(report,null,2));
        if(raw.comparisons.some(r=>!r.pixels||!(r.similarity>=.99)))throw Error('Foreground similarity below 99%');
        if(report.after!==before)throw Error('Source changed during measurement');
      }finally{await page.close()}
    }
  }finally{await browser?.close();await server.close()}
}
