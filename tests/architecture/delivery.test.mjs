import test from 'node:test';
import assert from 'node:assert/strict';
import { deliveryReport, missingSupport } from '../../scripts/architecture/delivery.mjs';
import { gameFiles } from '../../scripts/build/game-files.mjs';

test('game delivery and offline cache exclude editor-only modules even with shared and lazy imports', () => {
  const chunk = (name, imports = [], dynamicImports = [], assets = []) => ({
    name,
    fileName: name + '.js',
    type: 'chunk',
    isEntry: ['game', 'studio'].includes(name),
    imports,
    dynamicImports,
    referencedFiles: [],
    viteMetadata: { importedAssets: new Set(assets), importedCss: new Set([name + '.css']) },
  });
  const bundle = {
    'game.js': chunk('game', [], ['world.js']),
    'studio.js': chunk('studio', ['shared.js'], ['test.js']),
    'world.js': chunk('world', ['shared.js']),
    'test.js': chunk('test', ['shared.js'], [], ['example.png']),
    'shared.js': chunk('shared', [], [], ['common.png']),
  };
  for (const file of [
    'game.css',
    'studio.css',
    'world.css',
    'test.css',
    'shared.css',
    'common.png',
    'example.png',
    'tools/skeleton/studio/index.html',
    'worker.js',
  ])
    bundle[file] = { type: 'asset' };
  assert.deepEqual(gameFiles(bundle), [
    'game.js',
    'world.js',
    'shared.js',
    'game.css',
    'world.css',
    'shared.css',
    'common.png',
    'worker.js',
  ]);
  delete bundle['game.js'];
  assert.throws(() => gameFiles(bundle), /Missing game/);
});

test('report ignores parent barrels, declarations, empty stubs and tree-shaken code', () => {
  const files = [
    'src/world/index.ts',
    'src/world/regions/.gitkeep',
    'src/world/queries/types.d.ts',
    'src/world/grid/slots.ts',
    'src/world/navigation/route.ts',
  ];
  const chunks = [
    {
      type: 'chunk',
      modules: {
        'src/world/index.ts': { renderedLength: 10 },
        'src/world/grid/slots.ts': { renderedLength: 0 },
        'src/world/navigation/route.ts?worker': { renderedLength: 24 },
      },
    },
  ];
  assert.deepEqual(deliveryReport(files, chunks), {
    live: ['src/world/navigation'],
    empty: ['src/world/queries', 'src/world/regions'],
    unused: ['src/world/grid'],
  });
});

test('supporting directories cannot be replaced by similarly named folders or declarations', () => {
  const expected = ['tools/maps', 'tests/unit', 'scripts/verify/assets'];
  const files = [
    'tools/maps/.gitkeep',
    'tools/maps-old/index.ts',
    'tests/unit/check.test.mjs',
    'scripts/verify/assets/api.d.ts',
  ];
  assert.deepEqual(missingSupport(files, expected), ['tools/maps', 'scripts/verify/assets']);
  assert.deepEqual(
    missingSupport([...files, 'tools/maps/check.ts', 'scripts/verify/assets/load.mjs'], expected),
    [],
  );
});
