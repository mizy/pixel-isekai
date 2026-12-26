import { step as simulationStep } from './clocks/clock';
import { playerStep } from './simulation-steps/player';
import { exposePreview, localPreview } from './preview';
import { paintGpuOverlay } from './sessions/battlePainting';
import { createFireflyKernel, createSparkKernel } from '../effects';
import { createAssetLibrary, type Assets, type ActorRigSource } from '../assets';
import { H, W } from '../data';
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
  // 《像素尽头》（Pixel's End）入口 — WebGPU 主场景和 Canvas 兼容显示，逻辑分辨率 480×270
  // 渲染升级：canvas backing 按「CSS 显示尺寸 × devicePixelRatio」动态设置（上限 6× / 2880×1620），
  // ctx.setTransform(scale,…) 后所有玩法/UI 仍用 480×270 逻辑坐标绘制，文字在最终物理像素上原生栅格化。

  const status = document.getElementById('status')!;
  const retry = document.getElementById('retry')!;
  const menu = document.getElementById('menu')!;
  const actions = document.getElementById('actions')!;
  const app = document.getElementById('app')!;
  const canvas = document.createElement('canvas');
  canvas.id = 'game-canvas';
  const zone = document.getElementById('zone')!;
  const journal = document.getElementById('journal')!;
  app.insertBefore(canvas, journal);

  const ctx = canvas.getContext('2d')!;
  document.body.dataset.gameMode = 'title';

  const runtime = createSession<PressIntent>(99173, 192 * 1024);
  const input = Input(runtime.enqueue);
  input.attach(canvas, W, H);
  const preferWebGpu = new URLSearchParams(window.location.search).get('renderer') !== 'canvas';
  document.body.dataset.renderer = 'canvas';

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
    const raw = Math.min((vw - margin) / W, (vh - margin) / H);
    const cssScale = isTouchDevice || raw < 1 ? raw : Math.floor(raw);
    const cssW = tall ? vw : Math.max(1, Math.floor(W * cssScale));
    const cssH = tall ? vh : Math.max(1, Math.floor(H * cssScale));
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
    } else if (game) {
      game.render();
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

  // 主世界和地牢优先 WebGPU。具体的 Pixi 后端在宿主内按需加载。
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
    if (preferWebGpu) document.body.dataset.renderer = 'canvas';
    input.rebindPointerTarget(canvas);
  }

  function startGpuHost(current: Game): void {
    if (gpuHost || gpuFailed) return;
    const generation = ++gpuGeneration;
    const host = WebGpuRendererHost({
      container: app,
      fallbackCanvas: canvas,
      width: canvas.width,
      height: canvas.height,
      cssWidth: parseFloat(canvas.style.width) || undefined,
      cssHeight: parseFloat(canvas.style.height) || undefined,
      // 每帧/首帧都查询同一 Game 的最新只读快照，不持有第二份状态。
      sceneProvider: () => (game && loadedAssets ? buildGpuScene(game, loadedAssets!) : null),
      hitSource: current.suppressImpacts ? undefined : hitSourceOf(current),
      timeAtTick: (tick: number) => current.time - (current.simTick - tick) * simulationStep,
      onComputeDevice(device) {
        if (generation === gpuGeneration) runtime.forecast.connect(device);
      },
      sparkFactory: createSparkKernel,
      fireflyFactory: createFireflyKernel,
      onStatus: (status) => {
        if (generation !== gpuGeneration || gpuHost !== host) return;
        if (status.phase === 'fallback') {
          const stage = status.failureStage;
          if (stage) document.body.dataset.rendererFailure = stage;
          if (stage === 'device-lost' && !attemptedRecovery) {
            attemptedRecovery = true;
            document.body.dataset.rendererRecovery = 'requested';
          } else if (stage !== 'scene-unavailable' && stage !== 'forced-canvas') {
            gpuFailed = true;
            if (attemptedRecovery) document.body.dataset.rendererRecovery = 'canvas';
          }
          queueMicrotask(() => {
            if (generation === gpuGeneration && gpuHost === host) teardownGpuHost();
          });
        }
      },
    });
    gpuHost = host;
    void host
      .start()
      .then((status) => {
        if (generation !== gpuGeneration || gpuHost !== host) {
          host.destroy();
          return;
        }
        if (status.phase !== 'ready') {
          if (status.failureStage !== 'scene-unavailable') gpuFailed = true;
          teardownGpuHost();
          return;
        }
        gpuReady = true;
        if (attemptedRecovery) document.body.dataset.rendererRecovery = 'ready';
        document.body.dataset.renderer = 'webgpu';
        gpuCanvas = document.getElementById('game-canvas-webgpu') as HTMLCanvasElement | null;
        // GPU 画布显示后会盖住原 Canvas；将同一套指针监听重绑到可见画布。
        input.rebindPointerTarget(gpuCanvas ?? canvas);
        host.resize(
          canvas.width,
          canvas.height,
          parseFloat(canvas.style.width) || undefined,
          parseFloat(canvas.style.height) || undefined,
        );
        // 触控层始终挂在 body 上，GPU 画布不得覆盖它。
        if (touchControls && !touchControls.root.isConnected) document.body.appendChild(touchControls.root);
      })
      .catch((err: unknown) => {
        console.warn('[renderer] WebGPU启动失败，回退 Canvas 2D', err);
        if (generation === gpuGeneration && gpuHost === host) {
          gpuFailed = true;
          teardownGpuHost();
        }
      });
  }

  function renderGameFrame(current: Game): void {
    if (!preferWebGpu) {
      current.render();
      return;
    }
    if (gpuHost && current.mode !== 'play') teardownGpuHost();
    if (gpuReady && gpuHost && loadedAssets) {
      if (current.mode === 'play') {
        const bounds = current.inDungeon ? current.dungeon?.data : undefined;
        current.worldTransform(bounds?.width, bounds?.height);
      }
      const scene = current.mode === 'play' ? buildGpuScene(current, loadedAssets) : null;
      if (scene) {
        const host = gpuHost;
        host.render(scene);
        if (!host.isReady) {
          gpuHud.destroy();
          current.render();
          return;
        }
        // 世界渲染完成后，把同一份动态效果和 HUD画到独立透明覆盖层；不截获指针。
        const hud = gpuCanvas && gpuHud.draw(gpuCanvas, (ctx) =>
          paintGpuOverlay(ctx, current.renderOverlay, host.drawFireflies, host.battleParticlesDrawn),
        );
        if (!gpuCanvas?.isConnected || hud === 'unavailable') {
          // Never leave a playable world without combat telegraphs and health.
          document.body.dataset.rendererFailure = 'hud';
          gpuFailed = true;
          teardownGpuHost();
          current.render();
        }
        return;
      }
      // 结束游玩或切菜单：销毁宿主与订阅，恢复 Canvas。
      teardownGpuHost();
      current.render();
      return;
    }
    if (!gpuHost && !gpuFailed && current.mode === 'play' && loadedAssets) {
      if (buildGpuScene(current, loadedAssets)) startGpuHost(current);
    }
    // 宿主正在异步初始化或不可用期间，继续由原 Canvas 2D 渲染。
    current.render();
  }

  fitCanvas();

  const heldTouchKeys = new Map<TouchButtonId, string[]>();
  let touchControls: TouchControlHandle | null = null;
  if (isTouchDevice) {
    document.body.classList.add('touch');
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
    });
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
        action('跳过序章', 's');
        action('切换物件', 'd');
        action('互动 / 继续', 'e');
        break;
      case 'dialogue':
        action('继续', 'enter');
        break;
    }
  }

  function updateJournal(current: Game): void {
    const line = current.mode === 'dialogue' ? current.dialogue : current.prologue?.dlg;
    const speech = line?.lines[line.index];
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
      detail = speech.text;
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

  const bundle = createAssetLibrary().acquire(options.actorRigs);
  let closed = false;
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
        runtime.pause(hidden);
        game?.audio.setHidden(hidden);
        last = performance.now();
      },
      close,
    },
    isTouchDevice,
  );

  let hidePreview: (() => void) | undefined;
  function close() {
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
    game = null;
  }

  function frame(now: number): void {
    if (!game) return;
    // 供 CSS 判断是否隐藏会遮挡弹窗的触屏摇杆/按键（play / pause / title 保留）
    runtime.advance(Math.max(0, (now - last) / 1000), simulate);
    last = now;
    if (document.body.dataset.gameMode !== game.mode) syncMode(game);
    if (touchControls && document.body.classList.contains('portrait') && now - lastJournal > 120) {
      updateJournal(game);
      lastJournal = now;
    }
    if (touchControls && game.mode === 'play') touchControls.update(game.touchHudState());
    renderGameFrame(game);
    requestAnimationFrame(frame);
  }

  status.textContent = '正在绘制晨星镇…';

  bundle.ready
    .then((assets) => {
      if (closed) return;
      loadedAssets = assets;
      const fixture = localPreview();
      const suppressImpacts = new URLSearchParams(window.location.search).get('impacts') === 'off';
      game = Game(
        assets, ctx, input, runtime, fixture?.inventory, fixture?.quests, fixture?.story,
        !!fixture, suppressImpacts,
      );
      if (fixture) hidePreview = exposePreview(game, assets, runtime, fixture);
      // 首次用户手势解锁 WebAudio（浏览器自动播放策略）
      game.audio.setHidden(document.hidden);
      runtime.pause(document.hidden);
      fitCanvas();
      syncMode(game);
      status.hidden = true;
      retry.hidden = true;
      document.body.dataset.ready = '1';
      requestAnimationFrame(frame);
      registerServiceWorker();
    })
    .catch((err: unknown) => {
      if (closed) return;
      unbind();
      teardownGpuHost();
      close();
      console.error(err);
      status.textContent = '素材加载失败，请检查网络后重试';
      retry.hidden = false;
    });
}
