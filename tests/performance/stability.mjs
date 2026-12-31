import { pathToFileURL } from 'node:url';

export function batchCount(value = '3') {
  const count = Number(value);
  if (!Number.isSafeInteger(count) || count < 3) throw Error('STABILITY_BATCHES must be an integer >= 3');
  return count;
}

export function cpuP95(samples) {
  if (!samples.length || samples.some(ms => !Number.isFinite(ms) || ms < 0)) throw Error('invalid CPU samples');
  const sorted = [...samples].sort((a, b) => a - b);
  return Number(sorted[Math.ceil(sorted.length * 0.95) - 1].toFixed(3));
}

export function assess({ backend, batches, recovery, errors }, expected) {
  const failures = [];
  if (backend !== 'webgpu') failures.push('initial backend');
  if (batches.length !== batchCount(expected)) failures.push('incomplete batches');
  if (errors.length) failures.push('browser errors');
  if (recovery?.reason !== 'destroyed' || recovery.renderer !== 'webgpu' || recovery.canvases !== 2 ||
      recovery.mode !== 'play' || recovery.scene !== 'world' || !recovery.moved) failures.push('recovery');
  for (const [i, batch] of batches.entries()) {
    if (batch.hits !== 1 || !(batch.waveDraws > 0) || !(batch.sparks > 0) || !(batch.cameraPx > 1) ||
        !(batch.frames >= 20) || !Number.isFinite(batch.cpuP95Ms) || batch.cpuP95Ms <= 0)
      failures.push('batch ' + (i + 1));
    for (const type of ['buffers', 'textures']) {
      const { created, destroyed, live, peak } = batch[type];
      const before = batches[i - 1]?.[type];
      if (![created, destroyed, live, peak].every(n => Number.isSafeInteger(n) && n >= 0) ||
          !created || !peak || peak < live || peak > created || live !== created - destroyed ||
          (before && (created < before.created || destroyed < before.destroyed || peak < before.peak)))
        failures.push(type + ' counters ' + (i + 1));
      if (before && live > before.live) failures.push(type + ' growth ' + (i + 1));
    }
  }
  return { ok: !failures.length, failures };
}

// Serialized by Playwright. Keep resource identity weak so the observer cannot pin allocations.
function installProbe() {
  function track(create, prototype) {
    const seen = new WeakSet();
    const freed = new WeakSet();
    const counts = { created: 0, destroyed: 0, live: 0, peak: 0 };
    const allocate = GPUDevice.prototype[create];
    GPUDevice.prototype[create] = function (...args) {
      const item = allocate.apply(this, args);
      if (!seen.has(item)) {
        seen.add(item);
        counts.created++;
        counts.peak = Math.max(counts.peak, ++counts.live);
      }
      return item;
    };
    const destroy = prototype.destroy;
    prototype.destroy = function (...args) {
      const result = destroy.apply(this, args);
      if (seen.has(this) && !freed.has(this)) {
        freed.add(this);
        counts.destroyed++;
        counts.live--;
      }
      return result;
    };
    return counts;
  }

  const probe = window.stabilityProbe = {
    buffers: track('createBuffer', GPUBuffer.prototype),
    textures: track('createTexture', GPUTexture.prototype),
    waveDraws: 0, sparks: 0,
  };
  const request = GPUAdapter.prototype.requestDevice;
  GPUAdapter.prototype.requestDevice = async function (...args) {
    const device = await request.apply(this, args);
    probe.latestDevice = device;
    device.addEventListener('uncapturederror', e => console.error(e.error.message));
    return device;
  };

  // Identify the actual shockwave pass, including reuse of pipelines compiled during warmup.
  const modules = new WeakSet();
  const pipelines = new WeakSet();
  const passes = new WeakSet();
  const compile = GPUDevice.prototype.createShaderModule;
  GPUDevice.prototype.createShaderModule = function (desc) {
    const module = compile.call(this, desc);
    if (desc.code.includes('ShockwaveUniforms')) {
      modules.add(module);
      probe.device = this;
    }
    return module;
  };
  for (const name of ['createRenderPipeline', 'createRenderPipelineAsync']) {
    const create = GPUDevice.prototype[name];
    GPUDevice.prototype[name] = function (desc) {
      const result = create.call(this, desc);
      if (modules.has(desc.fragment?.module) || modules.has(desc.vertex.module)) {
        if (name === 'createRenderPipelineAsync') return result.then(p => {
          pipelines.add(p);
          return p;
        });
        pipelines.add(result);
      }
      return result;
    };
  }
  const pass = GPURenderPassEncoder.prototype;
  const bind = pass.setPipeline;
  pass.setPipeline = function (pipeline) {
    bind.call(this, pipeline);
    if (pipelines.has(pipeline)) passes.add(this);
    else passes.delete(this);
  };
  for (const name of ['draw', 'drawIndexed']) {
    const draw = pass[name];
    pass[name] = function (...args) {
      draw.apply(this, args);
      if (passes.has(this)) probe.waveDraws++;
      if (name === 'draw' && args[0] === 4 && args[1] === 64) probe.sparks++;
    };
  }

  const raf = window.requestAnimationFrame.bind(window);
  probe.next = () => new Promise(resolve => raf(resolve));
  probe.cpu = new Map();
  window.requestAnimationFrame = callback => raf(time => {
    const start = performance.now();
    try {
      callback.call(window, time);
    } finally {
      probe.cpu.set(time, (probe.cpu.get(time) ?? 0) + (performance.now() - start));
    }
  });
}

async function cycle() {
  const g = window.__pixelIsekai.game;
  const p = window.stabilityProbe;
  const check = scene => {
    if (g.activeSceneId() !== scene || document.body.dataset.renderer !== 'webgpu' || g.mode !== 'play')
      throw Error('expected WebGPU play in ' + scene);
  };
  async function frames(n, scene = 'world') {
    for (let i = 0; i < n; i++) await p.next();
    check(scene);
  }
  p.cpu.clear();
  await frames(2);
  g.debugWarp(200, 200);
  await frames(5);
  const { x, y } = g.cam;
  g.debugWarp(188, 70);
  await frames(6);
  const distance = Math.hypot(g.cam.x - x, g.cam.y - y);
  if (!(distance > 1)) throw Error('camera did not move');
  g.debugWarp(200, 200);
  await frames(6);
  g.monsters = [];
  g.player.dir = 'right';
  g.actions.lock(g.debugSpawnMonster('goblin', 30, 0, 500));
  const { waveDraws, sparks } = p;
  let hits = 0;
  const off = g.onFireHit(() => hits++);
  try {
    g.castFireball();
    const end = performance.now() + 4500;
    while (!hits || p.waveDraws === waveDraws || p.sparks === sparks) {
      if (performance.now() > end) throw Error('missing fire hit, shockwave or sparks');
      await frames(1);
    }
    await frames(8);
    g.debugEnterDungeon();
    await frames(10, 'dungeon');
    g.debugExitDungeon();
    await frames(3);
    g.debugWarp(200, 200);
    await frames(24);
    await p.device.queue.onSubmittedWorkDone();
    check('world');
    if (hits !== 1) throw Error('unexpected hit count ' + hits);
    return {
      hits, waveDraws: p.waveDraws - waveDraws, sparks: p.sparks - sparks,
      cameraPx: Math.round(distance), buffers: p.buffers, textures: p.textures,
      samples: [...p.cpu.values()],
    };
  } finally {
    off();
  }
}

async function loseDevice(page) {
  const firstLoss = await page.evaluate(async () => {
    const { device } = window.stabilityProbe;
    device.destroy();
    return (await device.lost).reason;
  });
  if (firstLoss !== 'destroyed') throw Error('Unexpected first loss');
  await page.waitForFunction(() => document.body.dataset.rendererRecovery === 'ready' &&
    document.body.dataset.renderer === 'webgpu' &&
    window.stabilityProbe.latestDevice !== window.stabilityProbe.device, null, {timeout:8000});
  const reason = await page.evaluate(async () => {
    const device=window.stabilityProbe.latestDevice;
    device.destroy();
    return (await device.lost).reason;
  });
  await page.waitForFunction(() => document.body.dataset.renderer === 'none' &&
    document.body.dataset.rendererRecovery === 'failed', null, {timeout:4000});
  if (await page.locator('#app canvas').count()) throw Error('Expected paused display');
  await page.click('#retry');
  await page.waitForSelector('body[data-ready][data-renderer=webgpu]');
  return page.evaluate(async reason => {
    const g = window.__pixelIsekai.game;
    const { x, y } = g.cam;
    g.debugWarp(188, 70);
    for (let i = 0; i < 12; i++) await window.stabilityProbe.next();
    return {
      reason, renderer: document.body.dataset.renderer, canvases: document.querySelectorAll('canvas').length,
      mode: g.mode, scene: g.activeSceneId(), moved: Math.hypot(g.cam.x - x, g.cam.y - y) > 1,
    };
  }, reason);
}

async function run(report, count, signal) {
  const { preview } = await import('vite');
  const { chromium } = await import('playwright-core');
  const server = await preview({ build:{outDir:process.env.STABILITY_DIST || 'dist'}, logLevel: 'silent', preview: { host: '127.0.0.1', port: 0, open: false } });
  let browser;
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    signal.throwIfAborted();
    signal.addEventListener('abort', () => browser.close().catch(() => {}), { once: true });
    report.chrome = browser.version();
    const mobile=process.env.STABILITY_MOBILE==='1'
    const page = await browser.newPage({viewport: mobile?{width:844,height:390}:{width:960,height:540},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1})
    report.viewport=page.viewportSize()
    report.mobileEmulation=mobile
    const started=performance.now()
    const error = message => {
      if (report.errors.length < 5) report.errors.push(message.slice(0, 300));
    };
    page.on('pageerror', e => error(e.message));
    page.on('requestfailed', r => error(r.url() + ' ' + r.failure()?.errorText));
    page.on('response', r => { if (r.status() >= 400) error(r.status() + ' ' + r.url()); });
    page.on('console', m => {
      if (['warning', 'error', 'assert'].includes(m.type()) ||
          /ValidationError|while still bound|Error while parsing/.test(m.text())) error(m.text());
    });
    await page.addInitScript(installProbe);
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForFunction(() => window.__pixelIsekai);
    await page.evaluate(() => window.__pixelIsekai.game.debugNewGame(0, true));
    await page.waitForFunction(() => document.body.dataset.renderer === 'webgpu', null, { timeout: 8000 });
    report.backend = 'webgpu';
    report.readyMs=Math.round(performance.now()-started)
    report.transferBytes=await page.evaluate(()=>performance.getEntriesByType('resource').reduce((n,e)=>n+e.transferSize,0))
    for (let i = -2; i < count; i++) {
      const { samples, ...metrics } = await page.evaluate(cycle);
      if (i >= 0) report.batches.push({ ...metrics, frames: samples.length, cpuP95Ms: cpuP95(samples) });
    }
    report.elapsedMs=Math.round(performance.now()-started);
    report.recovery = await loseDevice(page);
    await page.close();
  } finally {
    try { await browser?.close(); } finally { await server.close(); }
  }
}

async function main() {
  const report = { batches: [], errors: [], ok: false };
  const controller = new AbortController();
  let deadline;
  let timer;
  try {
    const count = batchCount(process.env.STABILITY_BATCHES);
    const budget = 88000 + (count - 3) * 12000;
    if (budget > 2147483647) throw Error('batch budget exceeds timer range');
    deadline = setTimeout(() => controller.abort(), budget - 4000);
    timer = setTimeout(() => {
      console.log(JSON.stringify({ ...report, failures: ['timeout'] }));
      process.exit(1);
    }, budget);
    await run(report, count, controller.signal);
    controller.signal.throwIfAborted();
    Object.assign(report, assess(report, count));
  } catch (e) {
    report.failures = [controller.signal.aborted ? 'timeout' : String(e).slice(0, 450)];
  } finally {
    clearTimeout(deadline);
    clearTimeout(timer);
  }
  console.log(JSON.stringify(report));
  if (!report.ok) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
