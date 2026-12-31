import { catalog, resolveJob } from './catalog.mjs';
import { run, history, result, latest, root } from './run.mjs';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
function page(live, items = latest()) {
  const json = JSON.stringify({ live, catalog, items }).replaceAll('<', '\\u003c');
  return read('shell.html')
    .replace('/*DATA*/', () => json)
    .replace('/*APP*/', () => read('ui.js'));
}
function serve() {
  let active = false;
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
      if (req.method === 'GET') {
        if (req.url === '/') {
          res.writeHead(200, {
            'Content-Type': 'text/html;charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Frame-Options': 'DENY',
          });
          return res.end(page(true));
        }
        if (req.url === '/history') return reply(history());
        if (req.url.startsWith('/result/')) {
          const key = req.url.slice(8),
            item = history().find((r) => r.run === key);
          if (item) return reply(item.ok ? result(key) : item);
        }
      }
      if (req.url !== '/run' || req.method !== 'POST') return reply({ error: '未知入口' }, 404);
      if (req.headers.origin !== 'http://' + host || req.headers['content-type'] !== 'application/json')
        return reply({ error: '来源不匹配' }, 403);
      if (active) return reply({ error: '另一个任务正在运行' }, 409);
      let body = '';
      for await (const part of req) {
        body += part;
        if (body.length > 2048) throw Error('参数过长');
      }
      const { id, value } = JSON.parse(body);
      resolveJob(id, value);
      if (active) return reply({ error: '工作台忙' }, 409);
      active = true;
      try {
        const r = await run(id, value);
        return reply(r.ok ? result(r.run) : r, r.ok ? 200 : 422);
      } finally {
        active = false;
      }
    } catch (e) {
      return reply({ error: e.message }, 400);
    }
  });
  server.listen(Number(process.env.STUDIO_PORT || 5219), '127.0.0.1', () =>
    console.log('http://127.0.0.1:' + server.address().port),
  );
}
const [op = 'serve', id, value] = process.argv.slice(2);
const log = (x) => console.log(JSON.stringify(x));
if (op === 'serve') serve();
else if (op === 'motions') log((await import('../art/hero-four/library.mjs')).library());
else if (['batch', 'retry', 'activate', 'snapshot'].includes(op)) {
  const { batch, activate, active } = await import('./batch.mjs');
  if (op === 'activate') log(activate(id).map((x) => x.run));
  else if (op === 'snapshot') {
    const items = active();
    if (!items.length) throw Error('No active batch');
    const file = join(root, 'snapshot-' + Date.now() + '.html');
    writeFileSync(file, page(false, items), { flag: 'wx' });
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
  writeFileSync(file, page(false), { flag: 'wx' });
  log({ file });
} else throw Error('未知操作');
