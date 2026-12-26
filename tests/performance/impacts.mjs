// Run against an existing production build: node tests/performance/impacts.mjs
// Supply a dedicated, disposable Playwright page for a forwarded device preview:
// await runImpacts(page, url, { device: 'physical-phone' })
import { pathToFileURL } from 'node:url';

const counts = [0, 1, 10];

export function frameStats(intervals) {
  if (intervals.length < 20 || intervals.some(ms => !Number.isFinite(ms) || ms <= 0))
    throw Error('invalid frame intervals');
  const sorted = [...intervals].sort((a, b) => a - b);
  const n = sorted.length;
  const median = (sorted[Math.floor((n - 1) / 2)] + sorted[Math.floor(n / 2)]) / 2;
  return {
    frames: n,
    medianMs: Number(median.toFixed(3)),
    p95Ms: Number(sorted[Math.ceil(n * 0.95) - 1].toFixed(3)),
  };
}

export function summarizeImpact(sample, expected) {
  const { casts, events, hpLost, startTick, endTick, intervals, particles, environment, seedSignature } = sample;
  if (!counts.includes(expected) || casts !== expected || events.length !== expected)
    throw Error(`expected ${expected}, observed ${casts} fireballs and ${events.length} hits`);
  if (!Number.isSafeInteger(startTick) || !Number.isSafeInteger(endTick) || endTick <= startTick)
    throw Error('simulation did not advance');
  const first = events[0];
  if (new Set(events.map(e => e.id)).size !== expected || events.some(e =>
    !Number.isSafeInteger(e.id) || !Number.isSafeInteger(e.targetId) || e.element !== 'fire' || !Number.isSafeInteger(e.tick) ||
    e.tick <= startTick || e.tick > endTick || e.tick !== first.tick || e.frame !== first.frame ||
    !Number.isSafeInteger(e.frame) || e.frame < 0 || e.frame >= intervals.length ||
    !Number.isFinite(e.damage) || e.damage <= 0 || e.targetId !== first.targetId))
    throw Error('expected unique real fire hits on one target in one tick and frame');
  if (hpLost !== events.reduce((sum, e) => sum + e.damage, 0))
    throw Error('target HP delta disagrees with damage');
  if (particles.length !== intervals.length || particles.some(p => !Number.isSafeInteger(p) || p < 0) ||
      (expected && !Math.max(...particles))) throw Error('invalid active particles');
  if (seedSignature.length !== 4 || seedSignature.some(x => !Number.isFinite(x) || x < 0 || x >= 1))
    throw Error('missing game RNG signature');
  if (!['webgpu', 'canvas'].includes(environment.backend) || !environment.targets.length ||
      environment.targets.some(t => !(t.width > 0 && t.height > 0))) throw Error('missing render target');
  return {
    scenario: expected ? 'fireball' : 'no-hit-control',
    casts, hits: events.length, hitTick: first?.tick ?? null, hitFrame: first?.frame ?? null,
    hitIds: events.map(e => e.id), hpLost, startTick, endTick,
    ...frameStats(intervals), peakActiveParticles: Math.max(...particles), environment, seedSignature,
  };
}

export function compareImpacts(samples) {
  if (samples.length !== counts.length) throw Error('incomplete impact series');
  const rows = samples.map((sample, i) => summarizeImpact(sample, counts[i]));
  for (const row of rows.slice(1)) {
    if (JSON.stringify(row.seedSignature) !== JSON.stringify(rows[0].seedSignature))
      throw Error('game RNG startup samples differ');
    if (JSON.stringify(row.environment) !== JSON.stringify(rows[0].environment) || row.frames !== rows[0].frames)
      throw Error('device, resolution, backend, detail or sample length changed');
  }
  return rows;
}

// Serialized into the production page. No synthetic hits, clock overrides or manual simulation steps.
async function measure({ count, frames, impactsOff }) {
  const g = window.__pixelIsekai.game;
  const next = () => new Promise((resolve, reject) => {
    const id = requestAnimationFrame(time => {
      clearTimeout(timer);
      resolve(time);
    });
    const timer = setTimeout(() => {
      cancelAnimationFrame(id);
      reject(Error('no animation frame for 5s'));
    }, 5000);
  });
  const environment = () => ({
    backend: document.body.dataset.renderer, lowDetail: g.lowDetail,
    width: innerWidth, height: innerHeight, dpr: devicePixelRatio, ua: navigator.userAgent,
    targets: [...document.querySelectorAll('canvas')]
      .filter(c => c.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && c.clientWidth && c.clientHeight)
      .map(c => ({ width: c.width, height: c.height })),
  });
  // The bridge exposes streams, not a reseed command. Restart in a fresh document
  // and compare actual draws from all four streams before the first play step.
  g.debugNewGame(0, true);
  if (Boolean(g.suppressImpacts) !== impactsOff) throw Error("impact toggle was not applied");
  const seedSignature = ['combat', 'loot', 'behavior', 'effects'].map(key => g.rng[key]());
  g.debugWarp(200, 200);
  for (let i = 0; i < 30; i++) await next();
  if (!document.body.dataset.renderer) throw Error('missing renderer after warmup');
  const target = g.debugSpawnMonster('goblin', 30, 0, 5000);
  for (let i = 0; i < 30 && g.lockTarget !== target; i++) await next();
  if (g.lockTarget !== target || g.projectiles.length) throw Error('expected isolated locked target');
  let previous = await next();
  const before = environment();
  const events = [], intervals = [], particles = [];
  const hp = target.hp;
  const startTick = g.simTick;
  const off = g.onFireHit(({ id, element, tick, damage, targetId }) => {
    events.push({ id, element, tick, damage, targetId, frame: intervals.length });
  });
  try {
    const start = performance.now();
    for (let i = 0; i < count; i++) g.castFireball();
    const casts = g.projectiles.filter(p => p.owner === 'player' && (p.kind ?? 'fireball') === 'fireball').length;
    for (let i = 0; i < frames; i++) {
      const now = await next();
      if (document.hidden || g.mode !== 'play' || g.activeSceneId() !== 'world' ||
          document.body.dataset.renderer !== before.backend || g.lowDetail !== before.lowDetail ||
          innerWidth !== before.width || innerHeight !== before.height || devicePixelRatio !== before.dpr)
        throw Error('scene or render conditions changed');
      intervals.push(now - previous);
      particles.push(g.particles.size());
      previous = now;
      if (performance.now() - start > 20000) throw Error('frame timeout');
    }
    if (JSON.stringify(before) !== JSON.stringify(environment())) throw Error('render target changed');
    return { casts, events, intervals, particles, hpLost: hp - target.hp, startTick, endTick: g.simTick,
      environment: before, seedSignature };
  } finally {
    off();
  }
}

export async function runImpacts(page, url, { device = 'unverified', frames = 40, impactsOff = false } = {}) {
  if (!['unverified', 'desktop-chrome', 'emulated-phone', 'physical-phone'].includes(device))
    throw Error('unknown device provenance');
  if (!Number.isSafeInteger(frames) || frames < 20 || frames > 600) throw Error('invalid frame count');
  const errors = [], samples = [];
  const record = text => { if (errors.length < 5) errors.push(text.slice(0, 300)); };
  const listeners = {
    pageerror: e => record(e.message),
    requestfailed: r => record(r.url() + ' ' + r.failure()?.errorText),
    response: r => { if (r.status() >= 400) record(r.status() + ' ' + r.url()); },
    console: m => {
      if (['error', 'assert'].includes(m.type()) || /ValidationError|while still bound|Error while parsing/.test(m.text()))
        record(m.text());
    },
  };
  for (const [name, fn] of Object.entries(listeners)) page.on(name, fn);
  try {
    for (const count of counts) {
      const target = new URL(url);
      if (impactsOff) target.searchParams.set('impacts', 'off');
      await page.goto(target.href);
      await page.waitForFunction(() => !!window.__pixelIsekai?.game);
      const sample = await page.evaluate(measure, { count, frames, impactsOff });
      if (sample.intervals.length !== frames) throw Error('incomplete frame window');
      samples.push(sample);
      if (errors.length) throw Error(errors.join(' | '));
    }
    return {
      ok: true, device, deviceSource: 'caller-declared', effectsDisabled: false, impactsOff,
      timing: 'requestAnimationFrame intervals', particleSource: 'active CPU pool per frame',
      targetSource: 'visible canvas backing stores', seedSource: 'fresh game stream signature (combat, loot, behavior, effects)',
      rows: compareImpacts(samples),
    };
  } finally {
    for (const [name, fn] of Object.entries(listeners)) page.off(name, fn);
  }
}

async function main() {
  const { preview } = await import('vite');
  const { chromium } = await import('playwright-core');
  const server = await preview({ logLevel: 'silent', preview: { host: '127.0.0.1', port: 0, open: false } });
  let browser;
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const mobile = process.argv.includes('--emulate-phone');
    const page = await browser.newPage(mobile
      ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }
      : { viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
    const result = await runImpacts(page, server.resolvedUrls.local[0], {
      impactsOff: process.argv.includes('--no-impacts'),
      device: mobile ? 'emulated-phone' : 'desktop-chrome',
    });
    return { ...result, chrome: browser.version(), headless: true };
  } finally {
    try { await browser?.close(); } finally { await server.close(); }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const timeout = setTimeout(() => {
    console.log(JSON.stringify({ ok: false, error: 'impact benchmark timeout' }));
    process.exit(1);
  }, 90000);
  try {
    console.log(JSON.stringify(await main()));
  } catch (e) {
    console.log(JSON.stringify({ ok: false, error: String(e).slice(0, 1200) }));
    process.exitCode = 1;
  } finally {
    clearTimeout(timeout);
  }
}
