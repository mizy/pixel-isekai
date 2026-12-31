import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {execFileSync} from 'node:child_process';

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

test('main checks the outgoing range quickly and keeps isolated full verification available', () => {
  const hook = read('.githooks/pre-push');
  assert.match(hook, /"\$remote_ref" = refs\/heads\/main/);
  assert.match(hook, /node scripts\/architecture\/quick\.mjs "\$old" "\$sha" <\/dev\/null/);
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

test('commit checks staged objects and the manual gate retains the complete suite', () => {
  assert.match(read('.githooks/pre-commit'), /^exec node scripts\/architecture\/quick\.mjs --cached$/m);
  assert.match(read('scripts/architecture/gate.sh'), /^node scripts\/architecture\/verify\.mjs$/m);
  const verify = read('scripts/architecture/verify.mjs');
  for (const part of ['tests/architecture','tests/unit','tests/integration','verify/content.mjs',
    'architecture/check.mjs','architecture/contracts.mjs','architecture/delivery.mjs','--noEmit']) {
    assert.ok(verify.includes(part), 'Missing verification: ' + part);
  }
});

test('quick checks use staged and outgoing blobs even with contrary worktree edits', t => {
  const cwd = mkdtempSync(join(tmpdir(),'pixel-quick-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const env={...process.env};
  for (const k of ['GIT_DIR','GIT_WORK_TREE','GIT_INDEX_FILE','GIT_PREFIX','GIT_COMMON_DIR']) delete env[k];
  const options={cwd,env,stdio:'pipe',encoding:'utf8'};
  const git=(...args)=>execFileSync('git',args,options).trim();
  const check=(...args)=>execFileSync(process.execPath,[resolve('scripts/architecture/quick.mjs'),...args],options);
  const file=join(cwd,'sample.ts');
  git('init','-q');
  writeFileSync(file,'const value=1;'+String.fromCharCode(10));
  git('add','sample.ts');
  const clean=git('write-tree');
  writeFileSync(file,'const value=;');
  check('--cached');
  git('add','sample.ts');
  const broken=git('write-tree');
  writeFileSync(file,'const value=2;');
  assert.throws(()=>check('--cached'), /sample.ts/);
  assert.throws(()=>check(clean,broken), /sample.ts/);
  check(broken,clean);
  writeFileSync(file,'// test\n'.repeat(501));
  git('add','sample.ts');
  assert.throws(()=>check('--cached'), /500/);
  writeFileSync(file,'const value=2;');
  writeFileSync(join(cwd,'sample.json'),'{');
  git('add','sample.ts','sample.json');
  assert.throws(()=>check('--cached'), /sample.json/);
});
