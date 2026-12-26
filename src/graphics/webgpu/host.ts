import type { OverlayDraw } from '../passes/world';
import type { SparkFactory } from '../particles/impacts';
import type { FireHitSource } from './events';
import type { RendererFailureStage } from './renderer';
import type { RendererDiagnostics, SceneInput, ShockwaveHandle, ShockwaveRequest } from './scene';

export type RendererHostPhase = 'idle' | 'initialising' | 'ready' | 'fallback' | 'destroyed';

export type HostFailureStage = RendererFailureStage | 'forced-canvas' | 'scene-unavailable' | 'device-lost' | 'render';

export interface RendererHostStatus {
  readonly requestedBackend: 'webgpu' | 'canvas';
  readonly actualBackend: 'webgpu' | 'canvas' | 'none';
  readonly phase: RendererHostPhase;
  readonly failureStage?: HostFailureStage;
  readonly reason?: string;
  readonly width: number;
  readonly height: number;
  readonly diagnostics?: RendererDiagnostics;
}

export interface WebGpuHostOptions {
  readonly container: HTMLElement;
  /**
   * The existing Canvas 2D canvas. It is never replaced or resized before the
   * new WebGPU canvas has successfully presented a first frame, and remains
   * available as the compatibility fallback.
   */
  readonly fallbackCanvas: HTMLCanvasElement;
  width: number;
  height: number;
  readonly cssWidth?: number;
  readonly cssHeight?: number;
  /**
   * Read-only snapshot provider. Returning null means the session does not
   * expose enough data to migrate yet; the host then keeps Canvas active.
   */
  readonly sceneProvider: () => SceneInput | null;
  /** Subscription-only source; the renderer owns and releases its single listener. */
  readonly sparkFactory?: SparkFactory;
  /** Session compute shares the device owned by this Pixi host. */
  readonly onComputeDevice?: (device: GPUDevice) => void;
  readonly fireflyFactory?: SparkFactory;
  readonly hitSource?: FireHitSource;
  readonly timeAtTick?: (tick: number) => number;
  /** Force the compatibility path for rollback/comparison. */
  readonly forceCanvas?: boolean;
  readonly onStatus?: (status: RendererHostStatus) => void;
  /** Used by verification/probe hosts to redraw their own Canvas fallback. */
  readonly onFallback?: (scene: SceneInput | null) => void;
}

const unavailable = () => false;
const noopHandle: ShockwaveHandle = Object.freeze({ stop: () => undefined });

/**
 * Host seam for the normal browser entrypoint.
 *
 * Creates a separate WebGPU canvas, dynamically loads PixiJS, verifies the
 * backend and presents one frame before exposing the renderer. Any import,
 * init, backend or first-frame failure destroys the partial WebGPU resources
 * and keeps the existing Canvas 2D canvas active.
 */
export type WebGpuRendererHost = ReturnType<typeof WebGpuRendererHost>;
export function WebGpuRendererHost(options: WebGpuHostOptions) {
  const self = {
    options,
    renderer: null as {
      element: HTMLCanvasElement;
      backend: string | null;
      readonly isInitialized: boolean;
      init(): Promise<void>;
      render(scene: SceneInput): void;
      readonly battleParticlesDrawn?: boolean;
      readonly drawFireflies?: OverlayDraw;
      resize(width: number, height: number, cssWidth?: number, cssHeight?: number): void;
      triggerShockwave(request: ShockwaveRequest): ShockwaveHandle;
      diagnostics(): RendererDiagnostics;
      destroy(): void;
    } | null,
    webgpuCanvas: null as HTMLCanvasElement | null,
    previousFallbackDisplay: options.fallbackCanvas.style.display,
    width: Math.max(1, Math.floor(options.width)),
    height: Math.max(1, Math.floor(options.height)),
    destroyed: false,
    currentStatus: {
      requestedBackend: options.forceCanvas ? 'canvas' : 'webgpu',
      actualBackend: 'none',
      phase: 'idle',
      width: Math.max(1, Math.floor(options.width)),
      height: Math.max(1, Math.floor(options.height)),
    } as RendererHostStatus,
    get status(): RendererHostStatus {
      return this.currentStatus;
    },
    get isReady(): boolean {
      return this.currentStatus.phase === 'ready' && this.renderer?.isInitialized === true && !this.destroyed;
    },
    async start(): Promise<RendererHostStatus> {
      if (this.destroyed || this.currentStatus.phase !== 'idle') return this.currentStatus;

      if (this.options.forceCanvas) {
        return this.enterFallback('forced-canvas', 'forced Canvas 2D compatibility path');
      }

      let scene: SceneInput | null;
      try {
        scene = this.options.sceneProvider();
      } catch (err) {
        return this.enterFallback('scene-unavailable', errorMessage(err));
      }
      if (!scene) {
        return this.enterFallback(
          'scene-unavailable',
          'Game has not exposed a complete read-only SceneInput scene provider',
        );
      }

      this.setStatus({ phase: 'initialising', actualBackend: 'none' });

      let RendererClass: typeof import('./renderer').WebGpuSceneRenderer;

      try {
        const mod = await import('./renderer');
        RendererClass = mod.WebGpuSceneRenderer;
      } catch (err) {
        if (this.destroyed) return this.currentStatus;
        return this.enterFallback('import', errorMessage(err));
      }

      if (this.destroyed) return this.currentStatus;
      const canvas = document.createElement('canvas');
      canvas.id = 'game-canvas-webgpu';
      canvas.dataset.renderer = 'webgpu';
      canvas.width = this.width;
      canvas.height = this.height;
      const cssW = this.options.cssWidth ?? this.width;
      const cssH = this.options.cssHeight ?? this.height;
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      canvas.style.display = 'none';

      const parent = this.options.fallbackCanvas.parentElement ?? this.options.container;
      parent.insertBefore(canvas, this.options.fallbackCanvas);
      this.webgpuCanvas = canvas;

      const renderer = RendererClass({
        canvas,
        width: this.width,
        height: this.height,
        hitSource: this.options.hitSource,
        timeAtTick: this.options.timeAtTick,
        sparkFactory: this.options.sparkFactory,
        onComputeDevice: this.options.onComputeDevice,
        fireflyFactory: this.options.fireflyFactory,
        onRenderError: (error) => {
          if (this.destroyed || this.renderer !== renderer) return;
          this.enterFallback('render', errorMessage(error));
        },
        onDeviceLost: (info) => {
          if (this.destroyed || this.renderer !== renderer) return;
          const reason = info.message ? `${info.reason}: ${info.message}` : info.reason;
          this.enterFallback('device-lost', `WebGPU device lost (${reason})`);
        },
      });
      this.renderer = renderer;

      try {
        await renderer.init();
        if (this.destroyed || this.renderer !== renderer) return this.currentStatus;
      } catch (err) {
        if (this.destroyed || this.renderer !== renderer) return this.currentStatus;
        const stage: HostFailureStage =
          err instanceof Error && 'stage' in err ? (err.stage as RendererFailureStage) : 'init';
        this.disposeRenderer();
        return this.enterFallback(stage, errorMessage(err));
      }

      if (!renderer.isInitialized) {
        this.disposeRenderer();
        return this.enterFallback('init', 'WebGPU renderer did not become ready');
      }

      try {
        // The camera, scene or mode may have changed during asynchronous device init.
        scene = this.options.sceneProvider();
        if (!scene) return this.enterFallback('scene-unavailable', 'Scene changed before first frame');
        await renderer.renderFirstFrame(scene);
      } catch (err) {
        if (this.destroyed || this.renderer !== renderer) return this.currentStatus;
        return this.enterFallback('first-frame', errorMessage(err));
      }
      if (this.destroyed || this.renderer !== renderer) return this.currentStatus;

      // Present the verified WebGPU canvas; the untouched Canvas 2D canvas stays
      // in the DOM and is restored immediately if the device is lost later.
      this.previousFallbackDisplay = this.options.fallbackCanvas.style.display;
      this.options.fallbackCanvas.style.display = 'none';
      canvas.style.display = 'block';

      this.setStatus({
        phase: 'ready',
        actualBackend: 'webgpu',
        diagnostics: renderer.diagnostics(),
      });
      return this.currentStatus;
    },
    render(scene: SceneInput | null): void {
      if (this.destroyed) return;
      if (scene && this.isReady && this.renderer) {
        try {
          this.renderer.render(scene);
        } catch (err) {
          this.enterFallback('render', errorMessage(err), scene);
        }
        return;
      }
      this.options.onFallback?.(scene);
    },
    triggerShockwave(request: ShockwaveRequest): ShockwaveHandle {
      if (!this.renderer?.isInitialized) return noopHandle;
      return this.renderer.triggerShockwave(request);
    },
    resize(width: number, height: number, cssWidth?: number, cssHeight?: number): void {
      this.width = Math.max(1, Math.floor(width));
      this.height = Math.max(1, Math.floor(height));
      if (this.webgpuCanvas) {
        this.webgpuCanvas.width = this.width;
        this.webgpuCanvas.height = this.height;
        if (cssWidth !== undefined) this.webgpuCanvas.style.width = `${cssWidth}px`;
        if (cssHeight !== undefined) this.webgpuCanvas.style.height = `${cssHeight}px`;
      }
      this.renderer?.resize(this.width, this.height, cssWidth, cssHeight);
      if (this.currentStatus.phase === 'ready') {
        this.setStatus({ diagnostics: this.renderer?.diagnostics() });
      }
    },
    diagnostics(): RendererDiagnostics | null {
      return this.renderer?.diagnostics() ?? null;
    },
    destroy(): void {
      if (this.destroyed) return;
      this.destroyed = true;
      this.disposeRenderer();
      this.options.fallbackCanvas.style.display = this.previousFallbackDisplay;
      this.setStatus({ phase: 'destroyed', actualBackend: 'canvas' });
    },
    enterFallback(stage: HostFailureStage, reason: string, scene: SceneInput | null = null): RendererHostStatus {
      this.disposeRenderer();
      this.options.fallbackCanvas.style.display = this.previousFallbackDisplay;
      this.setStatus({
        phase: 'fallback',
        actualBackend: 'canvas',
        failureStage: stage,
        reason,
      });
      this.options.onFallback?.(scene);
      return this.currentStatus;
    },
    disposeRenderer(): void {
      const renderer = this.renderer;
      this.renderer = null;
      if (renderer) {
        try {
          renderer.destroy();
        } catch {
          // Best-effort cleanup before returning to Canvas.
        }
      }
      const canvas = this.webgpuCanvas;
      this.webgpuCanvas = null;
      if (canvas) {
        canvas.parentElement?.removeChild(canvas);
      }
    },
    setStatus(patch: Partial<RendererHostStatus>): void {
      this.currentStatus = {
        ...this.currentStatus,
        width: this.width,
        height: this.height,
        ...patch,
      };
      this.options.onStatus?.(this.currentStatus);
    },
  };

  return Object.freeze({
    start: self.start.bind(self),
    render: self.render.bind(self),
    get battleParticlesDrawn(): boolean {
      return self.isReady && (self.renderer?.battleParticlesDrawn ?? false);
    },
    get drawFireflies(): OverlayDraw {
      return self.isReady ? self.renderer?.drawFireflies ?? unavailable : unavailable;
    },
    triggerShockwave: self.triggerShockwave.bind(self),
    resize: self.resize.bind(self),
    diagnostics: self.diagnostics.bind(self),
    destroy: self.destroy.bind(self),
    get status() {
      return self.status;
    },
    get isReady() {
      return self.isReady;
    },
  });
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}
