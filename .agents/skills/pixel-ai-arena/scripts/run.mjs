import {spawnSync} from 'node:child_process';
const [op,...args]=process.argv.slice(2);
if(op==='replay'){
  if(args.length&&!(args.length===1&&args[0]==='latest'))throw Error('使用 replay 或 replay latest');
  if(args.length){
    const {existsSync}=await import('node:fs');
    if(!existsSync('.verify/arena/latest.replay.json'))throw Error('先运行 pnpm arena run party');
  }
  const p=spawnSync('pnpm',args.length?['exec','vite','--host','127.0.0.1','--port','5192','--strictPort','--open','/tools/replay/?example=latest']:['replay'],{stdio:'inherit'});
  if(p.error)throw p.error;
  process.exitCode=p.status??1;
}else{
  if(op==='run'){
    if(!args[0]||args[0].startsWith('--'))throw Error('需要预设名或场景 JSON');
    process.argv.splice(2,1);
  }
  await import('./simulate.mjs');
}
