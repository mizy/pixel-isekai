import { existsSync, mkdirSync, writeFileSync, realpathSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { assemblyPilot } from './scene-pilot.mjs';
import { buildKit } from '../../../../tools/scenes/kit.mjs';
import { auditSceneProp } from './atom-scene-prop.mjs';
import { auditShadowAsset } from './atom-scene-shadow.mjs';
import { validateSceneLayout } from './atom-scene-production.mjs';
import {
  check,
  compare,
  decode,
  hash,
  areaSample,
  score,
  propEvidence,
  projection,
  weights,
} from './scene-metrics.mjs';
import { reader, swaps, spaceProbe, gateFixture, motionProbe } from './scene-probes.mjs';
import { gpuProbe } from './scene-gpu.mjs';

export function options([name, ...args]) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9-]{0,64}$/.test(name ?? '')) throw Error('fresh scene run name required');
  const config = { name, root: process.cwd(), batches: [], p1: false, gate: false };
  for (const arg of args) {
    if (arg === '--p1') config.p1 = true;
    else if (/^--assembly=dot-[a-z0-9-]{1,64}$/.test(arg)) config.assembly = arg.slice(11);
    else if (arg === '--lpips') config.lpips = true;
    else if (arg === '--gate') config.gate = true;
    else if (arg.startsWith('--root=')) config.root = realpathSync(arg.slice(7));
    else if (arg.startsWith('--standard=')) config.standard = realpathSync(arg.slice(11));
    else if (/^--batch=dot-[a-z0-9-]{1,64}$/.test(arg)) config.batches.push(arg.slice(8));
    else throw Error('unknown scene option ' + arg);
  }
  if (!config.batches.length) config.batches = ['dot-town-garden-v2'];
  if (new Set(config.batches).size !== config.batches.length) throw Error('duplicate batch');
  return config;
}
async function native(root, kit) {
  const images = new Map(),
    assets = [],
    cwd = process.cwd();
  // Use the selected checkout's textures with the caller's already imported factory implementation.
  try {
    process.chdir(root);
    const parts = await buildKit(kit, images, assets);
    return { images, parts };
  } finally {
    process.chdir(cwd);
  }
}
async function layoutChecks({ kit, manifest, read, images, out }) {
  const layouts = [];
  if (manifest.layoutSpots) validateSceneLayout(manifest, kit);
  for (const m of kit.modules) {
    const bytes = images.get('kit-' + m.id);
    const key = manifest.layoutSpots ? m.id.split('-').slice(-2).join('-') : m.id;
    const baseline = read('preview/' + key + '.png');
    const { metrics, heat } = compare(await decode(baseline), await decode(bytes));
    writeFileSync(resolve(out, m.id + '-diff.png'), heat);
    layouts.push({
      id: m.id,
      hash: hash(bytes),
      ...metrics,
      ok: metrics.ssim >= 0.97 && metrics.iou >= 0.98 && metrics.color >= 0.95,
    });
  }
  if (!layouts.length) throw Error('missing scene layouts');
  return layouts;
}
async function shadowsFor(item, manifest, read, low, high, bytes) {
  const s = manifest.shadow?.[item.id];
  if (!s) return [];
  if (s.casterSha256 !== hash(bytes)) throw Error('changed shadow caster ' + item.id);
  const rows = [];
  for (const density of [1, 4]) {
    const key = 'art' + density + 'x';
    rows.push(
      auditShadowAsset({
        id: item.id,
        density,
        anchor: item.anchor,
        light: s.lightDirection,
        castRect: s.cast.rect,
        contactRect: s.contact.rect,
        caster: density === 1 ? low : high,
        flat: s.flat === true,
        cast: await decode(read(s.cast[key])),
        contact: await decode(read(s.contact[key])),
      }),
    );
  }
  return rows;
}
async function batch(root, name, out, assets) {
  const input = {},
    dir = resolve(root, 'art-source/scene-kit-v1', name),
    read = reader(dir, input);
  const manifest = JSON.parse(read('asset-manifest.json')),
    kit = JSON.parse(read('kit.json')).kit;
  for (const s of kit.sources) {
    const prefix = 'art-source/scene-kit-v1/' + name + '/';
    if (s.source.startsWith(prefix)) read(s.source.slice(prefix.length));
    else reader(root, input)(s.source);
  }
  const { images, parts } = await native(root, kit);
  const layouts = await layoutChecks({ kit, manifest, read, images, out });
  const rows = [];
  for (const item of manifest.items) {
    const { id, anchor, logicalCanvas: canvas, sourceSize, mount } = item;
    if (!/^[a-z][a-z0-9-]+$/.test(id) || assets.has(id)) throw Error('invalid or duplicate asset ' + id);
    if (hash(read(item.source)) !== item.sourceSha256) throw Error('source mismatch ' + id);
    const bytes = read(item.art4x),
      low = await decode(read(item.art1x)),
      high = await decode(bytes);
    const nativePart = parts.find((p) => p.key === id);
    if (!nativePart || hash((await decode(images.get(nativePart.id))).data) !== hash(high.data))
      throw Error('native atom mismatch ' + id);
    const prop = auditSceneProp({ id, anchor, canvas, sourceSize, mount, low, high });
    const shadows = await shadowsFor(item, manifest, read, low, high, bytes);
    const density = compare(low, areaSample(high));
    writeFileSync(resolve(out, id + '-density.png'), density.heat);
    const evidence = propEvidence(prop, item, shadows, density.metrics);
    if (!shadows.length) delete evidence.lighting;
    const uses = kit.modules.flatMap((m) => m.parts.filter((p) => p.ref === id));
    if (!uses.length) throw Error('unreferenced asset ' + id);
    const blockers = layouts
      .filter((l) => !l.ok && kit.modules.find((m) => m.id === l.id).parts.some((p) => p.ref === id))
      .map((l) => 'layout:' + l.id);
    assets.set(id, bytes);
    rows.push({
      id,
      name: item.name,
      logicalSize: item.logicalSize,
      prop,
      shadows,
      density: density.metrics,
      anchor,
      factoryAnchor: nativePart.anchor.map((n) => n / 4),
      references: uses.length,
      swappable: uses.filter((p) => p.swap).length,
      evidence,
      blockers,
    });
  }
  if (!rows.length) throw Error('empty asset batch');
  return { name, input, layouts, rows };
}
export function assemblyCheck(layers, expected, metrics) {
  if (!Array.isArray(expected) || expected.length < 2 || new Set(expected.map((l) => l.ref)).size < 2)
    throw Error('independent layer annotations required');
  const errors = [];
  for (const [i, e] of expected.entries()) {
    const l = layers[i];
    if (!Array.isArray(e.box) || e.box.length !== 4 || !e.box.every(Number.isFinite))
      throw Error('invalid standard placement');
    if (!l || l.ref !== e.ref || l.box.some((n, k) => Math.abs(n - e.box[k]) > 1))
      errors.push({ index: i, expected: e, actual: l, fix: '复核图层顺序和目标像素框' });
  }
  if (layers.length !== expected.length) errors.push({ extra: layers.slice(expected.length) });
  const ok = !errors.length && metrics.missing <= 0.002 && metrics.extra <= 0.005;
  return check(
    (1 - Math.min(1, errors.length / expected.length)) * (1 - metrics.missing - metrics.extra),
    ok,
    { errors, missing: metrics.missing, extra: metrics.extra },
    '≤1px, missing ≤0.2%, extra ≤0.5%',
    '检查差异热图中的缺口与轮廓溢出',
  );
}
function samePose(row, spec) {
  return (
    Array.isArray(spec.anchor) &&
    spec.anchor.length === 2 &&
    spec.anchor.every((n, i) => n === row.anchor[i]) &&
    Array.isArray(spec.logicalSize) &&
    spec.logicalSize.length === 2 &&
    spec.logicalSize.every((n, i) => n === row.logicalSize[i])
  );
}
async function standardCase(row, spec, root, out, assets, p1) {
  const input = {},
    read = reader(root, input);
  const ref = read(spec.reference);
  if (!spec.sha256 || hash(ref) !== spec.sha256) throw Error('unsealed reference ' + row.id);
  if (!samePose(row, spec)) throw Error('reference registration mismatch ' + row.id);
  row.reference = { path: spec.reference, sha256: spec.sha256, approved: spec.approved === true };
  if (!spec.recipe) return;
  const kit = JSON.parse(read(spec.recipe)).kit;
  for (const source of kit.sources ?? []) read(source.source);
  const { parts, images } = await native(root, kit);
  const mod = parts.find((p) => p.key === spec.module && p.level === 'module');
  if (!mod) throw Error('missing candidate module');
  const actual = images.get(mod.id),
    reference = await decode(ref);
  for (const l of mod.layers) {
    const atom = parts.find((p) => p.key === l.ref);
    if (atom?.level !== 'atom' || atom.key === row.id) throw Error('assembly must use independent atoms');
    const decoded = await decode(images.get(atom.id));
    if (hash(decoded.data) === hash(reference.data)) throw Error('reference image used as component');
    input['atom:' + l.ref] = hash(images.get(atom.id));
  }
  const { metrics, heat } = compare(reference, await decode(actual));
  writeFileSync(resolve(out, row.id + '-diff.png'), heat);
  writeFileSync(resolve(out, row.id + '-assembled.png'), actual);
  row.standard = input;
  const e = row.evidence;
  if (spec.approved !== true) {
    row.candidateMetrics = metrics;
    return;
  }
  e.reference = check(
    (metrics.iou + metrics.ssim) / 2,
    metrics.ssim >= 0.97 && metrics.iou >= 0.98,
    metrics,
    'SSIM ≥0.97, IoU ≥0.98',
    '按热图检查标红和标蓝区域',
  );
  e.assembly = assemblyCheck(mod.layers, spec.layers, metrics);
  e.projection = projection(spec.edges, spec.observedEdges);
  const cwd = process.cwd();
  try {
    process.chdir(root);
    e.reuse = await swaps(kit, spec.module, spec.valid, spec.invalid);
  } finally {
    process.chdir(cwd);
  }
  if (p1 && spec.space) {
    if (spec.space.asset !== row.id) throw Error('space not bound to ' + row.id);
    e.space = await spaceProbe(spec.space);
  }
  assets.set(row.id, actual);
}
async function perceptual(config, out, rows, report) {
  const tasks = [];
  for (const row of rows) {
    if (!row.reference) continue;
    const file = resolve(config.root, row.reference.path);
    const image = resolve(out, row.id + '-assembled.png');
    if (existsSync(image))
      tasks.push({ row, file, image, metrics: row.candidateMetrics ?? row.evidence.reference.actual });
    if (report.probes.assembly && row.id === 'dot-mw-ore-minecart') {
      const image = resolve(out, 'pilot-ore-4x.png');
      const { metrics, heat } = compare(await decode(readFileSync(file)), await decode(readFileSync(image)));
      report.probes.assembly.originalComparison = {
        target: row.id,
        metrics,
        scope: 'diagnostic only, distinct designs',
      };
      writeFileSync(resolve(out, 'pilot-original-diff.png'), heat);
      tasks.push({ file, image, metrics });
    }
  }
  if (!config.lpips) return;
  if (!tasks.length) throw Error('LPIPS requires an assembly and a reference');
  const script = fileURLToPath(new URL('./scene-perceptual.py', import.meta.url));
  report.tools.lpips = hash(readFileSync(script));
  const distances = JSON.parse(
    execFileSync(
      'uv',
      [
        'run',
        '--no-project',
        '--python',
        '3.11',
        '--with',
        'torch==2.8.0',
        '--with',
        'torchvision==0.23.0',
        '--with',
        'lpips==0.1.4',
        'python',
        script,
      ],
      {
        env: { ...process.env, TORCH_HOME: resolve(out, '../torch') },
        encoding: 'utf8',
        timeout: 180000,
        input: JSON.stringify(tasks.map((t) => [t.file, t.image])),
      },
    ),
  );
  for (const [i, t] of tasks.entries()) {
    const d = distances[i];
    if (!Number.isFinite(d)) throw Error('invalid LPIPS');
    t.metrics.lpips = d;
    if (t.row?.evidence.reference) {
      const e = t.row.evidence.reference;
      e.limit += ', LPIPS ≤0.05';
      e.value = Math.min(e.value, Math.max(0, 1 - d));
      if (d > 0.05) {
        e.ok = false;
        e.fix = '检查组件轮廓和色彩、纹理差异';
      }
    }
  }
}
export async function runScenes(args) {
  const config = options(args),
    out = resolve('.verify/scene-benchmark', config.name);
  if (existsSync(out)) throw Error('use a fresh scene benchmark name');
  mkdirSync(resolve(out, '..'), { recursive: true });
  mkdirSync(out);
  const tools = Object.fromEntries(
    [
      'scenes',
      'scene-metrics',
      'scene-probes',
      'scene-stage',
      'scene-gpu',
      'scene-pilot',
      'crowd-browser',
      'atom-scene-prop',
      'atom-scene-shadow',
      'atom-scene-production',
      '../../../../tools/scenes/kit',
    ].map((key) => [key, hash(readFileSync(new URL(key + '.mjs', import.meta.url)))]),
  );
  const report = { tools, schema: 'scene-benchmark-v1', config, weights, batches: [], probes: {}, errors: [] };
  const assets = new Map();
  try {
    for (const name of config.batches) {
      try {
        report.batches.push(await batch(config.root, name, out, assets));
      } catch (e) {
        report.errors.push({ name, reason: e.message });
      }
    }
    const rows = report.batches.flatMap((b) => b.rows);
    if (config.standard) {
      const bytes = readFileSync(config.standard),
        cases = JSON.parse(bytes);
      report.standardHash = hash(bytes);
      if (!Array.isArray(cases) || !cases.length || new Set(cases.map((c) => c.id)).size !== cases.length)
        throw Error('expected distinct standards');
      for (const spec of cases) {
        const row = rows.find((r) => r.id === spec.id);
        if (!row) throw Error('unknown standard ' + spec.id);
        await standardCase(row, spec, config.root, out, assets, config.p1);
      }
    }
    if (config.assembly)
      report.probes.assembly = await assemblyPilot(config.root, config.assembly, out, native, config.p1);
    await perceptual(config, out, rows, report);
    report.probes.swap = await swaps(
      {},
      'stone-front',
      [
        { 'stone-front/6': 'oak' },
        { 'stone-front/6': 'gate' },
        { 'stone-front/0': 'plank', 'stone-front/6': 'oak' },
      ],
      [{ 'stone-front/6': 'plank' }, { 'stone-front/2': 'post' }],
    );
    if (config.p1) {
      report.probes.space = await spaceProbe(gateFixture);
      report.probes.motion = await motionProbe();
      if (rows.length) {
        const gpu = await gpuProbe(
          rows.map((r) => assets.get(r.id)),
          out,
        );
        report.probes.gpu = gpu;
        for (const row of rows) row.evidence.performance = gpu.metric;
      }
    }
  } catch (e) {
    report.errors.push({ reason: e.message, detail: e.stack?.split('\n').slice(1, 5) });
  }
  const rows = report.batches.flatMap((b) => b.rows);
  for (const row of rows) {
    const { performance, ...local } = row.evidence;
    row.assetScore = score(local, 2, row.blockers);
    row.score = score(row.evidence, 2, row.blockers);
  }
  const probes = Object.values(report.probes);
  for (const b of report.batches) {
    const local = reader(resolve(config.root, 'art-source/scene-kit-v1', b.name), {}),
      shared = reader(config.root, {});
    for (const [file, digest] of Object.entries(b.input)) {
      const read = file.startsWith('art-source/') || file.startsWith('public/') ? shared : local;
      try {
        if (hash(read(file)) !== digest) throw Error('changed');
      } catch {
        report.errors.push({ name: b.name, reason: 'input changed ' + file });
      }
    }
  }
  const fail =
    report.errors.length ||
    !rows.length ||
    rows.some((r) => r.score.status === 'FAIL') ||
    probes.some((p) => p.ok === false || p.metric?.ok === false);
  report.status = fail ? 'FAIL' : rows.some((r) => r.score.status === 'PENDING') ? 'PENDING' : 'PASS';
  writeFileSync(resolve(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.table(
    rows.map((r) => ({
      id: r.id,
      asset: r.assetScore.status,
      coverage: r.assetScore.coverage,
      measured: r.assetScore.measured,
      failures: r.assetScore.failures.join(','),
    })),
  );
  if (report.probes.gpu) console.log('Shared GPU budget', report.probes.gpu.metric);
  console.log(report.status, out, report.errors);
  if (fail || (config.gate && report.status !== 'PASS')) process.exitCode = 1;
}
