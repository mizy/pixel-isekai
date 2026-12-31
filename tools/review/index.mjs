import {runnerImport} from 'vite';
import {resolve} from 'node:path';
const [op,id,...steps]=process.argv.slice(2);
if(op!=='quest')throw Error('用法 pnpm review quest <候选 ID> [stage=N] [at=节点] [事件 ...]');
const {submissions}=await import('../workbench/submissions.mjs');
const {items,errors}=submissions();
const matches=items.filter(r=>r.id==='quest' && (r.run===id || r.value===id));
if(matches.length!==1) throw Error('请指定唯一支线候选 '+id+' '+errors.join(' '));
const {sideRoute}=(await runnerImport(resolve('src/quests/index.ts'),{configFile:false})).module;
const route=sideRoute(matches[0].preview.config);
let state=route.start, stage=route.minStage;
const trace=[{id:state}];
for (const event of steps){
  if(event.startsWith('at=')) state=route.step(event.slice(3)).id;
  else if(event.startsWith('stage=')) stage=Number(event.slice(6));
  else {
    const out=route.advance(state,event,stage);
    state=out.id;
    trace.push({stage,event,...out});
  }
}
console.log(JSON.stringify({id,state,trace}));
