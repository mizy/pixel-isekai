import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
import { resolve } from 'node:path';
const load = async (name) =>
  (await runnerImport(resolve('src/assets', name + '.ts'), { configFile: false })).module;
const { createImageCache } = await load('cache/images');
const { createImageBatch } = await load('loading/images');
const image = () => ({ naturalWidth: 2, naturalHeight: 2 });

test('batch release does not abort a shared atlas, final release cancels outstanding work', async () => {
  const jobs = [];
  const cache = createImageCache((url, signal) => new Promise((resolve) => jobs.push({ signal, resolve })));
  const a = createImageBatch(cache),
    b = createImageBatch(cache);
  const first = a.loadImage('actor'),
    second = b.loadImage('actor');
  a.release();
  a.release();
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].signal.aborted, false);
  jobs[0].resolve(image());
  assert.equal(await first, await second);
  const late = b.loadImage('outfit');
  b.release();
  assert.equal(jobs[1].signal.aborted, true);
  const replacement = cache.acquire('outfit');
  jobs[1].resolve(image());
  await assert.rejects(late, { name: 'AbortError' });
  jobs[2].resolve(image());
  await replacement.ready;
  const again = cache.acquire('outfit');
  assert.equal(await again.ready, await replacement.ready);
  again.release();
  replacement.release();
  await assert.rejects(b.loadImage('other'), { name: 'AbortError' });
});

test('idle budget evicts oldest unused image only, failed images can be retried', async () => {
  let calls = 0;
  const cache = createImageCache(async () => {
    if (++calls === 1) throw new Error('missing');
    return image();
  }, 16);
  const batch = createImageBatch(cache);
  assert.equal(await batch.loadOptional('hero'), null);
  const hero = await batch.loadFirst(['hero']);
  for (const name of ['one', 'two', 'one']) {
    const ref = cache.acquire(name);
    await ref.ready;
    ref.release();
  }
  assert.equal(await batch.loadImage('hero'), hero);
  assert.equal(calls, 5);
  batch.release();
  const hit = cache.acquire('hero');
  assert.equal(await hit.ready, hero);
  hit.release();
  assert.throws(() => createImageCache(async () => image(), -1), RangeError);
});

test('a cold start only starts 16 image deadlines per library and drains the rest in order', async () => {
  const jobs = [];
  let active = 0;
  const cache = createImageCache((url, signal) => new Promise((resolve, reject) => {
    ++active;
    jobs.push({
      url, signal,
      finish() { --active; resolve(image()); },
      fail() { --active; reject(new Error('missing')); },
    });
  }));
  const refs = Array.from({ length: 350 }, (_, i) => cache.acquire('sheet-' + i));
  assert.equal(jobs.length, 16);
  const copy = cache.acquire('sheet-16');
  refs[16].release();
  assert.equal(refs[16].ready, copy.ready);
  const elsewhere = createImageCache(async () => image()).acquire('sheet-16');
  await elsewhere.ready;
  elsewhere.release();

  const missing = assert.rejects(refs[3].ready, /missing/);
  jobs[3].fail();
  await missing;
  assert.equal(jobs[16].url, 'sheet-16');
  assert.equal(jobs[16].signal.aborted, false);
  for (const [i, ref] of refs.entries()) {
    if (i === 3) continue;
    assert.ok(active <= 16);
    assert.equal(jobs[i].url, 'sheet-' + i);
    jobs[i].finish();
    await ref.ready;
    ref.release();
  }
  copy.release();
  refs[3].release();
  assert.equal(active, 0);
  assert.equal(jobs.length, refs.length);
});

test('closing a batch drops pending reads before their first network request and frees active slots', async () => {
  const requests = [];
  const cache = createImageCache((url, signal) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    requests.push({ url, resolve });
  }));
  const old = createImageBatch(cache);
  const pending = Array.from({ length: 64 }, (_, i) => old.loadImage('npc' + i));
  const stopped = Promise.all(pending.map(p => assert.rejects(p, { name: 'AbortError' })));
  old.release();
  const fresh = cache.acquire('npc50');
  await stopped;
  assert.equal(requests.length, 17);
  assert.equal(requests[16].url, 'npc50');
  requests[16].resolve(image());
  await fresh.ready;
  fresh.release();
});

test('release during a slot handoff cannot start a stale image or strand the next one', async () => {
  const requests = [];
  const cache = createImageCache(url => new Promise(resolve => requests.push({ url, resolve })));
  const refs = Array.from({ length: 18 }, (_, i) => cache.acquire('skin' + i));
  const stopped = assert.rejects(refs[16].ready, { name: 'AbortError' });
  requests[0].resolve(image());
  // After the reader returns a slot, before the queued continuation resumes.
  queueMicrotask(refs[16].release);
  await stopped;
  assert.equal(requests.length, 17);
  assert.equal(requests[16].url, 'skin17');
  for (const request of requests.slice(1)) request.resolve(image());
  await Promise.all(refs.filter((_, i) => i !== 16).map(ref => ref.ready));
  for (const ref of refs) ref.release();
});
