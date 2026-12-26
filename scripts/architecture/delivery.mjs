import { readdirSync } from 'node:fs';
import { relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gameFiles } from '../build/game-files.mjs';

// Report leaf directories so a parent barrel cannot conceal an unimplemented child.
export function deliveryReport(files, chunks) {
  const folders = new Set(),
    included = new Set();
  for (const path of files) {
    if (path.startsWith('src/') && path.split('/').length > 2)
      folders.add(path.slice(0, path.lastIndexOf('/')));
  }
  for (const chunk of chunks) {
    if (chunk.type !== 'chunk') continue;
    for (const [file, module] of Object.entries(chunk.modules)) {
      if (module.renderedLength > 0) included.add(file.split('?')[0]);
    }
  }
  const leaves = [...folders]
    .filter((dir) => ![...folders].some((child) => child.startsWith(dir + '/')))
    .sort();
  const empty = [],
    unused = [],
    live = [];
  for (const dir of leaves) {
    const sources = files.filter(
      (f) => f.startsWith(dir + '/') && /\.[jt]sx?$/.test(f) && !f.endsWith('.d.ts'),
    );
    if (!sources.length) empty.push(dir);
    else if (!sources.some((f) => included.has(f))) unused.push(dir);
    else live.push(dir);
  }
  return { live, empty, unused };
}

// Offline tools and test drivers are intentionally absent from the game bundle.
// Require code in each agreed directory and exercise the tools in their own tests.
const supporting = [
  'scripts/architecture',
  'scripts/build',
  'scripts/verify/assets',
  'scripts/verify/data',
  'scripts/verify/references',
  ...['unit', 'visual', 'architecture', 'integration', 'performance', 'e2e'].map((name) => 'tests/' + name),
  ...[
    'animation',
    'art',
    'assets',
    'atlas',
    'benchmarks',
    'inspector',
    'maps',
    'profiler',
    'skeleton',
    'visualizations',
  ].map((name) => 'tools/' + name),
];
export function missingSupport(files, expected = supporting) {
  return expected.filter(
    (dir) =>
      !files.some(
        (file) => file.startsWith(dir + '/') && /\.[cm]?[jt]sx?$/.test(file) && !file.endsWith('.d.ts'),
      ),
  );
}

async function inspectDelivery() {
  const { build } = await import('vite');
  const files = [];
  function walk(dir) {
    for (const item of readdirSync(dir, { withFileTypes: true })) {
      const name = dir + '/' + item.name;
      if (item.isDirectory()) walk(name);
      else if (item.isFile()) files.push(name);
    }
  }
  for (const root of ['src', 'scripts', 'tools', 'tests']) walk(root);
  const missing = missingSupport(files);
  const chunks = [];
  function collect() {
    return {
      name: 'pixel-delivery',
      generateBundle(_, bundle) {
        for (const fileName of gameFiles(bundle)) {
          const chunk = bundle[fileName];
          if (chunk.type !== 'chunk') continue;
          const modules = {};
          for (const [id, info] of Object.entries(chunk.modules)) {
            const file = relative(process.cwd(), id).split(sep).join('/');
            if (file.startsWith('src/')) modules[file] = { renderedLength: info.renderedLength };
          }
          chunks.push({ type: 'chunk', modules });
        }
      },
    };
  }
  await build({
    logLevel: 'error',
    build: { write: false },
    plugins: [collect()],
    worker: { plugins: () => [collect()] },
  });
  const { live, empty, unused } = deliveryReport(files, chunks);
  console.log(
    JSON.stringify(
      { included: live.length, empty, unused, supporting: supporting.length - missing.length, missing },
      null,
      2,
    ),
  );
  if (!live.length || empty.length || unused.length || missing.length) process.exitCode = 1;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await inspectDelivery();
