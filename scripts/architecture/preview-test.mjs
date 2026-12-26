import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {preview} from 'vite';

const server = await preview({preview:{host:'127.0.0.1', port:5184, strictPort:true}});
try {
  const url = new URL(process.env.BASE_PATH || '/', 'http://127.0.0.1:5184').href;
  const child = spawn(process.execPath, ['scripts/playtest.mjs', url], {stdio:'inherit'});
  const [code] = await once(child, 'exit');
  if (code !== 0) throw Error('Game playtest failed');
  const report = JSON.parse(readFileSync('.verify/v17-playtest-report.json','utf8'));
  if (report.base !== url || !report.checks?.length || report.failed ||
      report.checks.some(check => !check.ok) || report.pageErrors.length ||
      report.consoleErrors.length || report.networkErrors.length) {
    throw Error('Incomplete or failed browser checks: ' + JSON.stringify(report.networkErrors));
  }
} finally {
  await server.close();
}
