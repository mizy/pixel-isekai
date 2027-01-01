import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
const require=createRequire(path.resolve('package.json')),{chromium}=require('playwright-core'),root='art-source/chapter-one/D.A4-expressions',port=5271;
const server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{env:{...process.env,STUDIO_PORT:String(port)},stdio:['ignore','pipe','pipe']});
const data=[],sha=x=>createHash('sha256').update(x).digest('hex'),rows=JSON.parse(fs.readFileSync(path.join(root,'studio.json'),'utf8'));
fs.mkdirSync(path.join(root,'factory'),{recursive:true});
try{
 await new Promise((ok,no)=>{server.stdout.on('data',x=>{if(String(x).includes('127.0.0.1:'+port))ok()});server.on('error',no);setTimeout(()=>no(Error('server timeout')),25000).unref()});
 const b=await chromium.launch({headless:true,executablePath:process.env.DOT_CHROME,args:['--no-sandbox']});
 try{
 for(const [w,h] of [[844,390],[568,320]]){
  const p=await b.newPage({viewport:{width:w,height:h}}),errors=[];p.setDefaultTimeout(45000);p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  for(const row of rows){
   const run='candidate/D.A4-expressions/actor/'+row.target+'/'+row.version;
   await p.goto('http://127.0.0.1:'+port+'/actor#'+run);
   await p.waitForFunction(r=>document.querySelector('#big')?.dataset.ready===r,run);
   const img=await p.locator('#big').evaluate(c=>c.toDataURL()),hash=sha(img);assert(img.length>5000);
   await p.locator('#big').evaluate(e=>window.scrollBy(0,e.getBoundingClientRect().top-5));
   await p.screenshot({path:path.join(root,'factory',row.version+'-'+w+'x'+h+'.png')});assert.deepEqual(errors,[]);
   data.push({w,h,hash,errors:[],run});console.log(w,h,row.version,'PASS');
  }
  await p.close();
 }
 }finally{await b.close()}
}finally{server.kill();fs.writeFileSync(path.join(root,'factory-check.json'),JSON.stringify(data,null,2)+'\n')}
assert.equal(data.length,rows.length*2);
for(const [w,h] of [[844,390],[568,320]])assert.equal(new Set(data.filter(r=>r.w===w&&r.h===h).map(r=>r.hash)).size,rows.length);
