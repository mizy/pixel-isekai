import type { OverlayDraw } from '../passes/world';
import type { SparkFactory } from '../particles/impacts';
import type { FireHitSourceProvider, FireHitSource } from './events';
import type { ImpactStyle, RendererFailureStage } from './renderer';
import type { RendererDiagnostics, SceneInput, ShockwaveHandle, ShockwaveRequest } from './scene';

export type RendererHostPhase = 'idle' | 'initialising' | 'ready' | 'failed' | 'destroyed';

export type HostFailureStage = RendererFailureStage | 'scene-unavailable' | 'device-lost' | 'render';

export interface RendererHostStatus {
  readonly requestedBackend: 'webgpu';
  readonly actualBackend: 'webgpu' | 'none';
  readonly phase: RendererHostPhase;
  readonly failureStage?: HostFailureStage;
  readonly reason?: string;
  readonly width: number;
  readonly height: number;
  readonly diagnostics?: RendererDiagnostics;
}

export interface WebGpuHostOptions {
  readonly container: HTMLElement;
  readonly insertBefore?: HTMLElement;
  width: number;
  height: number;
  readonly cssWidth?: number;
  readonly cssHeight?: number;
  readonly sceneProvider: () => SceneInput | null;
  /** Subscription-only source; the renderer owns and releases its single listener. */
  readonly impactStyle?: ImpactStyle;
  readonly sparkFactory?: SparkFactory;
  /** Session compute shares the device owned by this Pixi host. */
  readonly onComputeDevice?: (device: GPUDevice) => void;
  readonly fireflyFactory?: SparkFactory;
  readonly hitSource?: FireHitSource | FireHitSourceProvider;
  readonly timeAtTick?: (tick: number) => number;
  readonly onStatus?: (status: RendererHostStatus) => void;

}

const unavailable = () => false;
const noopHandle: ShockwaveHandle = Object.freeze({ stop: () => undefined });

/** Present only after a verified WebGPU draw. Fail closed and release the partial host. */
export type WebGpuRendererHost = ReturnType<typeof WebGpuRendererHost>;
export function WebGpuRendererHost(options: WebGpuHostOptions) {
  const self = {
    options,
    renderer: null as {
      element: HTMLCanvasElement;
      backend: string | null;
      readonly isInitialized: boolean;
      init(): Promise<void>;
      enterScene(id: string): void;
      render(scene: SceneInput): void;
      readonly battleParticlesDrawn?: boolean;
      readonly drawFireflies?: OverlayDraw;
      resize(width: number, height: number, cssWidth?: number, cssHeight?: number): void;
      triggerShockwave(request: ShockwaveRequest): ShockwaveHandle;
      diagnostics(): RendererDiagnostics;
      destroy(): void;
    } | null,
    webgpuCanvas: null as HTMLCanvasElement | null,
    width: Math.max(1, Math.floor(options.width)),
    height: Math.max(1, Math.floor(options.height)),
    destroyed: false,
    currentStatus: {
      requestedBackend: 'webgpu',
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

      let scene: SceneInput | null;
      try {
        scene = this.options.sceneProvider();
      } catch (err) {
        return this.fail('scene-unavailable', errorMessage(err));
      }
      if (!scene) {
        return this.fail(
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
        return this.fail('import', errorMessage(err));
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

      this.options.container.insertBefore(canvas, this.options.insertBefore ?? null);
      this.webgpuCanvas = canvas;

      const renderer = RendererClass({
        canvas,
        width: this.width,
        height: this.height,
        hitSource: this.options.hitSource,
        timeAtTick: this.options.timeAtTick,
        impactStyle: this.options.impactStyle,
        sparkFactory: this.options.sparkFactory,
        onComputeDevice: this.options.onComputeDevice,
        fireflyFactory: this.options.fireflyFactory,
        onRenderError: (error) => {
          if (this.destroyed || this.renderer !== renderer) return;
          this.fail('render', errorMessage(error));
        },
        onDeviceLost: (info) => {
          if (this.destroyed || this.renderer !== renderer) return;
          const reason = info.message ? `${info.reason}: ${info.message}` : info.reason;
          this.fail('device-lost', `WebGPU device lost (${reason})`);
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
        return this.fail(stage, errorMessage(err));
      }

      if (!renderer.isInitialized) {
        this.disposeRenderer();
        return this.fail('init', 'WebGPU renderer did not become ready');
      }

      try {
        // The camera, scene or mode may have changed during asynchronous device init.
        scene = this.options.sceneProvider();
        if (!scene) return this.fail('scene-unavailable', 'Scene changed before first frame');
        await renderer.renderFirstFrame(scene);
      } catch (err) {
        if (this.destroyed || this.renderer !== renderer) return this.currentStatus;
        return this.fail('first-frame', errorMessage(err));
      }
      if (this.destroyed || this.renderer !== renderer) return this.currentStatus;

      canvas.style.display = 'block';

      this.setStatus({
        phase: 'ready',
        actualBackend: 'webgpu',
        diagnostics: renderer.diagnostics(),
      });
      return this.currentStatus;
    },
    enterScene(id: string): void {
      if (!this.isReady) return;
      try { this.renderer?.enterScene(id); }
      catch (error) { this.fail('render', errorMessage(error)); }
    },
    render(scene: SceneInput | null): void {
      if (this.destroyed) return;
      if (scene && this.isReady && this.renderer) {
        try {
          this.renderer.render(scene);
        } catch (err) {
          this.fail('render', errorMessage(err));
        }
        return;
      }
      if (this.isReady && !scene) this.fail('scene-unavailable', 'Missing scene');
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
      this.setStatus({ phase: 'destroyed', actualBackend: 'none' });
    },
    fail(stage: HostFailureStage, reason: string): RendererHostStatus {
      this.disposeRenderer();
      this.setStatus({
        phase: 'failed',
        actualBackend: 'none',
        failureStage: stage,
        reason,
      });
      return this.currentStatus;
    },
    disposeRenderer(): void {
      const renderer = this.renderer;
      this.renderer = null;
      if (renderer) {
        try {
          renderer.destroy();
        } catch {
          // Best-effort cleanup after device loss.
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
    enterScene: self.enterScene.bind(self),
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
