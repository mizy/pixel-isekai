import { statusReader } from './sessions/statusReader';
import { worldSceneFor } from './sessions/presentation';
import { step as simulationStep } from './clocks/clock';
import { playerStep } from './simulation-steps/player';
import { exposePreview, localPreview } from './preview';
import { paintGpuOverlay } from '../scenes';
import { createFireflyKernel, createSparkKernel } from '../effects';
import { createAssetLibrary, townRigs, type Assets, type ActorRigSource } from '../assets';
import { CONTROL_ICONS, H, W } from '../data';
import type { FireHitListener, FireHitSource } from '../graphics';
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
import { buildWorldSceneInput as buildGpuScene } from '../scenes';
import { createSession } from './sessions/session';

export function startBrowser(options: Readonly<{ actorRigs?: readonly ActorRigSource[] }> = {}) {
  // 《像素尽头》（Pixel's End）入口 — WebGPU 唯一显示后端，逻辑分辨率 480×270
  // 渲染升级：canvas backing 按「CSS 显示尺寸 × devicePixelRatio」动态设置（上限 6× / 2880×1620），
  // ctx.setTransform(scale,…) 后所有玩法/UI 仍用 480×270 逻辑坐标绘制，文字在最终物理像素上原生栅格化。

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
  // Detached working surface for UI layout and asset rasterization.
  const zone = document.getElementById('zone')!;
  const journal = document.getElementById('journal')!;


  const ctx = canvas.getContext('2d')!;
  document.body.dataset.gameMode = 'title';

  const runtime = createSession<PressIntent>(99173, 192 * 1024);
  const input = Input(runtime.enqueue, () => game?.mode === 'play');
  input.attach(canvas, W, H);
  document.body.dataset.renderer = 'none';

  // 触屏设备（手机/平板）：启用虚拟摇杆与按键，画布允许非整数缩放以铺满屏幕
  const isTouchDevice =
    window.matchMedia('(pointer: coarse)').matches ||
    (navigator.maxTouchPoints ?? 0) > 0 ||
    'ontouchstart' in window;
  input.setTouchMode(isTouchDevice);

  const MAX_RENDER_SCALE = 6; // ≤ 2880×1620 backing，防止爆内存
  let currentScale = 3;
  let game: Game | null = null;
  let loadedAssets: Assets | null = null;

  function fitCanvas(): void {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const portrait = vh > vw;
    document.body.classList.toggle('portrait', portrait);
    const tall = portrait && isTouchDevice;
    const margin = isTouchDevice && !tall ? 8 : 0;
    // 横屏画布居中在 #app 的安全区内。指针和 HUD 均从同一画布读取实际边界。
    const pad = getComputedStyle(app);
    const width = vw - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight);
    const height = vh - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom);
    const raw = Math.min((width - margin) / W, (height - margin) / H);
    const cssScale = isTouchDevice || raw < 1 ? raw : Math.floor(raw);
    const cssW = tall ? vw : Math.max(1, Math.floor(W * cssScale));
    const cssH = tall ? vh : Math.max(1, Math.floor(H * cssScale));
    document.body.classList.toggle('narrow-sides', !tall && width - cssW < 144);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    const dpr = window.devicePixelRatio || 1;
    const scale = Math.min(
      MAX_RENDER_SCALE,
      Math.max(1, (cssW * dpr) / W),
      tall ? (2880 * cssW) / (cssH * W) : MAX_RENDER_SCALE,
    );
    const bw = Math.round(W * scale);
    const bh = Math.round(tall ? (bw * cssH) / cssW : H * scale);
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    currentScale = bw / W;
    ctx.setTransform(currentScale, 0, 0, currentScale, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const top = tall ? parseFloat(getComputedStyle(zone).top) + 40 : 0;
    game?.setRenderScale(currentScale, tall, (top * W) / cssW);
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
  function hitSourceOf(current: Game): FireHitSource {
    // 只向渲染器暴露订阅能力；事件由 Game 发布并持有。
    return Object.freeze({
      onFireHit: (listener: FireHitListener) => current.onFireHit(listener),
      offFireHit: (listener: FireHitListener) => current.offFireHit(listener),
    });
  }

  function teardownGpuHost(): void {
    gpuGeneration++;
    runtime.forecast.connect();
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

  let worldScene: ReturnType<typeof worldSceneFor> | null = null;
  function sceneFor(current: Game) {
    if (['title', 'slots', 'prologue', 'ending'].includes(current.mode)) {
      return {
        sceneId: 'menu', time: current.uiTime, camera: { x: 0, y: 0 },
        viewport: { logicalWidth: W, logicalHeight: H }, ground: [], sprites: [],
      };
    }
    const bounds = current.inDungeon ? current.dungeon?.data : undefined;
    current.worldTransform(bounds?.width, bounds?.height);
    return loadedAssets && worldScene ? buildGpuScene(worldScene, loadedAssets) : null;
  }

  function stopDisplay(stage: string) {
    if (closed) return;
    const recover = stage === 'device-lost' && !attemptedRecovery;
    gpuFailed = !recover;
    document.body.dataset.rendererFailure = stage;
    delete document.body.dataset.ready;
    input.cancel();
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
      startGpuHost(game);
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
      startGpuHost(game);
    };
  }

  function startGpuHost(current: Game): void {
    if (closed || gpuHost || gpuFailed) return;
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
      hitSource: current.suppressImpacts ? undefined : hitSourceOf(current),
      timeAtTick: (tick: number) => current.time - (current.simTick - tick) * simulationStep,
      onComputeDevice(device) {
        if (generation === gpuGeneration) runtime.forecast.connect(device);
      },
      sparkFactory: createSparkKernel,
      fireflyFactory: createFireflyKernel,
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
        if (generation !== gpuGeneration || gpuHost !== host) {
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
        input.cancel();
        runtime.pause(document.hidden);
        current.audio.setHidden(document.hidden);
        syncMode(current);
        last = performance.now();
        document.body.dataset.ready = '1';
        if (!started) {
          started = true;
          if (fixtureEnabled) hidePreview = exposePreview(current, loadedAssets!, runtime, fixtureEnabled);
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
  if (isTouchDevice) {
    touchControls = mountTouchControls({
      onDown: (id) => {
        const keys = game?.touchKeys(id) ?? [];
        heldTouchKeys.set(id, [...keys]);
        if (keys.length) input.pressVirtual(...keys);
      },
      onUp: (id) => {
        const keys = heldTouchKeys.get(id) ?? [];
        if (keys.length) input.releaseVirtual(...keys);
      },
      onAxis: (x, y) => input.setAxis(x, y),
    }, CONTROL_ICONS);
    document.body.appendChild(touchControls.root);
  }

  // 大触点只负责转发输入，继续沿用游戏内的存档确认和剧情状态机。
  function shortcut(parent: HTMLElement, label: string, key: string, select?: () => void): void {
    const button = document.createElement('button');
    button.textContent = label;
    button.onclick = () => {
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

  function updateJournal(current: Game): void {
    // 城镇与地牢由画布绘制对白，只有竖屏序章交给手机界面。
    const speech = current.mode === 'prologue' ? current.prologue?.dialogueReadout : null;
    let heading = '';
    let detail = '';
    let location = '像素尽头';
    if (current.mode === 'play' || current.mode === 'dialogue') {
      location = current.inDungeon ? '腐朽地牢' : current.regionName();
    } else if (current.mode === 'prologue') {
      location = '第一幕 · 没画完的稿';
      if (current.prologue?.phase === 'recap') heading = '点击继续，前往晨星镇';
      else if (current.prologue?.phase === 'explore' && current.prologue.introT <= 0)
        heading = current.prologue.selectedLabel;
    } else if (current.mode === 'slots') {
      heading = current.slotMode === 'new' ? '选择新游戏的存档位置' : '选择要管理的存档';
      detail = current.slotMsg || '选择槽位后点确认，已有存档会再次询问。';
    }
    if (speech) {
      heading = speech.speaker;
      detail = speech.visibleText;
    }
    if (current.mode === 'prologue' && current.prologue) {
      const advance = actions.lastElementChild;
      const label = speech ? (speech.complete ? '继续' : '补全本句') : current.prologue.phase === 'recap' ? '继续' : '互动';
      if (advance && advance.textContent !== label) advance.textContent = label;
    }
    if (zone.textContent !== location) zone.textContent = location;
    journal.hidden = !heading;
    journal.classList.toggle(
      'focus-label',
      current.mode === 'prologue' && !speech && !!current.prologue && current.prologue.sel < 2,
    );
    if (journal.firstElementChild!.textContent !== heading) journal.firstElementChild!.textContent = heading;
    if (journal.lastElementChild!.textContent !== detail) journal.lastElementChild!.textContent = detail;
  }

  let lastJournal = -Infinity;
  let last = performance.now();
  const unlockAudio = () => game?.unlockAudio();
  const simulate = playerStep(input, (dt) => game?.update(dt));

  progress(5, '正在加载场景和人物…');
  const bundle = createAssetLibrary().acquire(options.actorRigs ?? townRigs, (stage, done, total) => {
    if (stage === 'art') progress(5 + Math.floor(60 * done / total), '正在加载场景和人物…');
    else progress(65 + Math.floor(23 * done / total), '正在加载角色动作…');
  });
  let closed = false;
  let started = false;
  let fixtureEnabled: ReturnType<typeof localPreview>;
  const unbind = bindWebPage(
    {
      save: () => game?.saveNow(),
      detach: teardownGpuHost,
      unlock: unlockAudio,
      resize() {
        fullscreen.textContent = document.fullscreenElement ? '退出全屏' : '全屏';
        fitCanvas();
      },
      pause(hidden) {
        input.cancel();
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
    summary.remove();
    hidePreview?.();
    hidePreview = undefined;
    closed = true;
    fullscreen.onclick = null;
    input.dispose();
    touchControls?.destroy();
    game?.audio.dispose();
    game?.dispose();
    bundle.release();
    loadedAssets = null;
    runtime.dispose();
    worldScene = null;
    game = null;
  }

  function frame(now: number): void {
    if (!game) return;
    if (!gpuReady) {
      if (!gpuHost && !gpuFailed && !document.hidden) startGpuHost(game);
      requestAnimationFrame(frame);
      return;
    }
    runtime.advance(Math.max(0, (now - last) / 1000), simulate);
    last = now;
    if (document.body.dataset.gameMode !== game.mode) syncMode(game);
    if (touchControls && document.body.classList.contains('portrait') && now - lastJournal > 120) {
      updateJournal(game);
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
      const fixture = localPreview();
      const suppressImpacts = new URLSearchParams(window.location.search).get('impacts') === 'off';
      game = Game(
        assets, ctx, input, runtime, fixture?.inventory, fixture?.quests, fixture?.story,
        !!fixture, suppressImpacts,
      );
      worldScene = worldSceneFor(game);
      fixtureEnabled = fixture;
      runtime.pause(true);
      fitCanvas();
      progress(95, '正在启动 WebGPU…');
      startGpuHost(game);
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
