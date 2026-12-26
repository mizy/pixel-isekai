import { createImpacts, type SparkFactory } from '../particles/impacts';
import type { Application, Container, RenderTexture, Sprite } from 'pixi.js';
import { ShockwaveLifecycle } from '../postprocessing/waves';
import type { WorldView } from '../sprites/layer';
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
  readonly hitSource?: FireHitSource;
  readonly onDeviceLost?: (info: { reason: string; message: string }) => void;
}
interface LostInfoLike {
  readonly reason?: string;
  readonly message?: string;
}

const DEFAULT_BACKGROUND = 0x05060d;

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
      self.impacts?.spawnImpact(event.position.x, event.position.y);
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
    sceneTexture: null as RenderTexture | null,
    shockwaves: ShockwaveLifecycle(),
    sceneId: undefined as string | undefined,
    frameCount: 0,
    lastGroundPatches: 0,
    lastSprites: 0,
    lastOverlaySprites: 0,
    worldOffsetX: 0,
    worldOffsetY: 0,
    worldScaleX: 1,
    worldScaleY: 1,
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
      if (deviceLost) {
        void deviceLost
          .then((info) => {
            if (this.destroyed) return;
            this.deviceLost = true;
            this.onDeviceLost?.({
              reason: String(info?.reason ?? 'unknown'),
              message: String(info?.message ?? ''),
            });
          })
          .catch(() => {
            // A rejected lost promise still means the device is unusable.
            if (this.destroyed) return;
            this.deviceLost = true;
            this.onDeviceLost?.({ reason: 'unknown', message: 'device lost promise rejected' });
          });
      }

      const device = renderer.gpu?.device as GPUDevice | undefined;
      const context = this.canvas.getContext('webgpu');
      if (options.sparkFactory && device && context) {
        const impacts = await createImpacts(device, context, options.sparkFactory);
        if (this.destroyed) {
          impacts.dispose();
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
    },
    createSceneGraph(pixi: PixiModule, app: Application): void {
      const worldRoot = new pixi.Container();
      const groundLayer = new pixi.Container();
      const depthLayer = new pixi.Container();
      depthLayer.sortableChildren = true;
      worldRoot.addChild(groundLayer, depthLayer);

      const sceneTexture = pixi.RenderTexture.create({
        width: this.width,
        height: this.height,
        resolution: 1,
        antialias: false,
        dynamic: true,
      });
      sceneTexture.source.style.scaleMode = 'nearest';

      const postSprite = new pixi.Sprite(sceneTexture);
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
      this.sceneTexture = sceneTexture;
    },
    resize(width: number, height: number, cssWidth?: number, cssHeight?: number): void {
      const nextW = Math.max(1, Math.floor(width));
      const nextH = Math.max(1, Math.floor(height));
      if (cssWidth !== undefined) this.canvas.style.width = `${Math.max(0, cssWidth)}px`;
      if (cssHeight !== undefined) this.canvas.style.height = `${Math.max(0, cssHeight)}px`;
      if (nextW === this.width && nextH === this.height) return;

      this.width = nextW;
      this.height = nextH;
      if (!this.app || !this.sceneTexture || !this.postSprite) return;

      this.app.renderer.resize(nextW, nextH, 1);
      this.sceneTexture.resize(nextW, nextH, 1);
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
    render(scene: SceneInput): void {
      if (!this.initialized || this.destroyed || this.deviceLost) return;
      if (!this.pixi || !this.app || !this.worldRoot || !this.groundLayer || !this.depthLayer) return;
      if (!this.spriteLayer) return;

      const pixi = this.pixi;
      const app = this.app;
      const spriteLayer = this.spriteLayer;

      if (scene.sceneId !== undefined && scene.sceneId !== this.sceneId) {
        spriteLayer.clear();
        this.clearEffects();
        this.hitSubscription.reset();
        this.impacts?.clear();
        this.sceneId = scene.sceneId;
      }

      const logicalW = Math.max(1, scene.viewport.logicalWidth);
      const logicalH = Math.max(1, scene.viewport.logicalHeight);
      const renderScaleX = this.width / logicalW;
      const renderScaleY = this.height / logicalH;
      const zoom = scene.camera.zoom ?? 1;

      this.worldScaleX = zoom * renderScaleX;
      this.worldScaleY = zoom * renderScaleY;
      this.worldOffsetX = Math.round(-scene.camera.x * this.worldScaleX);
      this.worldOffsetY = Math.round(-scene.camera.y * this.worldScaleY);

      this.worldRoot.scale.set(this.worldScaleX, this.worldScaleY);
      this.worldRoot.position.set(this.worldOffsetX, this.worldOffsetY);

      const view: WorldView = {
        left: scene.camera.x,
        top: scene.camera.y,
        right: scene.camera.x + logicalW / zoom,
        bottom: scene.camera.y + logicalH / zoom,
      };

      spriteLayer.hideAll();

      let groundCount = 0;
      for (const patch of scene.ground) {
        if (!spriteLayer.patchIntersectsView(patch, view)) continue;
        spriteLayer.updateGroundPatch(pixi, patch);
        groundCount++;
      }

      const activeDepth: { sprite: Sprite; sortY: number; id: string }[] = [];
      for (const item of scene.sprites) {
        if (item.visible === false) continue;
        if (!spriteLayer.spriteIntersectsView(item, view)) continue;
        const sprite = spriteLayer.updateWorldSprite(pixi, item);
        activeDepth.push({ sprite, sortY: item.sortY ?? item.y, id: item.id });
      }
      activeDepth.sort((a, b) => {
        if (a.sortY !== b.sortY) return a.sortY - b.sortY;
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      });
      for (let i = 0; i < activeDepth.length; i++) {
        activeDepth[i]!.sprite.zIndex = i;
      }
      this.depthLayer.sortChildren();

      let overlayCount = 0;
      if (this.overlayLayer && scene.overlay) {
        this.overlayLayer.scale.set(renderScaleX, renderScaleY);
        for (const item of scene.overlay) {
          if (item.visible === false) continue;
          spriteLayer.updateOverlaySprite(pixi, item);
          overlayCount++;
        }
      }

      spriteLayer.trim();
      this.shockwaves.update(
        scene.time,
        {
          scaleX: this.worldScaleX,
          scaleY: this.worldScaleY,
          offsetX: this.worldOffsetX,
          offsetY: this.worldOffsetY,
        },
        this.postSprite,
      );

      // World -> renderer-owned scene texture, then post-processed scene + HUD.
      app.renderer.render({
        container: this.worldRoot,
        target: this.sceneTexture ?? undefined,
        clear: true,
        clearColor: scene.background ?? DEFAULT_BACKGROUND,
      });
      app.render();
      this.impacts?.render(scene);

      this.frameCount++;
      this.lastGroundPatches = groundCount;
      this.lastSprites = activeDepth.length;
      this.lastOverlaySprites = overlayCount;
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
        sceneTextureWidth: this.sceneTexture?.width ?? 0,
        sceneTextureHeight: this.sceneTexture?.height ?? 0,
        cachedBaseTextures: this.spriteLayer?.cachedBaseTextures ?? 0,
        cachedFramedTextures: this.spriteLayer?.cachedFramedTextures ?? 0,
        tickerStarted: this.tickerStarted,
      };
    },
    destroy(): void {
      if (this.destroyed) return;
      this.destroyed = true;
      this.initialized = false;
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

      const sceneTexture = this.sceneTexture;
      this.sceneTexture = null;
      if (sceneTexture) {
        try {
          sceneTexture.source.unload();
          sceneTexture.destroy(false);
        } catch {
          // Best-effort cleanup.
        }
      }

      spriteLayer?.disposeTextures();

      this.pixi = null;
    },
  };

  return self;
}
