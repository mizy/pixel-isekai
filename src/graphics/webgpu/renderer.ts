import { createWorldPasses, type OverlayDraw } from '../passes/world';
import { createBattleParticles } from '../particles/battle';
import { createImpacts, type SparkFactory } from '../particles/impacts';
import type { Application, Container, Sprite, WebGPURenderer } from 'pixi.js';
import { ShockwaveLifecycle } from '../postprocessing/waves';
import { createFrameExtractor } from '../extraction/frame';
import { SceneSpriteLayer } from '../sprites/layer';
import type { FireHitSourceProvider, FireHitSource, FireHitEvent } from './events';
import type { PixiModule } from './pixi';
import type {
  RendererBackendName,
  RendererDiagnostics,
  SceneInput,
  ShockwaveHandle,
  ShockwaveRequest,
} from './scene';
import { FireHitSubscription } from './subscription';
import { validateDraw } from './validation';

export type RendererFailureStage = 'capability' | 'import' | 'init' | 'backend' | 'first-frame';

export function RendererInitError(
  stage: RendererFailureStage,
  message: string,
  actualBackend: RendererBackendName | null = null,
  cause?: unknown,
) {
  return Object.assign(new Error(message, { cause }), { name: 'RendererInitError', stage, actualBackend });
}

export type ImpactStyle = (element: FireHitEvent['element']) => Readonly<{
  sparks: boolean; wave: Omit<ShockwaveRequest, 'x' | 'y'>;
}>;

export interface WebGpuSceneRendererOptions {
  /** A canvas that has not had a 2D/WebGL context requested on it. */
  readonly canvas: HTMLCanvasElement;
  width: number;
  height: number;
  /** Subscription-only source; the renderer owns and releases its single listener. */
  readonly impactStyle?: ImpactStyle;
  readonly sparkFactory?: SparkFactory;
  /** Session compute shares the device owned by this Pixi host. */
  readonly onComputeDevice?: (device: GPUDevice) => void;
  readonly fireflyFactory?: SparkFactory;
  readonly hitSource?: FireHitSource | FireHitSourceProvider;
  readonly timeAtTick?: (tick: number) => number;
  readonly onDeviceLost?: (info: { reason: string; message: string }) => void;
  readonly onRenderError?: (error: unknown) => void;
}
interface LostInfoLike {
  readonly reason?: string;
  readonly message?: string;
}

function mapRendererType(pixi: PixiModule, type: number): RendererBackendName {
  if (type === pixi.RendererType.WEBGPU) return 'webgpu';
  if (type === pixi.RendererType.WEBGL) return 'webgl';
  if (type === pixi.RendererType.CANVAS) return 'canvas';
  return 'unknown';
}

/** Pre-flight capability check before any canvas context is requested. */
export function webGpuCapability(): { secureContext: boolean; navigatorGpu: boolean } {
  const secureContext = typeof window !== 'undefined' && window.isSecureContext === true;
  const nav = typeof navigator === 'undefined' ? null : (navigator as Navigator & { gpu?: unknown });
  return { secureContext, navigatorGpu: !!nav && 'gpu' in nav && !!nav.gpu };
}

/**
 * PixiJS 8 world renderer using the WebGPU backend only.
 *
 * Lifecycle is entirely host-driven: init(), resize(), render(), destroy().
 * No ticker is started, so the host keeps the existing fixed-step rAF loop.
 */
export type WebGpuSceneRenderer = ReturnType<typeof WebGpuSceneRenderer>;
export function WebGpuSceneRenderer(options: WebGpuSceneRendererOptions) {
  // Supplying the device to Pixi gives this host sole responsibility for recovery.
  // A Pixi-only replacement would leave the compute and effect buffers on the lost device.
  let ownedDevice: GPUDevice | undefined;
  function releaseDevice() {
    const device = ownedDevice;
    ownedDevice = undefined;
    device?.destroy();
  }
  let battle: Awaited<ReturnType<typeof createBattleParticles>> | undefined;
  let submittedBattle = false;
  function checked(draw: () => void): Promise<void> {
    const device = (self.app?.renderer as WebGPURenderer | undefined)?.gpu?.device;
    if (!device || !self.isInitialized) throw new Error('WebGPU device unavailable for drawing');
    return validateDraw(device, draw);
  }
  function monitor(draw: () => void): void {
    const report = options.onRenderError;
    if (!report) return draw();
    void checked(draw).catch(error => {
      if (self.isInitialized) report(error);
    });
  }
  const self = {
    canvas: options.canvas,
    onDeviceLost: options.onDeviceLost,
    hitSource: options.hitSource ?? null,
    hitSubscription: FireHitSubscription((event) => {
      const preset = options.impactStyle?.(event.element);
      if (preset?.sparks ?? true) self.impacts?.spawnImpact(event.position.x, event.position.y, options.timeAtTick?.(event.tick));
      self.triggerShockwave({ ...event.position, ...preset?.wave });
    }),
    width: Math.max(1, Math.floor(options.width)),
    height: Math.max(1, Math.floor(options.height)),
    initialized: false,
    destroyed: false,
    impacts: null as Awaited<ReturnType<typeof createImpacts>> | null,
    deviceLost: false,
    actualBackend: null as RendererBackendName | null,
    tickerStarted: false,
    pixi: null as PixiModule | null,
    app: null as Application | null,
    worldRoot: null as Container | null,
    groundLayer: null as Container | null,
    depthLayer: null as Container | null,
    overlayLayer: null as Container | null,
    spriteLayer: null as SceneSpriteLayer | null,
    postSprite: null as Sprite | null,
    passes: null as ReturnType<typeof createWorldPasses> | null,
    shockwaves: ShockwaveLifecycle(),
    sceneId: undefined as string | undefined,
    frameCount: 0,
    lastGroundPatches: 0,
    lastSprites: 0,
    lastOverlaySprites: 0,
    get element(): HTMLCanvasElement {
      return this.canvas;
    },
    get backend(): RendererBackendName | null {
      return this.actualBackend;
    },
    get isInitialized(): boolean {
      return this.initialized && !this.destroyed && !this.deviceLost;
    },
    get isDeviceLost(): boolean {
      return this.deviceLost;
    },
    async init(): Promise<void> {
      if (this.initialized) return;
      if (this.destroyed) throw RendererInitError('init', 'renderer has been destroyed');

      const cap = webGpuCapability();
      if (!cap.secureContext || !cap.navigatorGpu) {
        throw RendererInitError(
          'capability',
          !cap.secureContext
            ? 'WebGPU requires a secure context (HTTPS or localhost)'
            : 'navigator.gpu is unavailable',
        );
      }

      let pixi: PixiModule;
      try {
        pixi = await import('pixi.js');
      } catch (cause) {
        throw RendererInitError('import', 'failed to load PixiJS 8', null, cause);
      }
      if (this.destroyed) return;
      this.pixi = pixi;

      const app = new pixi.Application();
      try {
        const adapter = await navigator.gpu.requestAdapter();
        if (this.destroyed) return;
        if (!adapter) throw Error('No WebGPU adapter available');
        ownedDevice = await adapter.requestDevice({ label: 'Pixel Isekai scene' });
        if (this.destroyed) return releaseDevice();
        await app.init({
          gpu: { adapter, device: ownedDevice },
          canvas: this.canvas,
          preference: 'webgpu',
          autoStart: false,
          sharedTicker: false,
          width: this.width,
          height: this.height,
          resolution: 1,
          autoDensity: false,
          antialias: false,
          backgroundAlpha: 0,
          background: 0x000000,
        });
      } catch (cause) {
        try {
          app.destroy({ removeView: false }, false);
        } catch {
          // Cleanup is best-effort after a failed init.
        }
        releaseDevice();
        throw RendererInitError('init', 'PixiJS WebGPU initialisation failed', null, cause);
      }

      if (this.destroyed) {
        try {
          app.destroy({ removeView: false }, { children: true });
        } finally {
          releaseDevice();
        }
        return;
      }
      // Explicit backend verification: never silently accept a WebGL fallback.
      const renderer = app.renderer as unknown as {
        type: number;
        gpu?: { device?: { lost?: Promise<LostInfoLike> } };
      };
      this.actualBackend = mapRendererType(pixi, renderer.type);
      if (renderer.type !== pixi.RendererType.WEBGPU || renderer.gpu?.device !== ownedDevice) {
        try {
          app.destroy({ removeView: false }, false);
        } catch {
          // Best-effort cleanup.
        }
        releaseDevice();
        throw RendererInitError(
          'backend',
          `PixiJS did not bind the requested WebGPU device (backend: ${this.actualBackend})`,
          this.actualBackend,
        );
      }

      // Domain-events/ticker policy: the host drives rendering explicitly.
      const ticker = app.ticker;
      if (ticker) {
        ticker.autoStart = false;
        ticker.stop();
        this.tickerStarted = ticker.started;
      }
      this.app = app;

      const deviceLost = renderer.gpu?.device?.lost;
      if (deviceLost) void this.watchDeviceLoss(deviceLost);

      const device = renderer.gpu?.device as GPUDevice | undefined;
      const context = this.canvas.getContext('webgpu');
      if (options.sparkFactory && device && context) {
        const impacts = await createImpacts(device, context, options.sparkFactory, options.fireflyFactory)
          .catch(() => null); // Optional effects cannot invalidate a healthy Pixi device.
        if (this.destroyed || this.deviceLost) {
          impacts?.dispose();
          return;
        }
        this.impacts = impacts;
      }
      if (device && context) {
        const batch = await createBattleParticles(device, context).catch(() => undefined);
        if (this.destroyed || this.deviceLost) {
          batch?.dispose();
          return;
        }
        battle = batch;
      }
      this.createSceneGraph(pixi, app);
      try {
        if (typeof this.hitSource !== 'function') this.hitSubscription.bind(this.hitSource);
      } catch (cause) {
        this.destroy();
        throw RendererInitError('init', 'failed to subscribe to fire-hit source', this.actualBackend, cause);
      }
      this.initialized = true;
      if (device) options.onComputeDevice?.(device);
    },
    async watchDeviceLoss(lost: Promise<LostInfoLike>): Promise<void> {
      const info = await lost.catch(() => ({ reason: 'unknown', message: 'device lost promise rejected' }));
      if (this.destroyed || this.deviceLost) return;
      this.deviceLost = true;
      this.passes?.dispose();
      battle?.dispose();
      battle = undefined;
      this.impacts?.dispose();
      this.onDeviceLost?.({
        reason: String(info?.reason ?? 'unknown'),
        message: String(info?.message ?? ''),
      });
    },
    createSceneGraph(pixi: PixiModule, app: Application): void {
      const worldRoot = new pixi.Container();
      const groundLayer = new pixi.Container();
      const depthLayer = new pixi.Container();
      depthLayer.sortableChildren = true;
      worldRoot.addChild(groundLayer, depthLayer);

      const postSprite = new pixi.Sprite(pixi.Texture.EMPTY);
      postSprite.anchor.set(0, 0);
      postSprite.width = this.width;
      postSprite.height = this.height;

      const overlayLayer = new pixi.Container();
      overlayLayer.sortableChildren = false;

      app.stage.addChild(postSprite, overlayLayer);

      this.worldRoot = worldRoot;
      this.groundLayer = groundLayer;
      this.depthLayer = depthLayer;
      this.overlayLayer = overlayLayer;
      this.spriteLayer = SceneSpriteLayer(groundLayer, depthLayer, overlayLayer);
      this.postSprite = postSprite;
      this.passes = createWorldPasses(pixi, app, worldRoot, postSprite, this.width, this.height);
    },
    resize(width: number, height: number, cssWidth?: number, cssHeight?: number): void {
      const nextW = Math.max(1, Math.floor(width));
      const nextH = Math.max(1, Math.floor(height));
      if (cssWidth !== undefined) this.canvas.style.width = `${Math.max(0, cssWidth)}px`;
      if (cssHeight !== undefined) this.canvas.style.height = `${Math.max(0, cssHeight)}px`;
      if (nextW === this.width && nextH === this.height) return;

      submittedBattle = false;
      this.width = nextW;
      this.height = nextH;
      if (!this.app || this.deviceLost || !this.passes || !this.postSprite) return;

      this.app.renderer.resize(nextW, nextH, 1);
      this.passes.resize(nextW, nextH);
      this.postSprite.width = nextW;
      this.postSprite.height = nextH;
    },
    triggerShockwave(request: ShockwaveRequest): ShockwaveHandle {
      if (!this.initialized || this.destroyed || this.deviceLost || !this.pixi) {
        return { stop: () => undefined };
      }
      return this.shockwaves.trigger(request, this.pixi);
    },
    clearEffects(): void {
      this.shockwaves.clear(this.postSprite);
    },
    get drawFireflies(): OverlayDraw | undefined {
      const draw = this.isInitialized ? this.passes?.drawFireflies : undefined;
      if (!draw || !options.onRenderError) return draw;
      const submit: OverlayDraw = frame => {
        if (!this.isInitialized || this.passes?.drawFireflies !== draw) return false;
        let submitted = false;
        monitor(() => { submitted = draw(frame); });
        return submitted;
      };
      return Object.assign(submit, { hasLighting: draw.hasLighting });
    },
    get battleParticlesDrawn(): boolean {
      return this.isInitialized && submittedBattle;
    },
    enterScene(id: string): void {
      if (!this.isInitialized || id === this.sceneId) return;
      this.spriteLayer?.clear();
      this.clearEffects();
      this.impacts?.clear();
      this.sceneId = id;
      if (typeof this.hitSource === 'function') this.hitSubscription.bind(this.hitSource(id));
      else this.hitSubscription.reset();
    },
    renderFirstFrame(scene: SceneInput): Promise<void> {
      return checked(() => drawScene(scene));
    },
    render(scene: SceneInput): void {
      if (!this.isInitialized) return;
      monitor(() => drawScene(scene));
    },
    diagnostics(): RendererDiagnostics {
      return {
        requestedBackend: 'webgpu',
        actualBackend: this.actualBackend,
        initialized: this.initialized,
        destroyed: this.destroyed,
        deviceLost: this.deviceLost,
        width: this.width,
        height: this.height,
        frameCount: this.frameCount,
        lastGroundPatches: this.lastGroundPatches,
        lastSprites: this.lastSprites,
        actorStats: this.spriteLayer?.actorStats,
        lastOverlaySprites: this.lastOverlaySprites,
        activeShockwaves: this.shockwaves.activeCount,
        shockwaveFrames: this.shockwaves.frames,
        sceneTextureWidth: this.passes?.hasTarget ? this.width : 0,
        sceneTextureHeight: this.passes?.hasTarget ? this.height : 0,
        cachedBaseTextures: this.spriteLayer?.cachedBaseTextures ?? 0,
        cachedFramedTextures: this.spriteLayer?.cachedFramedTextures ?? 0,
        tickerStarted: this.tickerStarted,
      };
    },
    destroy(): void {
      if (this.destroyed) return;
      this.destroyed = true;
      this.initialized = false;
      this.passes?.dispose();
      this.passes = null;
      this.hitSubscription.dispose();
      battle?.dispose();
      battle = undefined;
      this.impacts?.dispose();
      this.impacts = null;

      const postSprite = this.postSprite;
      this.postSprite = null;
      this.shockwaves.destroy(postSprite);

      const spriteLayer = this.spriteLayer;
      this.spriteLayer = null;
      spriteLayer?.clear();

      const app = this.app;
      this.app = null;
      if (this.worldRoot && !this.worldRoot.parent) {
        this.worldRoot.destroy({ children: true, texture: false, textureSource: false });
      }
      this.worldRoot = null;
      this.groundLayer = null;
      this.depthLayer = null;
      this.overlayLayer = null;

      if (app) {
        try {
          app.ticker?.stop?.();
          app.destroy({ removeView: false }, { children: true, texture: false, textureSource: false });
        } catch {
          // Destroy is best-effort after the GPU context is gone.
        }
      }

      spriteLayer?.disposeTextures();
      releaseDevice();
      this.pixi = null;
    },
  };

  const frames = createFrameExtractor();
  function drawScene(scene: SceneInput): void {
    submittedBattle = false;
    if (!self.initialized || self.destroyed || self.deviceLost) return;
    if (!self.pixi || !self.app || !self.worldRoot || !self.groundLayer || !self.depthLayer) return;
    if (!self.spriteLayer || !self.passes) return;

    const pixi = self.pixi;
    const spriteLayer = self.spriteLayer;

    if (scene.sceneId !== undefined) self.enterScene(scene.sceneId);

    try {
      const frame = frames.extract(scene, self.width, self.height);
      const { world, renderScaleX, renderScaleY } = frame.projection;
      self.worldRoot.scale.set(world.scaleX, world.scaleY);
      self.worldRoot.position.set(world.offsetX, world.offsetY);
      self.overlayLayer?.scale.set(renderScaleX, renderScaleY);
      spriteLayer.draw(pixi, frame);
      if (scene.refraction === false) self.clearEffects();
      else self.shockwaves.update(frame.time, world, self.postSprite);
      submittedBattle = self.passes.render(frame, self.impacts, self.shockwaves.activeCount > 0, battle?.draw);

      self.frameCount++;
      self.lastGroundPatches = frame.ground.length;
      const stats=spriteLayer.actorStats;
      self.lastSprites = frame.sprites.length + spriteLayer.expandedLayers + (stats ? stats.residentLayers - stats.residentCount : 0);
      self.lastOverlaySprites = frame.overlay.length;
    } finally {
      frames.clear();
    }
  }

  return self;
}
