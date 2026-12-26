import test from 'node:test';
import assert from 'node:assert/strict';
import { runAndroid } from '../e2e/android.mjs';
import { openConnection, recordFailure } from '../e2e/android/cdp.mjs';
import { rendered } from '../e2e/android/smoke.mjs';

const args = ['--serial', 'usb123', '--confirm-device'];
const socketName = 'localabstract:chrome_devtools_remote';

function fixture(failures = []) {
  const events = [];
  const files = new Map();
  const replies = {
    'get-state': 'device',
    'shell getprop ro.kernel.qemu': '0',
    'shell getprop ro.product.model': 'Phone',
    'reverse --no-rebind tcp:40123 tcp:40123': '',
    ['forward tcp:0 ' + socketName]: '45678',
    'forward --list': 'usb123 tcp:45678 ' + socketName,
    'reverse --list': 'UsbFfs tcp:40123 tcp:40123',
    'forward --remove tcp:45678': '',
    'reverse --remove tcp:40123': '',
  };
  function step(action) {
    events.push(action);
    if (failures.includes(action)) throw Error('failed ' + action);
  }
  let sequence = 0;
  const deps = {
    async execute(command, argv) {
      assert.equal(command, 'adb');
      assert.deepEqual(argv.slice(0, 2), ['-s', 'usb123']);
      const action = argv.slice(2).join(' ');
      step(action);
      assert.ok(Object.hasOwn(replies, action), action);
      return { stdout: replies[action] + '\n' };
    },
    async serve() {
      step('serve');
      return { httpServer: { address: () => ({ port: 40123 }) }, close: () => step('stop') };
    },
    async connect(port) {
      assert.equal(port, 45678);
      step('connect');
      return {
        version: 'Chrome/142',
        create() { step('create'); return ++sequence; },
        attach(id, errors) {
          step('attach ' + id);
          let mode, scene = 'world', x = 10;
          return async (method, params) => {
            if (method === 'Page.navigate') {
              mode = params.url.endsWith('?renderer=canvas') ? 'canvas' : 'webgpu';
              assert.match(params.url, /^http:\/\/[\da-f-]+\.localhost:40123\/(\?renderer=canvas)?$/);
              step(mode);
              return {};
            }
            if (method === 'Input.dispatchTouchEvent') {
              step(params.type);
              if (params.type === 'touchMove' && params.touchPoints[0].x > 60) x += 5;
            }
            if (method === 'Page.captureScreenshot') {
              assert.deepEqual(params.clip, { x: 0, y: 0, width: 844, height: 390, scale: 1 });
              step('capture');
              if (failures.includes('network')) recordFailure(errors, 'Network.loadingFailed', {
                type: 'Image', errorText: 'net::ERR_FAILED',
              });
              return { data: 'YWJj' };
            }
            if (method !== 'Runtime.evaluate') return;
            const source = params.expression;
            let value;
            if (source.includes('function start(')) value = { ua: 'Chrome Android', secure: true, touch: 5, width: 844, height: 390, dpr: 2 };
            else if (source.includes("getElementById('joystick')")) value = { x: 60, y: 60, delta: 28 };
            else if (source.includes('function changeScene(')) {
              scene = source.endsWith('["dungeon"])') ? 'dungeon' : 'world';
              value = {};
            } else if (source.includes('function sample(')) {
              value = frame(mode, scene);
            } else if (source.includes('function inspectPixels(')) value = failures.includes('blank') ? 1 : 65;
            else if (source.includes('player.x')) value = x;
            else if (source.includes('dataset.renderer')) value = mode;
            else throw Error('unexpected evaluation');
            return { result: { value } };
          };
        },
        closeTarget: id => step('close ' + id),
        disconnect: () => step('disconnect'),
      };
    },
    save: (name, data) => files.set(name, data),
  };
  return { deps, replies, files, events, report: () => JSON.parse(files.get('report.json')) };
}

function frame(backend, scene = 'world') {
  return {
    backend, scene, mode: 'play', visible: true, fade: 0, ticks: 6,
    draws: 5, textures: backend === 'webgpu' ? 4 : 0, submits: 3, battle: 1,
  };
}

test('requires exact serial and affirmative opt-in before any side effects', async () => {
  for (const bad of [[], args.slice(0, 2), ['--confirm-device'], [...args, 'extra'],
    ['--serial', '-a', args[2]], ['--serial', 'a b', args[2]]]) {
    const f = fixture();
    await assert.rejects(runAndroid(bad, f.deps), /Usage/);
    assert.deepEqual(f.events, []);
    assert.equal(f.files.size, 0);
  }
});

test('missing, offline, unauthorized and emulated devices cannot start the server', async () => {
  for (const state of [null, 'offline', 'unauthorized', 'device']) {
    const f = fixture(state ? [] : ['get-state']);
    f.replies['get-state'] = state;
    f.replies['shell getprop ro.kernel.qemu'] = '1';
    await assert.rejects(runAndroid(args, f.deps), /get-state|unavailable|Emulator/);
    assert.equal(f.report().passed, false);
    assert.ok(!f.events.includes('serve'));
  }
});

test('both real probe paths require input, three screenshots and scoped cleanup', async () => {
  const f = fixture();
  await runAndroid(args, f.deps);
  assert.equal(f.report().passed, true);
  assert.equal(f.files.size, 7);
  for (const run of f.report().runs) {
    assert.deepEqual(run.frames.map(frame => frame.scene), ['world', 'dungeon', 'world']);
    assert.ok(run.input.to > run.input.from);
    assert.ok(run.frames.every(frame => f.files.has(frame.file)));
  }
  assert.deepEqual(f.events.slice(f.events.indexOf('webgpu')), [
    'webgpu', 'capture', 'touchStart', 'touchMove', 'touchEnd', 'capture', 'capture', 'close 1',
    'create', 'attach 2', 'canvas', 'capture', 'touchStart', 'touchMove', 'touchEnd', 'capture', 'capture', 'close 2',
    'disconnect', 'forward --list', 'forward --remove tcp:45678', 'reverse --list', 'reverse --remove tcp:40123', 'stop',
  ]);
});

test('partial acquisitions never remove a failed or replaced mapping', async () => {
  const reverse = 'reverse --no-rebind tcp:40123 tcp:40123';
  const forward = 'forward tcp:0 ' + socketName;
  for (const failure of [reverse, forward, 'connect']) {
    const f = fixture([failure]);
    await assert.rejects(runAndroid(args, f.deps), /failed/);
    assert.equal(f.events.includes('reverse --remove tcp:40123'), failure !== reverse);
    assert.equal(f.events.includes('forward --remove tcp:45678'), failure === 'connect');
    assert.equal(f.events.at(-1), 'stop');
  }
  const f = fixture();
  f.replies['reverse --list'] = 'UsbFfs tcp:40123 tcp:12345';
  await assert.rejects(runAndroid(args, f.deps), /refusing removal/);
  assert.ok(!f.events.includes('reverse --remove tcp:40123'));
});

test('errors survive cleanup failures and all later releases are attempted', async () => {
  const f = fixture(['attach 1', 'close 1', 'disconnect', 'forward --remove tcp:45678', 'stop']);
  await assert.rejects(runAndroid(args, f.deps), /attach 1/);
  const report = f.report();
  assert.equal(report.passed, false);
  assert.match(report.errors.join(' '), /close 1.*disconnect.*forward --remove.*stop/s);
  assert.ok(f.events.includes('close 2'));
  assert.ok(f.events.includes('reverse --remove tcp:40123'));
});

test('clean rendering cannot mask network, blank frame or cleanup failures', async () => {
  for (const failure of ['network', 'blank', 'disconnect', 'close 2', 'reverse --remove tcp:40123']) {
    const f = fixture([failure]);
    await assert.rejects(runAndroid(args, f.deps));
    assert.equal(f.report().passed, false);
    assert.equal(f.events.at(-1), 'stop');
  }
});

test('rejects stale scenes, fallback, invisible or idle renderers', () => {
  for (const mode of ['webgpu', 'canvas']) {
    const valid = frame(mode);
    assert.ok(rendered(valid, 'world', mode));
    const invalid = mode === 'webgpu'
      ? [{ backend: 'canvas' }, { textures: 0 }, { submits: 0 }, { battle: 0 }]
      : [{ draws: 0 }, { textures: 3 }];
    for (const patch of [...invalid, { scene: 'dungeon' }, { ticks: 0 }, { visible: false }, { mode: 'title' }])
      assert.ok(!rendered({ ...valid, ...patch }, 'world', mode));
  }
});

test('only the new CDP session receives errors and disconnect closes just the transport', async () => {
  const calls = [];
  const socket = {
    readyState: 1,
    send(data) {
      const { method, id, params } = JSON.parse(data);
      calls.push([method, params.targetId]);
      this.onmessage({ data: JSON.stringify({ id, result: { targetId: 'new', sessionId: 'own', success: true } }) });
    },
    close() { calls.push('disconnect'); this.onclose(); },
  };
  const pending = openConnection(socket, 'Chrome/142');
  socket.onopen();
  const chrome = await pending;
  const target = await chrome.create();
  const errors = [];
  await chrome.attach(target, errors);
  function emit(method, params, sessionId = 'own') {
    socket.onmessage({ data: JSON.stringify({ method, params, sessionId }) });
  }
  emit('Network.responseReceived', { response: { status: 500, url: 'private' } }, 'user');
  emit('Network.responseReceived', { response: { status: 200, url: 'ok' } });
  emit('Network.responseReceived', { response: { status: 404, url: 'missing' } });
  emit('Runtime.exceptionThrown', { exceptionDetails: { text: 'exception' } });
  emit('Runtime.consoleAPICalled', { type: 'warning', args: [{ value: 'ValidationError' }] });
  emit('Log.entryAdded', { entry: { level: 'error', text: 'failed' } });
  assert.deepEqual(errors, ['404 missing', 'exception', 'ValidationError', 'failed']);
  await chrome.closeTarget(target);
  await chrome.disconnect();
  assert.deepEqual(calls, [
    ['Target.createTarget', undefined], ['Target.attachToTarget', 'new'], ['Target.closeTarget', 'new'], 'disconnect',
  ]);
});

test('interruption still closes the acquired target and both mappings', async () => {
  const f = fixture();
  const controller = new AbortController();
  f.deps.signal = controller.signal;
  f.deps.probe = async () => {
    controller.abort();
    controller.signal.throwIfAborted();
  };
  await assert.rejects(runAndroid(args, f.deps), /Interrupted/);
  assert.ok(f.events.includes('close 1'));
  assert.ok(!f.events.includes('attach 2'));
  assert.deepEqual(f.events.slice(-6), [
    'disconnect', 'forward --list', 'forward --remove tcp:45678', 'reverse --list', 'reverse --remove tcp:40123', 'stop',
  ]);
});

test('scene labels alone or frames without input cannot pass', async () => {
  for (const completeFrames of [false, true]) {
    const f = fixture();
    f.deps.probe = async (_, __, record) => {
      record.frames = ['world', 'dungeon', 'world'].map(scene => completeFrames
        ? { ...frame(record.mode, scene), file: scene + '.png', colors: 100 }
        : { scene });
    };
    await assert.rejects(runAndroid(args, f.deps), completeFrames ? /movement evidence/ : /render evidence/);
    assert.equal(f.report().passed, false);
  }
});

test('the preview bridge accepts isolated device loopback hosts only', async () => {
  const { runnerImport } = await import('vite');
  const { resolve } = await import('node:path');
  const { module: { isPreviewHost } } = await runnerImport(resolve('src/application/preview.ts'), { configFile: false });
  const host = 'bc2f4045-699d-4aec-9dc9-88c00b02f059.localhost';
  assert.equal(isPreviewHost(host), true);
  for (const other of [host + '.example.org', 'example.localhost', 'example.org', 'localhost.example.org'])
    assert.equal(isPreviewHost(other), false);
});
