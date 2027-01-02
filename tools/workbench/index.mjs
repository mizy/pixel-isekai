import {readMix,saveMix} from './audio-mix.mjs';
import { studioFiles, offlinePage } from './studio-server.mjs';
import { qualityFiles } from './quality-server.mjs';
import { catalog, resolveJob } from './catalog.mjs';
import { run, history, result, latest, root } from './run.mjs';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
function serve() {
  let files = studioFiles();
  const quality=qualityFiles();
  let screen;
  const server = createServer(async (req, res) => {
    const reply = (obj, status = 200) => {
      res.writeHead(status, {
        'Content-Type': 'application/json;charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify(obj));
    };
    try {
      const host = '127.0.0.1:' + server.address().port;
      if (req.headers.host !== host) return reply({ error: '本机访问' }, 403);
      if(req.url==='/life-config'||req.url==='/line-config'){
        const store=await import('./life-store.mjs');
        const lifeStore=req.url==='/line-config'?store.lineStore:store.lifeStore;
        if(req.method==='GET')return reply(await lifeStore());
        if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')
          return reply({error:'仅允许本机工作台保存'},403);
        const config=await lifeStore(req);
        files=studioFiles();
        return reply(config);
      }
      if(req.url==='/audio-mix'){
        if(req.method==='GET')return reply(readMix());
        if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')
          return reply({error:'仅允许本机工作台保存'},403);
        const config=await saveMix(req);
        files=studioFiles();
        return reply(config);
      }
      if (req.method === 'GET') {
        if(req.url==='/actor-inventory')return reply((await import('./actor-inventory.mjs')).actorInventory());
        if(req.url==='/screen-host'){
          screen??=import('./screen.mjs').then(m=>m.screenHost(server)).catch(error=>{screen=null;throw error});
          return reply(await screen);
        }
        if (quality(req.url,res)) return;
        if (await files(req.url, res)) return;
        if (req.url === '/history') return reply(history());
        if (req.url.startsWith('/result/')) {
          const key = req.url.slice(8),
            item = history().find((r) => r.run === key);
          if (item) return reply(item.ok ? result(key) : item);
        }
      }
      return reply({ error: '未知入口' }, 404);
    } catch (e) {
      return reply({ error: e.message }, 400);
    }
  });
  server.listen(Number(process.env.STUDIO_PORT || 5219), '127.0.0.1', () => {
    const origin='http://127.0.0.1:'+server.address().port;
    console.log(origin);
    // Optional migration for sessions with old bookmarks. No game or assets served here.
    if(process.env.STUDIO_REVIEW_REDIRECT){
      const redirect=createServer((req,res)=>{
        const id=new URL(req.url,'http://127.0.0.1').searchParams.get('at');
        const hash=id&&/^[a-z0-9-]+$/.test(id)?'#'+id:'';
        res.writeHead(302,{Location:origin+'/review'+hash,'Cache-Control':'no-store'}).end();
      });
      redirect.listen(Number(process.env.STUDIO_REVIEW_REDIRECT),'127.0.0.1');
      server.once('close',()=>redirect.close());
    }
  });
}
const [op = 'serve', id, value] = process.argv.slice(2);
const log = (x) => console.log(JSON.stringify(x));
if (op === 'serve') serve();
else if (op==='skill-draft') log((await import('./skill-register.mjs')).draftSkill(id,value));
else if (op==='skill-proof') log((await import('./skill-proof.mjs')).proveSkills(id));
else if (op==='skill-check'||op==='skill-register') log((await import('./skill-register.mjs')).registerSkill(id,op==='skill-register'));
else if (op === 'motions') log((await import('../art/hero-four/library.mjs')).library());
else if (['batch', 'retry', 'activate', 'snapshot'].includes(op)) {
  const { batch, activate, active } = await import('./batch.mjs');
  if (op === 'activate') log(activate(id).map((x) => x.run));
  else if (op === 'snapshot') {
    const items = active();
    if (!items.length) throw Error('No active batch');
    const file = join(root, 'snapshot-' + Date.now() + '.html');
    writeFileSync(file, await offlinePage(items), { flag: 'wx' });
    log({ file });
  } else {
    const record = await batch(op === 'retry' ? id : JSON.parse(readFileSync(id)));
    log(record);
    if (!record.complete) process.exitCode = 1;
  }
} else if (op === 'actors') {
  for (const value of ['hero', 'mira', 'broken_thread_knight', 'bristle_boar', 'stride']) {
    const receipt = await run('actor', value);
    log(receipt);
    if (!receipt.ok) process.exitCode = 1;
  }
} else if (op === 'trials') {
  if (!id) throw Error('Missing output directory');
  const { mkdirSync } = await import('node:fs');
  mkdirSync(id);
  log(await (await import('./trials.mjs')).trials(id));
} else if (op === 'list') log(catalog);
else if (op === 'history') log(history());
else if (op === 'inspect') log(result(id));
else if (op === 'run' || op === 'all') {
  for (const item of op === 'all' ? catalog : [resolveJob(id, value)]) {
    const receipt = await run(item.id, item.value);
    log(receipt);
    if (!receipt.ok) process.exitCode = 1;
  }
} else if (op === 'export') {
  if (latest().length !== catalog.length) throw Error('请先完成九个实例');
  const file = join(root, 'Pixel-Studio-' + Date.now() + '.html');
  writeFileSync(file, await offlinePage(latest()), { flag: 'wx' });
  log({ file });
} else throw Error('未知操作');
