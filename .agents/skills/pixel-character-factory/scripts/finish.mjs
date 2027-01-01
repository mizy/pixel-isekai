import {join,resolve} from 'node:path';
import {copyFileSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {request} from './native.mjs';
import {register} from './create.mjs';
import {withStudio} from './verify.mjs';

export async function finish(batch,publish){
  const {sheet,portrait,profile,root}=batch;
  const {id}=profile;
  const source=join(root,'source');
  mkdirSync(source,{recursive:true});
  const journal=join(root,'journal.json');
  function record(step,data){
    const log=JSON.parse(readFileSync(journal));
    log.events.push({step,time:new Date().toISOString(),...data});
    writeFileSync(journal,JSON.stringify(log,null,2));
  }
  if(sheet)copyFileSync(sheet,join(source,'turnaround.png'));
  if(portrait)copyFileSync(portrait,join(source,'dialogue.png'));
  const build=fileURLToPath(new URL('build.mjs',import.meta.url));
  let run;
  try{run=execFileSync(process.execPath,[build,id,'--create','--verify-only'],{
    encoding:'utf8',env:{...process.env,RESIDENT_BATCH_SOURCE:source},timeout:300000
  }).split(' {')[0].trim();
  }catch(error){
    if(profile.standing&&String(error.stderr).includes('RESIDENT_BINDING_REJECTED'))error.retry='binding';
    throw error;
  }
  record('built',{run});
  console.log('BUILT',run);
  if(profile.standing||process.env.RESIDENT_IMAGE_COMMAND==='codex'){
    const review=request({kind:'review',stage:'animation',run,pixelDiff:profile.standing?join(run,'pixel-diff'):undefined,proof:join(run,'proof.png'),comparison:profile.standing?join(run,'comparison.png'):undefined,portrait});
    record('visual-review',review);
    if(review.pass!==true)throw Object.assign(Error(review.notes||'美术审查未通过'),{
      retry:review.target==='portrait'&&portrait?'portrait':profile.standing?'binding':'sheet'
    });
  }
  const {qualify}=await import('./quality.mjs');
  const metrics=await qualify(run,profile).catch(error=>{
    if(error.code==='ERR_ASSERTION')error.retry=portrait&&error.message.startsWith('多视图特征不一致 15 →')?'portrait':profile.standing?'binding':'sheet';
    throw error;
  });
  record('quality',metrics);
  const evidence=await withStudio(check=>check('check.mjs',[id,'--candidate']),{[id]:run});
  writeFileSync(join(run,'studio.json'),JSON.stringify({evidence}));
  record('studio',{evidence});
  if(publish){
    const {install}=await import('./install.mjs');
    await install(profile,source,run,root);
    record('published',{id});
  }
  register(profile,run);
  console.log('COMPLETE',root);
}
