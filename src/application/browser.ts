import { restoreTrial, type TrialCue } from './sessions/trial';
import { hudDetails } from './hudDetails';
import { releaseAll } from './sessions/cleanup';
import { updateJournal } from './journal';
import { statusReader } from './sessions/statusReader';
import { worldSceneFor } from './sessions/presentation';
import { step as simulationStep } from './clocks/clock';
import { playerStep } from './simulation-steps/player';
import { exposePreview, localPreview } from './preview';
import { createWorldSceneBuilder, paintGpuOverlay, worldSceneId } from '../scenes';
import { createWeatherKernel, createSparkKernel } from '../effects';
import { ATELIER_ART_SOURCES, INTERIOR_ART_SOURCES } from '../world';
import { createAssetLibrary, townRigs, type Assets, type ActorRigSource } from '../assets';
import { CONTROL_ICONS, H, W, SPELL_EFFECTS } from '../data';
import {
  Input,
  type PressIntent,
  mountTouchControls,
  type TouchButtonId,
  type TouchControlHandle,
} from '../input';
import { bindWebPage, registerServiceWorker } from '../platform';
import { Game } from './sessions/game';
import { HudOverlay, WebGpuRendererHost } from '../graphics';
import { ownRuns } from './sessions/runs';
import { createSession } from './sessions/session';
export function startBrowser(options: Readonly<{ actorRigs?: readonly ActorRigSource[]; trial?: { text: string; cue?: TrialCue } }> = {}) {
  const status = document.getElementById('status')!;
  const meter = document.getElementById('meter')!;
  const bar = document.getElementById('progress')!;
  const percent = document.getElementById('percent')!;
  const slow = document.getElementById('slow')!;
  function progress(value: number, label: string) {
    bar.setAttribute('aria-valuenow', String(value));
    percent.textContent = value + '%';
    (bar.firstElementChild as HTMLElement).style.width = value + '%';
    if (status.textContent !== label) status.textContent = label;
  }
  const retry = document.getElementById('retry')!;
  const menu = document.getElementById('menu')!;
  const actions = document.getElementById('actions')!;
  const app = document.getElementById('app')!;
  const summary=statusReader(app.appendChild(document.createElement('output')));
  const canvas = document.createElement('canvas');
  const zone = document.getElementById('zone')!;
  const journal = document.getElementById('journal')!;
  const ctx = canvas.getContext('2d')!;
  document.body.dataset.gameMode = 'title';
  const newRuntime = () => createSession<PressIntent>(99173, 192 * 1024, undefined,
    options.trial ? 99173 : crypto.getRandomValues(new Uint32Array(1))[0]);
  let runtime = newRuntime();
  const input = Input(intent => runtime.enqueue(intent), () => game?.mode === 'play');
  input.attach(canvas, W, H);
  document.body.dataset.renderer = 'none';
  const isTouchDevice =
    window.matchMedia('(pointer: coarse)').matches ||
    (navigator.maxTouchPoints ?? 0) > 0 ||
    'ontouchstart' in window;
  input.setTouchMode(isTouchDevice);

  let game: Game | null = null;
  let loadedAssets: Assets | null = null;

  function fitCanvas(): void {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const portrait = vh > vw;
    document.body.classList.toggle('portrait', portrait);
    const tall = portrait && isTouchDevice;
    // 地图铺满设备。可交互的 480×270 面板等比放在安全区中心。
    const pad = getComputedStyle(app);
    const side = Math.max(parseFloat(pad.paddingLeft), parseFloat(pad.paddingRight));
    const width = Math.max(1, vw - 2 * side);
    const height = Math.max(1, vh - 2 * Math.max(parseFloat(pad.paddingTop), parseFloat(pad.paddingBottom)));
    const raw = Math.min(width / W, height / H);
    const fit = isTouchDevice || raw < 1 ? raw : Math.floor(raw);
    const cssW = isTouchDevice ? vw : Math.max(1, Math.floor(W * fit));
    const cssH = isTouchDevice ? vh : Math.max(1, Math.floor(H * fit));
    if (isTouchDevice) document.body.style.setProperty('--hud-unit', fit + 'px');
    if (isTouchDevice) document.body.style.setProperty('--hud-side', side + 'px');
    if (isTouchDevice) document.body.style.setProperty('--map-clearance', (side + 102 * fit + 8) + 'px');
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    const panelScale = tall ? cssW / W : fit;
    const density = Math.min(2880 / Math.max(cssW, cssH), 6 / panelScale,
      Math.max(1 / panelScale, window.devicePixelRatio || 1));
    const bw = Math.max(1, Math.round(cssW * density));
    const bh = Math.max(1, Math.round(cssH * density));
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    const currentScale = isTouchDevice && !tall
      ? panelScale * Math.min(bw / cssW, bh / cssH) : bw / W;
    ctx.setTransform(currentScale, 0, 0, currentScale, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const top = tall ? parseFloat(getComputedStyle(zone).top) + 40 : parseFloat(pad.paddingTop);
    game?.setRenderScale(currentScale, tall, top / panelScale, width / panelScale);
    if (gpuHost && gpuReady) {
      gpuHost.resize(canvas.width, canvas.height, cssW, cssH);
    }
  }
  const fullscreen = document.createElement('button');
  fullscreen.id = 'fullscreen';
  fullscreen.textContent = '全屏';
  if (document.fullscreenEnabled && isTouchDevice) {
    document.body.appendChild(fullscreen);
    fullscreen.onclick = async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch {
        fullscreen.hidden = true;
      }
    };
  }

  // 主世界、地牢和菜单共用 WebGPU。具体的 Pixi 后端在宿主内按需加载。
  let gpuHost: WebGpuRendererHost | null = null;
  let gpuCanvas: HTMLCanvasElement | null = null;
  let gpuReady = false;
  let gpuFailed = false;
  let attemptedRecovery = false;
  let gpuGeneration = 0;
  const gpuHud = HudOverlay(app);
  function teardownGpuHost(): void {
    gpuGeneration++;
    computeDevice = undefined;
    try { runtime.forecast.connect(); }
    catch (error) { console.error('Forecast disconnect failed', error); }
    gpuReady = false;
    gpuCanvas = null;
    gpuHud.destroy();
    const host = gpuHost;
    gpuHost = null;
    if (host) {
      try {
        host.destroy();
      } catch {
        // 卸载/切换场景时尽力清理，宿主内部会释放渲染器与订阅。
      }
    }
    document.body.dataset.renderer = 'none';
    input.rebindPointerTarget(canvas);
  }

  let worldScene: ReturnType<typeof createWorldSceneBuilder> | null = null;
  function sceneFor(current: Game) {
    if (['title', 'slots', 'prologue', 'ending'].includes(current.mode) && !current.prologue?.arrival) {
      worldScene = null;
      return {
        sceneId: 'menu-' + runNumber, time: current.uiTime, camera: { x: 0, y: 0 },
        viewport: { logicalWidth: W, logicalHeight: H }, ground: [], sprites: [],
      };
    }
    const bounds = current.areas.bounds();
    current.worldTransform(bounds.width, bounds.height);
    worldScene ??= createWorldSceneBuilder(worldSceneFor(current, runNumber), loadedAssets!);
    return worldScene();
  }

  function stopDisplay(stage: string) {
    if (closed) return;
    const recover = stage === 'device-lost' && !attemptedRecovery;
    gpuFailed = !recover;
    document.body.dataset.rendererFailure = stage;
    delete document.body.dataset.ready;
    cancelInput();
    runtime.pause(true);
    game?.audio.setHidden(true);
    teardownGpuHost();
    meter.hidden = slow.hidden = true;
    status.hidden = false;
    menu.replaceChildren();
    actions.replaceChildren();
    menu.hidden = true;
    retry.hidden = recover;
    if (recover && game) {
      attemptedRecovery = true;
      document.body.dataset.rendererRecovery = 'requested';
      status.textContent = '正在恢复 WebGPU…';
      startGpuHost();
      return;
    }
    if (attemptedRecovery) document.body.dataset.rendererRecovery = 'failed';
    status.textContent = stage === 'capability' || stage === 'init'
      ? '需要 WebGPU。请使用支持 WebGPU 的浏览器，开启硬件加速并通过 HTTPS 访问。'
      : 'WebGPU 显示中断，游戏已暂停。请重试。';
    retry.textContent = '重试 WebGPU';
    retry.onclick = () => {
      if (closed || !gpuFailed || !game) return;
      retry.hidden = true;
      status.textContent = '正在启动 WebGPU…';
      gpuFailed = false;
      attemptedRecovery = false;
      delete document.body.dataset.rendererRecovery;
      startGpuHost();
    };
  }

  function startGpuHost(): void {
    if (closed || gpuHost || gpuFailed || !game) return;
    const generation = ++gpuGeneration;
    const host = WebGpuRendererHost({
      container: app,
      insertBefore: journal,
      width: canvas.width,
      height: canvas.height,
      cssWidth: parseFloat(canvas.style.width) || undefined,
      cssHeight: parseFloat(canvas.style.height) || undefined,
      // 每帧/首帧都查询同一 Game 的最新只读快照，不持有第二份状态。
      sceneProvider: () => (game ? sceneFor(game) : null),
      hitSource: () => game && !game.suppressImpacts ? game.combatEvents.events : null,
      timeAtTick: (tick: number) => game!.time - (game!.simTick - tick) * simulationStep,
      onComputeDevice(device) {
        if (generation !== gpuGeneration) return;
        computeDevice = device;
        runtime.forecast.connect(device);
      },
      impactStyle: element => SPELL_EFFECTS[element].impact,
      sparkFactory: createSparkKernel,
      fireflyFactory: createWeatherKernel,
      onStatus: (status) => {
        if (generation !== gpuGeneration || gpuHost !== host) return;
        if (status.phase === 'failed') {
          stopDisplay(status.failureStage ?? 'render');
        }
      },
    });
    gpuHost = host;
    void host
      .start()
      .then((result) => {
        const current = game;
        if (!current || generation !== gpuGeneration || gpuHost !== host) {
          host.destroy();
          return;
        }
        if (result.phase !== 'ready') return stopDisplay(result.failureStage ?? 'init');
        gpuReady = true;
        if (attemptedRecovery) document.body.dataset.rendererRecovery = 'ready';
        document.body.dataset.renderer = 'webgpu';
        gpuCanvas = document.getElementById('game-canvas-webgpu') as HTMLCanvasElement | null;
        if (!gpuCanvas) return stopDisplay('render');
        input.rebindPointerTarget(gpuCanvas);
        host.resize(
          canvas.width,
          canvas.height,
          parseFloat(canvas.style.width) || undefined,
          parseFloat(canvas.style.height) || undefined,
        );
        renderGameFrame(current);
        if (!gpuReady || gpuHost !== host) return;
        delete document.body.dataset.rendererFailure;
        progress(100, '准备就绪');
        meter.hidden = slow.hidden = status.hidden = retry.hidden = true;
        menu.hidden = false;
        cancelInput();
        runtime.pause(document.hidden);
        current.audio.setHidden(document.hidden);
        syncMode(current);
        last = performance.now();
        document.body.dataset.ready = '1';
        if (!started) {
          started = true;
          if (runs?.current().fixture) hidePreview = exposePreview(runs.current, loadedAssets!);
          requestAnimationFrame(frame);
          registerServiceWorker();
        }
      })
      .catch(() => {
        if (generation === gpuGeneration && gpuHost === host) stopDisplay('init');
      });
  }

  function renderGameFrame(current: Game): void {
    const host = gpuHost;
    if (!gpuReady || !host || !gpuCanvas) return;
    try {
      host.render(sceneFor(current));
      if (!host.isReady) return;
      const hud = gpuHud.draw(gpuCanvas, (ctx) =>
        paintGpuOverlay(ctx, current.renderOverlay, host.drawFireflies, host.battleParticlesDrawn),
      );
      if (!gpuCanvas.isConnected || hud === 'unavailable') stopDisplay('hud');
    } catch {
      if (gpuHost === host) stopDisplay('render');
    }
  }

  document.body.classList.toggle('touch', isTouchDevice);
  fitCanvas();
  const heldTouchKeys = new Map<TouchButtonId, string[]>();
  let touchControls: TouchControlHandle | null = null;
  function cancelInput() {
    touchControls?.cancel();
    heldTouchKeys.clear();
    input.cancel();
  }
  const details = hudDetails(() => game, cancelInput);
  if (isTouchDevice) {
    touchControls = mountTouchControls({
      onObjective: details.quest,
      onDown: (id) => {
        const keys = game?.touchKeys(id) ?? [];
        heldTouchKeys.set(id, [...keys]);
        if (keys.length) input.pressVirtual(...keys);
      },
      onUp: (id, cancelled) => {
        const keys = heldTouchKeys.get(id) ?? [];
        if (cancelled && id === 'interact') input.cancelVirtual(...keys);
        else input.releaseVirtual(...keys);
      },
      onAxis: (x, y) => input.setAxis(x, y),
    }, CONTROL_ICONS);
    document.body.appendChild(touchControls.root);
  }

  // 大触点只负责转发输入，继续沿用游戏内的存档确认和剧情状态机。
  function shortcut(parent: HTMLElement, label: string, key: string, select?: () => void): void {
    const button = document.createElement('button');
    button.textContent = label;
    const owner = game;
    button.onclick = () => {
      if (game !== owner || !button.isConnected) return;
      select?.();
      input.pressVirtual(key);
      input.releaseVirtual(key);
    };
    parent.appendChild(button);
  }

  function syncMode(current: Game): void {
    document.body.dataset.gameMode = current.mode;
    lastJournal = -Infinity;
    menu.replaceChildren();
    actions.replaceChildren();
    if (!isTouchDevice) return;
    const action = (label: string, key: string) => shortcut(actions, label, key);
    switch (current.mode) {
      case 'title':
        current.titleView().items.forEach(({ label }, i) =>
          shortcut(menu, label, 'enter', () => {
            current.focus.select('title', i);
          }),
        );
        break;
      case 'slots':
        action('返回', 'escape');
        action('上一个', 'arrowup');
        action('下一个', 'arrowdown');
        action('确认', 'enter');
        break;
      case 'prologue':
        action('跳过看摘要', 's');
        action('切换物件', 'd');
        action('互动', 'e');
        break;
      case 'dialogue':
        action('继续', 'enter');
        break;
    }
  }

  let lastJournal = -Infinity;
  let last = performance.now();
  const unlockAudio = () => game?.unlockAudio();
  const simulate = playerStep(input, (dt) => game?.update(dt));

  progress(5, '正在加载场景和人物…');
  const bundle = createAssetLibrary(0,INTERIOR_ART_SOURCES,ATELIER_ART_SOURCES).acquire(options.actorRigs ?? townRigs, (stage, done, total) => {
    if (stage === 'art') progress(5 + Math.floor(60 * done / total), '正在加载场景和人物…');
    else progress(65 + Math.floor(23 * done / total), '正在加载角色动作…');
  });
  let closed = false;
  let started = false;
  let computeDevice: GPUDevice | undefined;
  let runNumber = 0;
  let runs: ReturnType<typeof ownRuns<ReturnType<typeof makeRun>>> | undefined;
  function bindWorld(next: typeof runtime) {
    if (game && runtime === next && gpuReady)
      gpuHost?.enterScene(worldSceneId(game.activeSceneId(), game.sceneGeneration(), runNumber));
  }
  function makeRun(next = newRuntime()) {
    try {
      const fixture = localPreview();
      if (options.trial && !fixture) throw Error('Trial requires a local preview');
      const suppress = new URLSearchParams(window.location.search).get('impacts') === 'off';
      const instance = Game(loadedAssets!, ctx, input, next, fixture?.inventory,
        fixture?.quests, fixture?.story, !!fixture, suppress, () => bindWorld(next));
      if (options.trial) restoreTrial(instance, options.trial.text, options.trial.cue);
      return { game: instance, runtime: next, fixture };
    } catch (error) {
      next.dispose();
      throw error;
    }
  }
  function activate(next: ReturnType<typeof makeRun>) {
    cancelInput();
    game = next.game;
    runtime = next.runtime;
    runNumber++;
    worldScene = null;
    bindWorld(runtime);
    runtime.forecast.connect(computeDevice);
    runtime.pause(document.hidden || !gpuReady);
    game.audio.setHidden(document.hidden || !gpuReady);
    fitCanvas();
    if (gpuReady) syncMode(game);
  }
  const unbind = bindWebPage(
    {
      save: () => game?.saveNow(),
      detach: teardownGpuHost,
      unlock: unlockAudio,
      resize() {
        if (isTouchDevice && document.body.classList.contains('portrait') !== (innerHeight > innerWidth)) cancelInput();
        fullscreen.textContent = document.fullscreenElement ? '退出全屏' : '全屏';
        fitCanvas();
      },
      pause(hidden) {
        cancelInput();
        runtime.pause(hidden || !gpuReady);
        game?.audio.setHidden(hidden || !gpuReady);
        last = performance.now();
      },
      close,
    },
    isTouchDevice,
  );

  let hidePreview: (() => void) | undefined;
  function close() {
    if (closed) return;
    closed = true;
    const previous = runs, hide = hidePreview;
    runs = undefined;
    hidePreview = undefined;
    worldScene = null;
    game = null;
    loadedAssets = null;
    fullscreen.onclick = null;
    releaseAll('Browser cleanup failed',
      details.destroy, () => summary.remove(), () => hide?.(), () => touchControls?.destroy(),
      () => input.dispose(), () => previous?.dispose(), () => bundle.release(),
      () => runtime.dispose(),
    );
  }

  function frame(now: number): void {
    // Give pending WebGPU callbacks a task turn without awaiting a result or changing the rAF time.
    if (!runtime.forecast.inFlight()) return advanceFrame(now);
    const source = game?.combatEvents.events;
    setTimeout(() => {
      if (source === game?.combatEvents.events && now >= last) advanceFrame(now);
      else if (!closed) requestAnimationFrame(frame);
    }, 0);
  }
  function advanceFrame(now: number): void {
    if (!game) return;
    if (!gpuReady) {
      if (!gpuHost && !gpuFailed && !document.hidden) startGpuHost();
      requestAnimationFrame(frame);
      return;
    }
    if (!details.paused()) runtime.advance(Math.max(0, (now - last) / 1000), simulate);
    last = now;
    if (document.body.dataset.gameMode !== game.mode) syncMode(game);
    if (touchControls && document.body.classList.contains('portrait') && now - lastJournal > 120) {
      updateJournal(game, zone, journal, actions);
      lastJournal = now;
    }
    if (touchControls && game.mode === 'play') touchControls.update(game.touchHudState());
    summary.update(now,game);
    renderGameFrame(game);
    requestAnimationFrame(frame);
  }

  bundle.ready
    .then((assets) => {
      if (closed) return;
      progress(90, '正在绘制晨星镇…');
      loadedAssets = assets;
      const first = makeRun(runtime);
      runs = ownRuns(first, makeRun, activate);
      activate(first);
      progress(95, '正在启动 WebGPU…');
      startGpuHost();
    })
    .catch((err: unknown) => {
      if (closed) return;
      unbind();
      teardownGpuHost();
      close();
      meter.hidden = slow.hidden = true;
      console.error(err);
      status.textContent = '素材加载失败，请检查网络后重试';
      retry.hidden = false;
    });
}
