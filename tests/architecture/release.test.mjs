import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = name => readFileSync(name, 'utf8');
const pages = read('.github/workflows/deploy-pages.yml');

function checkRelease(source) {
  const jobs = source.split(/^jobs:\s*$/m)[1];
  const job = name => {
    const block = jobs.split('\n  ' + name + ':\n')[1]?.split(/^  [^ ]/m)[0];
    assert.ok(block, 'Missing job ' + name);
    assert.doesNotMatch(block, /continue-on-error:|always\(|\|\|\s*true/);
    return block;
  };
  assert.match(job('architecture'), /^    uses: \.\/\.github\/workflows\/architecture\.yml$/m);
  const build = job('build');
  assert.match(build, /^    needs: architecture$/m);
  assert.match(build, /^        run: pnpm build$[^]*^        run: node scripts\/architecture\/preview-test\.mjs$[^]*^      - uses: actions\/upload-pages-artifact@/m);
  assert.match(job('deploy'), /^    needs: build$/m);
}

test('Pages requires architecture, build and game checks before upload and deploy', () => {
  checkRelease(pages);
  for (const part of ['needs: architecture', 'needs: build', 'run: node scripts/architecture/preview-test.mjs']) {
    assert.throws(() => checkRelease(pages.replace(part, '')));
  }
  assert.throws(() => checkRelease(pages.replace('needs: build', 'needs: build\n    if: always()')));
});

test('commit and CI share the staged verification suite', () => {
  assert.match(read('.githooks/pre-commit'), /^exec sh scripts\/architecture\/gate\.sh HEAD$/m);
  assert.match(read('.github/workflows/architecture.yml'), /^        run: sh scripts\/architecture\/gate\.sh "\$BASE_SHA"$/m);
  assert.match(read('scripts/architecture/gate.sh'), /^node scripts\/architecture\/verify\.mjs$/m);
  const verify = read('scripts/architecture/verify.mjs');
  for (const part of ['tests/architecture','tests/unit','tests/integration','verify/content.mjs',
    'architecture/check.mjs','architecture/contracts.mjs','architecture/delivery.mjs','--noEmit']) {
    assert.ok(verify.includes(part), 'Missing verification: ' + part);
  }
});
