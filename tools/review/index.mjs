import { createServer, runnerImport } from 'vite';
import { resolve } from 'node:path';

const [op = 'serve', id, ...steps] = process.argv.slice(2);
if (op === 'serve') {
  const server = await createServer({
    define: { 'import.meta.env.VITE_ISOLATED_REVIEW': 'true' },
    server: { host: '127.0.0.1', port: 5220, strictPort: true, open: false },
    plugins: [
      {
        name: 'local-story-review',
        apply: 'serve',
        transformIndexHtml: {
          order: 'pre',
          handler(html, ctx) {
            return ctx.path === '/index.html'
              ? html.replace("import('/src/main.ts')", "import('/tools/review/play.js')")
              : html;
          },
        },
      },
    ],
  });
  await server.listen();
  console.log('剧情验收 http://127.0.0.1:5220/tools/review/');
} else if (op === 'quest') {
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
} else {
  const { stages, prepare } = (await runnerImport(resolve('tools/review/stages.js'), { configFile: false }))
    .module;
  if (op === 'list') console.log(JSON.stringify(stages, null, 2));
  else if (op === 'run' || op === 'check') {
    const { run } = await import('./simulate.mjs');
    for (const entry of op === 'check' ? stages : [{ id }]) {
      const start = prepare(entry.id);
      const interactions = { wake: 1, report: 3, door: 5, aila: 6, seal: 8, dungeon: 8, finale: 9 };
      const plan =
        entry.id === 'canvas'
          ? ['auto']
          : Object.hasOwn(interactions, entry.id)
            ? ['5', 'e', 'auto']
            : entry.id === 'bridge'
              ? ['60']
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
              ({ room: 'explore', canvas: 'transition', awaken: 'fall', recognize: 'fall' }[entry.id] ??
                entry.id))
        )
          throw Error(entry.id + ' 检查点错误');
        if (entry.id === 'canvas') {
          const checkpoints = [...new Set(trace.map((t) => t.checkpoint).filter(Boolean))];
          if (
            checkpoints.join() !== 'transition,fall,bridge,after,escort,guild' ||
            last.stage !== 1 ||
            !last.bridge ||
            last.coin !== 20 ||
            !trace.some((t) => t.speaker === '米拉')
          )
            throw Error('开场流程未完成 ' + JSON.stringify(last));
        }
        if (entry.id === 'bridge' && (last.bridge || last.checkpoint !== 'bridge'))
          throw Error('未操作时不能自行补桥');
        if (Object.hasOwn(interactions, entry.id) && last.stage !== interactions[entry.id])
          throw Error(entry.id + ' 未到达目标阶段');
        if (entry.id === 'finale' && last.mode !== 'ending') throw Error('未进入终章');
        if (entry.id === 'dungeon' && last.area === first.area) throw Error('未进入地牢');
      }
      console.log(JSON.stringify({ id: entry.id, trace }));
    }
  } else throw Error('用法 pnpm review [serve | list | run <起点> [auto | 等待帧数 | 按键 ...] | check]');
}
