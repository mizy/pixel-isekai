import {build} from 'vite';
import {readdirSync} from 'node:fs';

export async function productionBundle(){
  const entry='virtual:crowd';
  const output=await build({
    configFile:false,publicDir:false,logLevel:'error',
    define:{__FIELD_BOSS_SHEETS__:JSON.stringify(readdirSync('public/assets/monsters')
      .filter(name=>name.endsWith('.png')).map(name=>name.slice(0,-4)))},
    plugins:[{name:'crowd-entry',resolveId(id){if(id.endsWith(entry))return '\0'+entry},
      load(id){if(id==='\0'+entry)return ['assets','animation','graphics','scenes']
        .map(name=>'export * as '+name+' from "/src/'+name+'/index.ts";').join('\n')}}],
    build:{write:false,minify:true,lib:{entry,formats:['es']},
      rollupOptions:{output:{inlineDynamicImports:true}}}
  });
  const chunks=[output].flat().flatMap(x=>x.output).filter(x=>x.type==='chunk');
  if(chunks.length!==1)throw Error('Expected a single benchmark bundle');
  return chunks[0].code;
}

// Collect only main-thread GC pauses fully or partially inside the measured rAF window.
export function pauses(events){
  const start=events.find(e=>e.name==='crowd-begin');
  if(!start)return null;
  const thread=events.filter(e=>e.pid===start.pid&&e.tid===start.tid);
  const end=thread.find(e=>e.name==='crowd-end'&&e.ts>start.ts);
  if(!end)return null;
  const times=thread.filter(e=>['MinorGC','MajorGC'].includes(e.name)&&e.ph==='X')
    .map(e=>(Math.min(end.ts,e.ts+e.dur)-Math.max(start.ts,e.ts))/1000).filter(t=>t>0);
  return {count:times.length,totalMs:times.reduce((a,b)=>a+b,0),maxMs:Math.max(0,...times)};
}
export async function traceGC(page){
  const client=await page.context().newCDPSession(page);
  const events=[];
  client.on('Tracing.dataCollected',({value})=>{
    for(const e of value)if(['MinorGC','MajorGC','crowd-begin','crowd-end'].includes(e.name))events.push(e);
  });
  await client.send('Tracing.start',{categories:'-*,v8,blink.user_timing',transferMode:'ReportEvents'});
  return async()=>{
    const done=new Promise(resolve=>client.once('Tracing.tracingComplete',resolve));
    await client.send('Tracing.end');
    await done;
    await client.detach();
    return pauses(events);
  };
}
