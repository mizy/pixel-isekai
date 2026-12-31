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
  assert.doesNotMatch(jobs, /architecture|preview-test|pnpm (?:test|build)|playtest/);
  assert.match(job('build'), /^    if: github\.ref == 'refs\/heads\/main'$/m);
  assert.match(job('build'), /^        run: pnpm exec vite build$/m);
  assert.match(job('build'), /^      - uses: actions\/upload-pages-artifact@/m);
  assert.match(job('deploy'), /^    needs: build$/m);
}

test('Pages can only deploy the uploaded build', () => {
  checkRelease(pages);
  assert.throws(() => checkRelease(pages.replace('  build:', '  build:\n    needs: architecture')));
  assert.throws(() => checkRelease(pages + '\n      - run: node scripts/architecture/preview-test.mjs'));
  for (const part of ['needs: build', 'actions/upload-pages-artifact@', 'pnpm exec vite build', 'refs/heads/main']) {
    assert.throws(() => checkRelease(pages.replace(part, '')));
  }
  assert.throws(() => checkRelease(pages.replace('needs: build', 'needs: build\n    if: always()')));
});

test('main push checks the exact revision in a separate directory before sending it', () => {
  const hook = read('.githooks/pre-push');
  assert.match(hook, /"\$remote_ref" = refs\/heads\/main/);
  assert.match(hook, /sh scripts\/architecture\/push\.sh "\$sha" <\/dev\/null/);
  assert.doesNotMatch(hook, /--playtest|preview-test/);
  const push = read('scripts/architecture/push.sh');
  function check(script) {
    let pos = -1;
    for (const step of ['set -eu', 'git read-tree "$sha"', 'sh scripts/architecture/gate.sh',
      'git archive -o "$tmp/site.tar" "$sha"', 'BASE_PATH=/pixel-isekai/', 'vite.js build',
      'if [ "${2:-}" != "--playtest" ]; then', 'exit 0', 'fi',
      'node scripts/architecture/preview-test.mjs', '> "$out/passed"']) {
      pos = script.indexOf(step, pos + 1);
      assert.ok(pos >= 0, step);
    }
  }
  check(push);
  for (const step of ['set -eu', 'git read-tree', 'gate.sh', 'vite.js build', '--playtest', 'exit 0', 'preview-test.mjs']) {
    assert.throws(() => check(push.replaceAll(step, '')));
  }
});

test('commit verifies the complete staged suite', () => {
  assert.match(read('.githooks/pre-commit'), /^exec sh scripts\/architecture\/gate\.sh HEAD$/m);
  assert.match(read('scripts/architecture/gate.sh'), /^node scripts\/architecture\/verify\.mjs$/m);
  const verify = read('scripts/architecture/verify.mjs');
  for (const part of ['tests/architecture','tests/unit','tests/integration','verify/content.mjs',
    'architecture/check.mjs','architecture/contracts.mjs','architecture/delivery.mjs','--noEmit']) {
    assert.ok(verify.includes(part), 'Missing verification: ' + part);
  }
});
