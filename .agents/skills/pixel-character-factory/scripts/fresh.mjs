import {resolve,join} from 'node:path';
import {mkdirSync,mkdtempSync,writeFileSync,readFileSync} from 'node:fs';
import {loadBrief} from './create.mjs';
import {prepare,prompt} from './templates.mjs';
import {render} from './render.mjs';

export async function produce(arg,publish=false){
  const profile=loadBrief(arg),{id}=profile;
  mkdirSync('.verify',{recursive:true});
  const root=mkdtempSync(resolve('.verify',id+'-fresh-'));
  console.log('RUN',root);
  const log={profile,cache:false,events:[]};
  function record(step,data={}){
    log.events.push({step,time:new Date().toISOString(),...data});
    writeFileSync(join(root,'journal.json'),JSON.stringify(log,null,2));
  }
  record('start');
  if(profile.body!=='quadruped'){
    const {produceStanding}=await import('./standing-production.mjs');
    return produceStanding(profile,root,record,publish);
  }
  const {finish}=await import('./finish.mjs');
  let reason='';
  for(let i=1;i<=3;i++){
    const dir=join(root,'sheet-'+i);
    mkdirSync(dir);
    const sheet=join(dir,'turnaround.png');
    const brief=prompt(profile)+(reason?' Correct this issue from the last attempt: '+reason:'');
    writeFileSync(join(dir,'prompt.txt'),brief);
    record('generate',{kind:'sheet',i});
    await render(brief,sheet);
    try{
      const {rects}=await prepare(dir,profile);
      writeFileSync(join(dir,'rects.json'),JSON.stringify(rects));
    }catch(error){
      reason=error.message.slice(0,300);
      record('rejected',{kind:'sheet',i,reason});
      if(i===3)throw error;
      continue;
    }
    const batch={sheet,profile,root};
    writeFileSync(join(root,'batch.json'),JSON.stringify(batch,null,2));
    try{return await finish(batch,publish)}
    catch(error){
      reason=error.message.slice(0,300);
      record('failure',{reason});
      if(error.retry!=='sheet'||i===3)throw error;
    }
  }
}
