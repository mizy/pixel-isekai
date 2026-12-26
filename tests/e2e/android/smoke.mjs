import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { observeLights } from '../../visual/light-passes.mjs';

function observeRendering() {
  const counts = window.androidProbe = { draws: 0, submits: 0, textures: 0 };
  const proto = CanvasRenderingContext2D.prototype;
  const draw = proto.drawImage;
  proto.drawImage = function (...args) {
    const result = draw.apply(this, args);
    if (this.canvas.isConnected) counts.draws++;
    return result;
  };
  if (!window.GPUQueue) return;
  const submit = GPUQueue.prototype.submit;
  GPUQueue.prototype.submit = function (...args) {
    const result = submit.apply(this, args);
    counts.submits++;
    return result;
  };
  const texture = GPUCanvasContext.prototype.getCurrentTexture;
  GPUCanvasContext.prototype.getCurrentTexture = function () {
    const result = texture.call(this);
    if (this.canvas.isConnected) counts.textures++;
    return result;
  };
  const request = GPUAdapter.prototype.requestDevice;
  GPUAdapter.prototype.requestDevice = async function (...args) {
    const device = await request.apply(this, args);
    device.addEventListener('uncapturederror', e => console.error(e.error.message));
    return device;
  };
}

function start(origin) {
  if (location.origin !== origin || !window.__pixelIsekai || !window.androidProbe) return null;
  const info = {
    ua: navigator.userAgent, secure: isSecureContext, touch: navigator.maxTouchPoints,
    width: innerWidth, height: innerHeight, dpr: devicePixelRatio,
  };
  window.__pixelIsekai.game.debugNewGame(0, true);
  return info;
}

function changeScene(scene) {
  const game = window.__pixelIsekai.game;
  if (scene === 'dungeon') game.debugEnterDungeon();
  else if (game.inDungeon) game.debugExitDungeon();
  const before = { ...window.androidProbe, tick: game.simTick, battle: window.battleDraws ?? 0 };
  game.burst(game.player.x, game.player.y, '#fb12ae', 12);
  return before;
}

function sample(before) {
  const game = window.__pixelIsekai.game;
  const counts = window.androidProbe;
  const visible = [...document.querySelectorAll('canvas')].filter(canvas => {
    const rect = canvas.getBoundingClientRect();
    return canvas.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
      && rect.width > 0 && rect.height > 0 && rect.left < innerWidth && rect.top < innerHeight
      && rect.right > 0 && rect.bottom > 0;
  });
  return {
    scene: game.activeSceneId(), mode: game.mode, fade: game.fadeIn, backend: document.body.dataset.renderer,
    visible: !document.hidden && visible.length > 0, ticks: game.simTick - before.tick,
    draws: counts.draws - before.draws, submits: counts.submits - before.submits,
    textures: counts.textures - before.textures, battle: (window.battleDraws ?? 0) - before.battle,
  };
}

export function rendered(frame, scene, mode) {
  return frame.scene === scene && frame.mode === 'play' && frame.backend === mode
    && frame.visible && frame.fade === 0 && frame.ticks >= 3 && (mode === 'webgpu'
      ? frame.submits >= 2 && frame.textures >= 2 && frame.battle > 0
      : mode === 'canvas' && frame.draws >= 2 && frame.textures === 0);
}

async function inspectPixels(data) {
  const bitmap = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob());
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 36;
    const context = canvas.getContext('2d');
    context.drawImage(bitmap, 0, 0, 64, 36);
    const pixels = context.getImageData(0, 0, 64, 36).data;
    return new Set(new Uint32Array(pixels.buffer)).size;
  } finally {
    bitmap.close();
  }
}

async function until(read, accept, signal) {
  const deadline = Date.now() + 20000;
  let value;
  do {
    signal?.throwIfAborted();
    value = await read();
    if (accept(value)) return value;
    await delay(100, null, { signal });
  } while (Date.now() < deadline);
  throw Error('Timeout waiting for ' + read.toString() + ', last sample ' + JSON.stringify(value));
}

export async function smoke(send, url, record, save, signal) {
  const { mode } = record;
  async function evaluate(fn, ...args) {
    const expression = '(' + fn.toString() + ')(...' + JSON.stringify(args) + ')';
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression, returnByValue: true, awaitPromise: true,
    });
    if (exceptionDetails) throw Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  }
  for (const domain of ['Page', 'Runtime', 'Network', 'Log']) await send(domain + '.enable');
  await send('Page.bringToFront');
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: [observeRendering, observeLights].map(fn => '(' + fn.toString() + ')();').join('\n'),
  });
  const { errorText } = await send('Page.navigate', { url });
  if (errorText) throw Error(errorText);
  record.device = await until(async () => {
    try {
      return await evaluate(start, new URL(url).origin);
    } catch (error) {
      if (/Execution context was destroyed|Cannot find context/.test(error.message)) return null;
      throw error;
    }
  }, Boolean, signal);
  assert.match(record.device.ua, /Android/);
  assert.ok(record.device.secure && record.device.touch > 0);
  await until(() => evaluate(() => document.body.dataset.renderer), value => value === mode, signal);
  for (const scene of ['world', 'dungeon', 'world']) {
    const before = await evaluate(changeScene, scene);
    const frame = await until(() => evaluate(sample, before), value => rendered(value, scene, mode), signal);
    frame.file = mode + '-' + record.frames.length + '-' + scene + '.png';
    record.frames.push(frame);
    const { width, height } = record.device;
    const { data } = await send('Page.captureScreenshot', {
      format: 'png', captureBeyondViewport: true,
      clip: { x: 0, y: 0, width, height, scale: 1 },
    });
    await save(frame.file, Buffer.from(data, 'base64'));
    frame.colors = await evaluate(inspectPixels, data);
    assert.ok(frame.colors >= 32, 'Blank or near-uniform frame');
    assert.ok(rendered(await evaluate(sample, before), scene, mode), 'Renderer or scene changed during capture');
    if (record.frames.length === 1) {
      const stick = await evaluate(() => {
        const box = document.getElementById('joystick')?.getBoundingClientRect();
        return box && box.width && box.height
          ? { x: box.x + box.width / 2, y: box.y + box.height / 2, delta: box.width * 0.36 }
          : null;
      });
      assert.ok(stick, 'Missing touch joystick');
      const touch = (type, dx) => send('Input.dispatchTouchEvent', {
        type, touchPoints: dx === undefined ? [] : [{ x: stick.x + dx, y: stick.y, id: 1 }],
      });
      const position = () => evaluate(() => window.__pixelIsekai.game.player.x);
      const from = await position();
      await touch('touchStart', 0);
      try {
        await touch('touchMove', stick.delta);
        const to = await until(position, x => Number.isFinite(x) && x > from + 1, signal);
        record.input = { control: 'touch-joystick', from, to };
      } finally {
        await touch('touchEnd');
      }
    }
  }
}
