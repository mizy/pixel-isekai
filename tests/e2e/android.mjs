import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { connectChrome } from './android/cdp.mjs';
import { previewBuild } from './android/server.mjs';
import { rendered, smoke } from './android/smoke.mjs';

export function parseArgs(args) {
  const [flag, serial, confirm] = args;
  if (args.length !== 3 || flag !== '--serial' || !/^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(serial)
    || confirm !== '--confirm-device') {
    throw Error('Usage: node tests/e2e/android.mjs --serial SERIAL --confirm-device');
  }
  return serial;
}

function portOf(value) {
  const port = Number(value);
  assert.ok(Number.isInteger(port) && port > 0 && port <= 65535, 'Invalid TCP port');
  return port;
}

async function removeMapping(adb, direction, from, to, serial) {
  const rows = (await adb(direction, '--list')).split(/\r?\n/);
  const owned = rows.some(row => {
    const fields = row.trim().split(/\s+/);
    return (!serial || fields[0] === serial) && fields.at(-2) === from && fields.at(-1) === to;
  });
  assert.ok(owned, direction + ' mapping absent or changed, refusing removal');
  await adb(direction, '--remove', from);
}

async function runMode(chrome, url, mode, probe, save, report, signal) {
  const record = { mode: 'webgpu', variant: mode, errors: [], frames: [] };
  report.runs.push(record);
  let targetId;
  try {
    signal?.throwIfAborted();
    targetId = await chrome.create();
    const tab = await chrome.attach(targetId, record.errors);
    await probe(tab, url, record, save, signal);
    assert.deepEqual(record.frames.map(frame => frame.scene), ['world', 'dungeon', 'world']);
    assert.ok(record.frames.every(frame => frame.file && frame.colors >= 32 && rendered(frame, frame.scene, record.mode)),
      'Incomplete render evidence');
    assert.ok(record.input?.to > record.input?.from + 1, 'Missing movement evidence');
  } catch (error) {
    record.errors.push(error.message);
  } finally {
    if (targetId) {
      try {
        await chrome.closeTarget(targetId);
      } catch (error) {
        record.errors.push('closeTarget: ' + error.message);
      }
    }
  }
  assert.deepEqual(record.errors, [], mode + ' failed: ' + record.errors.join('\n'));
}

export async function runAndroid(args, {
  execute = promisify(execFile), serve = previewBuild, connect = connectChrome, probe = smoke,
  save, signal, adbPath = 'adb',
} = {}) {
  const serial = parseArgs(args);
  const report = { serial, started: new Date().toISOString(), runs: [], errors: [] };
  if (!save) {
    await mkdir('.verify', { recursive: true });
    const directory = await mkdtemp('.verify/android-');
    console.log('Android evidence', directory);
    save = (name, data) => writeFile(join(directory, name), data);
  }
  async function adb(...command) {
    const { stdout } = await execute(adbPath, ['-s', serial, ...command], { timeout: 12000 });
    return stdout.trim();
  }
  const cleanup = [];
  try {
    signal?.throwIfAborted();
    assert.equal(await adb('get-state'), 'device', 'Selected Android device unavailable');
    assert.notEqual(await adb('shell', 'getprop', 'ro.kernel.qemu'), '1', 'Emulator refused');
    report.model = await adb('shell', 'getprop', 'ro.product.model');
    assert.ok(report.model, 'Missing Android model');
    const hostname = randomUUID() + '.localhost';
    const server = await serve(hostname);
    cleanup.push(() => server.close());
    const port = portOf(server.httpServer.address().port);
    const address = 'tcp:' + port;
    const origin = 'http://' + hostname + ':' + port;
    report.origin = origin;
    signal?.throwIfAborted();
    await adb('reverse', '--no-rebind', address, address);
    cleanup.push(() => removeMapping(adb, 'reverse', address, address));
    signal?.throwIfAborted();
    const socket = 'localabstract:chrome_devtools_remote';
    const local = portOf(await adb('forward', 'tcp:0', socket));
    report.forwardPort = local;
    cleanup.push(() => removeMapping(adb, 'forward', 'tcp:' + local, socket, serial));
    signal?.throwIfAborted();
    const chrome = await connect(local);
    cleanup.push(() => chrome.disconnect());
    report.chrome = chrome.version;
    for (const mode of ['webgpu', 'legacy-query']) {
      signal?.throwIfAborted();
      try {
        await runMode(chrome, origin + (mode === 'legacy-query' ? '/?renderer=canvas' : '/'), mode, probe, save, report, signal);
      } catch (error) {
        report.errors.push(error.message);
      }
    }
  } catch (error) {
    report.errors.push(error.message);
  } finally {
    for (const release of cleanup.reverse()) {
      try {
        await release();
      } catch (error) {
        report.errors.push('cleanup: ' + error.message);
      }
    }
    if (signal?.aborted) report.errors.push('Interrupted');
    report.passed = report.errors.length === 0 && report.runs.length === 2;
    await save('report.json', JSON.stringify(report, null, 2));
  }
  if (!report.passed) throw Error(report.errors.join('\n') || 'Incomplete Android probe');
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  try {
    const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT ||
      join(homedir(), 'Library', 'Android', 'sdk');
    const adbPath = join(sdk, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb');
    await runAndroid(process.argv.slice(2), {
      signal: controller.signal, adbPath: existsSync(adbPath) ? adbPath : 'adb',
    });
    console.log('PASS Android Chrome WebGPU (default and legacy URL)');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
  }
}
