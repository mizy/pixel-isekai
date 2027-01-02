/**
 * Explicit, read-only input contract for the WebGPU presentation layer.
 *
 * The simulation (Game) owns state and must never hand PixiJS objects to the
 * renderer, nor let the renderer mutate gameplay state. A host supplies a
 * plain snapshot each frame; textures are stable DOM/GPU resources and are
 * uploaded once, never re-uploaded from a full-screen Canvas every frame.
 */

export type SceneTextureSource = HTMLImageElement | HTMLCanvasElement | ImageBitmap | OffscreenCanvas;

export interface TextureFrame {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** A source image/canvas plus an optional atlas sub-rectangle. */
export interface SceneTextureRef {
  readonly source: SceneTextureSource;
  readonly frame?: TextureFrame;
}

/** A pre-rendered static terrain/world chunk placed in world coordinates. */
export interface WorldGroundPatch {
  readonly id: string;
  readonly texture: SceneTextureRef;
  /** World-space top-left corner. */
  readonly x: number;
  readonly y: number;
  /** Logical world size (not backing pixels). */
  readonly width: number;
  readonly height: number;
  readonly alpha?: number;
  readonly tint?: number;
}

export type PartPose = Readonly<{
  x: number; y: number; width: number; height: number;
  anchorX: number; anchorY: number; rotation: number; alpha: number;
}>;

/**
 * A depth-sorted world object (character, monster, prop or projectile).
 * (x, y) is the anchor location in world coordinates; the default anchor is
 * the feet (0.5, 1). Sorting uses sortY, then the stable id.
 */
export type ResidentPart = Readonly<{
  name: string;
  parent: number;
  texture: SceneTextureRef;
  tween: Readonly<{from: PartPose; to: PartPose}>;
}>;
export type ResidentClip = Readonly<{parts: readonly ResidentPart[]; ratio: number}>;
export interface WorldSprite {
  /** Shadow plus an ordered, immutable layered pose. x/y are the feet. */
  readonly resident?: ResidentClip & { readonly blend?: ResidentClip & { readonly weight: number } };
  /** Immutable source rectangle, eligible for an ordered actor batch. */
  readonly actorPart?: true;
  /** Local poses relative to x/y. Signed width encodes horizontal mirroring. */
  readonly tween?: Readonly<{ from: PartPose; to: PartPose }>;
  readonly ratio?: number;
  /** Transient local stretch about the anchor. Never changes the base frame or depth. */
  readonly stretch?: Readonly<{width: number; height: number}>;
  readonly mirrorX?: boolean;
  readonly additive?: boolean;
  readonly id: string;
  readonly texture: SceneTextureRef;
  readonly x: number;
  readonly y: number;
  readonly width?: number;
  readonly height?: number;
  readonly anchorX?: number;
  readonly anchorY?: number;
  readonly sortY?: number;
  readonly alpha?: number;
  readonly rotation?: number;
  readonly tint?: number;
  readonly visible?: boolean;
}

/** HUD/menu sprite in logical screen coordinates (composited above post FX). */
export interface ScreenSprite {
  readonly id: string;
  readonly texture: SceneTextureRef;
  readonly x: number;
  readonly y: number;
  readonly width?: number;
  readonly height?: number;
  readonly anchorX?: number;
  readonly anchorY?: number;
  readonly alpha?: number;
  readonly rotation?: number;
  readonly tint?: number;
  readonly visible?: boolean;
}

export interface SceneCamera {
  /** World-space top-left of the view. */
  readonly x: number;
  readonly y: number;
  /** World units per logical screen unit (default 1). */
  readonly zoom?: number;
}

export interface SceneViewport {
  /** Logical coordinates used by gameplay and input mapping. */
  readonly logicalWidth: number;
  readonly logicalHeight: number;
}

export interface WorldLight {
  /** Tile coordinates of the origin and four 21-bit words covering the 9x9 neighborhood. */
  readonly occlusion?: Readonly<{ grid: readonly number[]; mask: readonly number[] }>;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly color: number;
  readonly strength: number;
  readonly emission: boolean;
}

export interface SceneLighting {
  readonly night: number;
  readonly lights: readonly WorldLight[];
}

/** Synchronous visitor over a frozen frame copy, in Canvas paint order. */
export interface BattleParticles {
  visit(consume: (x: number, y: number, size: number, color: string, opacity: number) => void): void;
}

/** One frame of read-only presentation input. */
export interface SceneInput {
  /** False drops active distortion for this scene, including hits before this draw. */
  readonly refraction?: boolean;
  readonly battleParticles?: BattleParticles;
  readonly lighting?: SceneLighting;
  /** Changing this id releases per-scene sprite state. */
  readonly sceneId?: string;
  /** Simulation time in seconds. Drives all effects; never a wall clock. */
  readonly time: number;
  readonly camera: SceneCamera;
  readonly viewport: SceneViewport;
  /** Clear colour (0xRRGGBB) of the world render target. */
  readonly background?: number;
  readonly ground: readonly WorldGroundPatch[];
  readonly sprites: readonly WorldSprite[];
  /** Optional screen-space layer composited after world post-processing. */
  readonly overlay?: readonly ScreenSprite[];
}

/**
 * World-space shockwave request. It is deliberately independent from combat
 * events: combat (or any caller) asks for a wave at a world position and the
 * renderer only owns its visual lifetime.
 */
export interface ShockwaveRequest {
  /** World-space centre of the wave. */
  readonly x: number;
  readonly y: number;
  /** World-space radius at maximum expansion (default 48). */
  readonly radius?: number;
  /** Ring band thickness in world units (default 18). */
  readonly thickness?: number;
  /** Distortion/glow strength, 0..1 (default 0.85). */
  readonly strength?: number;
  /** Lifetime in simulation seconds (default 0.38). */
  readonly duration?: number;
}

export interface ShockwaveHandle {
  /** Cancel the wave early (e.g. cast interruption or scene exit). */
  stop(): void;
}

export type RendererBackendName = 'webgpu' | 'webgl' | 'canvas' | 'unknown';

export interface RendererDiagnostics {
  readonly requestedBackend: 'webgpu';
  readonly actualBackend: RendererBackendName | null;
  readonly initialized: boolean;
  readonly destroyed: boolean;
  readonly deviceLost: boolean;
  readonly width: number;
  readonly height: number;
  readonly frameCount: number;
  readonly lastGroundPatches: number;
  readonly lastSprites: number;
  readonly actorStats?: Readonly<{instances:number; residentCount:number; residentLayers:number; tableBytes:number; draws:number; pages:number; atlasBytes:number; cuts:number; uploadBytes:number}>;
  readonly lastOverlaySprites: number;
  readonly activeShockwaves: number;
  readonly shockwaveFrames: number;
  readonly sceneTextureWidth: number;
  readonly sceneTextureHeight: number;
  readonly cachedBaseTextures: number;
  readonly cachedFramedTextures: number;
  readonly tickerStarted: boolean;
}
