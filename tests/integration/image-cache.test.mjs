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
