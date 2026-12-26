import test from 'node:test';
import assert from 'node:assert/strict';
import { deliveryReport, missingSupport } from '../../scripts/architecture/delivery.mjs';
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
