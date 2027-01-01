import { runnerImport } from 'vite';
import { resolve } from 'node:path';

const [op = 'serve', id, ...steps] = process.argv.slice(2);
if (op === 'serve') {
  await import('./index.mjs');
} else if (op === 'quest') {
  const {submissions}=await import('./submissions.mjs');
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
} else {
  const { stages, prepare } = (await runnerImport(resolve('tools/workbench/review-stages.js'), { configFile: false }))
    .module;
  if (op === 'list') console.log(JSON.stringify(stages, null, 2));
  else if (op === 'run' || op === 'check') {
    const { run } = await import('./review-simulation.mjs');
    for (const entry of op === 'check' ? stages : [{ id }]) {
      const start = prepare(entry.id);
      const interactions = { wake: 1, report: 3, door: 5, aila: 6, seal: 8, dungeon: 8, finale: 9 };
      const plan =
        entry.id==='bridge'?['5','e','auto']:entry.id === 'canvas'
          ? ['auto']
          : Object.hasOwn(interactions, entry.id)
            ? ['5', 'e', 'auto']
            : ['1'];
      const trace = run(start, op === 'check' ? plan : steps);
      if (op === 'check') {
        const first = trace[0],
          last = trace.at(-1);
        if (entry.stage !== undefined && (first.stage !== entry.stage || first.mode !== 'play'))
          throw Error(entry.id + ' 起点错误');
        if (
          entry.stage === undefined &&
          (first.mode !== 'prologue' ||
            first.checkpoint !==
              ({ room: 'explore', canvas: 'transition', 'tavern-door':'door' }[entry.id] ??
                entry.id))
        )
          throw Error(entry.id + ' 检查点错误');
        if (entry.id === 'canvas') {
          const checkpoints = [...new Set(trace.map((t) => t.checkpoint).filter(Boolean))];
          if (
            checkpoints.join() !== ['transition',...stages.filter(s=>s.stage===undefined).slice(2).map(s=>s.id==='tavern-door'?'door':s.id)].join() ||
            last.stage !== 1 ||
            last.bridge ||
            last.coin !== 20 ||
            !trace.some((t) => t.speaker === '米拉')
          )
            throw Error('开场流程未完成 ' + JSON.stringify(last));
        }
        if(entry.id==='bridge'&&(first.bridge||!last.bridge))throw Error('小满补桥未按剧情触发');
        if(entry.stage===undefined&&trace.some(t=>t.bridge))throw Error('新版演出不应自动补桥');
        if (Object.hasOwn(interactions, entry.id) && last.stage !== interactions[entry.id])
          throw Error(entry.id + ' 未到达目标阶段');
        if (entry.id === 'finale' && last.mode !== 'ending') throw Error('未进入终章');
        if (entry.id === 'dungeon' && last.area === first.area) throw Error('未进入地牢');
      }
      console.log(JSON.stringify({ id: entry.id, trace }));
    }
  } else throw Error('用法 pnpm review [serve | list | run <起点> [auto | 等待帧数 | 按键 ...] | check]');
}
