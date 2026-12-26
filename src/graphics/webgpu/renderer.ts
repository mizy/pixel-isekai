import { createWorldPasses, type OverlayDraw } from '../passes/world';
import { createImpacts, type SparkFactory } from '../particles/impacts';
import type { Application, Container, Sprite } from 'pixi.js';
import { ShockwaveLifecycle } from '../postprocessing/waves';
import { extractFrame } from '../extraction/frame';
import { SceneSpriteLayer } from '../sprites/layer';
import type { FireHitSource } from './events';
import type { PixiModule } from './pixi';
import type {
  RendererBackendName,
  RendererDiagnostics,
  SceneInput,
  ShockwaveHandle,
  ShockwaveRequest,
} from './scene';
import { FireHitSubscription } from './subscription';

export type RendererFailureStage = 'capability' | 'import' | 'init' | 'backend' | 'first-frame';

export function RendererInitError(
  stage: RendererFailureStage,
  message: string,
  actualBackend: RendererBackendName | null = null,
  cause?: unknown,
) {
  return Object.assign(new Error(message, { cause }), { name: 'RendererInitError', stage, actualBackend });
}

export interface WebGpuSceneRendererOptions {
  /** A canvas that has not had a 2D/WebGL context requested on it. */
  readonly canvas: HTMLCanvasElement;
  width: number;
  height: number;
  /** Subscription-only source; the renderer owns and releases its single listener. */
  readonly sparkFactory?: SparkFactory;
  /** Session compute shares the device owned by this Pixi host. */
  readonly onComputeDevice?: (device: GPUDevice) => void;
  readonly fireflyFactory?: SparkFactory;
  readonly hitSource?: FireHitSource;
  readonly timeAtTick?: (tick: number) => number;
  readonly onDeviceLost?: (info: { reason: string; message: string }) => void;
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
  const self = {
    canvas: options.canvas,
    onDeviceLost: options.onDeviceLost,
    hitSource: options.hitSource ?? null,
    hitSubscription: FireHitSubscription((event) => {
      self.impacts?.spawnImpact(event.position.x, event.position.y, options.timeAtTick?.(event.tick));
      self.triggerShockwave({ x: event.position.x, y: event.position.y });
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
        await app.init({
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
        throw RendererInitError('init', 'PixiJS WebGPU initialisation failed', null, cause);
      }

      if (this.destroyed) {
        app.destroy({ removeView: false }, { children: true });
        return;
      }
      // Explicit backend verification: never silently accept a WebGL fallback.
      const renderer = app.renderer as unknown as {
        type: number;
        gpu?: { device?: { lost?: Promise<LostInfoLike> } };
      };
      this.actualBackend = mapRendererType(pixi, renderer.type);
      if (renderer.type !== pixi.RendererType.WEBGPU) {
        try {
          app.destroy({ removeView: false }, false);
        } catch {
          // Best-effort cleanup.
        }
        throw RendererInitError(
          'backend',
          `requested WebGPU but PixiJS selected ${this.actualBackend}`,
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
      this.createSceneGraph(pixi, app);
      try {
        this.hitSubscription.bind(this.hitSource);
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
      return this.isInitialized ? this.passes?.drawFireflies : undefined;
    },
    render(scene: SceneInput): void {
      if (!this.initialized || this.destroyed || this.deviceLost) return;
      if (!this.pixi || !this.app || !this.worldRoot || !this.groundLayer || !this.depthLayer) return;
      if (!this.spriteLayer || !this.passes) return;

      const pixi = this.pixi;
      const spriteLayer = this.spriteLayer;

      if (scene.sceneId !== undefined && scene.sceneId !== this.sceneId) {
        spriteLayer.clear();
        this.clearEffects();
        this.hitSubscription.reset();
        this.impacts?.clear();
        this.sceneId = scene.sceneId;
      }

      const frame = extractFrame(scene, this.width, this.height);
      const { world, renderScaleX, renderScaleY } = frame.projection;
      this.worldRoot.scale.set(world.scaleX, world.scaleY);
      this.worldRoot.position.set(world.offsetX, world.offsetY);
      this.overlayLayer?.scale.set(renderScaleX, renderScaleY);
      spriteLayer.draw(pixi, frame);
      this.shockwaves.update(frame.time, world, this.postSprite);
      this.passes.render(frame, this.impacts, this.shockwaves.activeCount > 0);

      this.frameCount++;
      this.lastGroundPatches = frame.ground.length;
      this.lastSprites = frame.sprites.length;
      this.lastOverlaySprites = frame.overlay.length;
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

      this.pixi = null;
    },
  };

  return self;
}
