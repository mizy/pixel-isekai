// 程序化怪物（擦除团 / 哥布林王）的有限帧选择、烘焙参数与按需缓存。
// 运行时按朝向、动作列和受击/蓄力状态挑选小型离屏帧，供 WebGPU 深度精灵复用；
// 离屏烘焙与正式帧选择共用打击、阴影和预警口径。
import { drawMonsterSprite, entityFrameCol } from '../../assets';
import { hammerStep, WILD, wildKind, type WildKind, FIELD_BOSSES, WOLF_POUNCE, MONSTER_FRAMES, ACTION_FRAMES, DIR_ROW, type AnimState, type Dir, type Monster } from '../../data';

export type ProceduralMonsterKind = 'eraser' | 'goblin_king';
export type MonsterFrameVariant = 'normal' | 'flash' | 'telegraph';

export interface MonsterFrameState {
  readonly dir: Dir;
  readonly moving: boolean;
  readonly animT: number;
  readonly attackT: number;
  readonly castT: number;
  readonly hurtT: number;
  readonly flashT: number;
  readonly phase: number;
  readonly telegraph?: boolean;
}

/** Read-only description of one reusable procedural frame (finite key space). */
export interface MonsterFrameSelection {
  readonly kind: ProceduralMonsterKind;
  readonly key: string;
  readonly variant: MonsterFrameVariant;
  readonly dir: Dir;
  readonly row: number;
  readonly column: number;
  readonly sway: number;
  readonly width: number;
  readonly height: number;
  readonly anchorX: number;
  readonly anchorY: number;
}

// The public selection keeps its eight-step clock. Only the local baker
// and its LRU need the gesture sampled alongside it.
interface RasterSelection extends MonsterFrameSelection {
  readonly hammer?: number;
  readonly eraserAction?: number;
}

function eraserGesture(selection: RasterSelection): number {
  return selection.eraserAction ?? ACTION_FRAMES.idle;
}

/** Canonical state fed back into drawMonsterSprite when baking one frame. */
export interface MonsterFrameBake {
  readonly time: number;
  readonly phase: number;
  readonly dir: Dir;
  readonly moving: boolean;
  readonly animT: number;
  readonly attackT: number;
  readonly castT: number;
  readonly hurtT: number;
  readonly flashT: number;
  readonly bossTelegraph: number;
  readonly stunT: number;
}

export interface MonsterFrameCacheOptions {
  readonly sprites: Readonly<Record<'slime' | 'goblin', HTMLImageElement>>;
  readonly maxFrames?: number;
  /** Test seam: replaces DOM canvas creation + procedural rasterisation. */
  readonly rasterize?: (selection: MonsterFrameSelection) => HTMLCanvasElement | null;
}

export interface MonsterFrameCache {
  resolve(selection: MonsterFrameSelection): HTMLCanvasElement | null;
  clear(): void;
  readonly size: number;
  readonly builds: number;
  readonly maxFrames: number;
}

export type MonsterFrameResolver = (selection: MonsterFrameSelection) => HTMLCanvasElement | null;

const TAU = Math.PI * 2;
const { eraser: ERASER_FRAME, king: KING_FRAME, kingTiming } = MONSTER_FRAMES;
const DEFAULT_MAX_FRAMES = 96;

function finite(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

function positive(value: number): number {
  return Math.max(0, finite(value));
}

function normalizeAngle(angle: number): number {
  return ((angle % TAU) + TAU) % TAU;
}

function actionColumn(
  time: number,
  phase: number,
  moving: boolean,
  animT: number,
  attackT: number,
  castT: number,
  hurtT: number,
): number {
  return entityFrameCol(
    { x: 0, y: 0, dir: 'down', moving, animT, attackT, castT, hurtT, flashT: 0, phase },
    time,
    {
      time,
      camX: 0,
      camY: 0,
      ...kingTiming,
    },
  );
}

/**
 * Pick the reusable frame for a procedural monster. Unknown kinds return null so
 * the caller can keep the Canvas 2D compatibility path active.
 */
export function sampleMonsterFrame(
  kind: string,
  state: MonsterFrameState,
  time: number,
): MonsterFrameSelection | null {
  const t = positive(time);
  const phase = positive(state.phase);
  const dir: Dir = state.dir === 'up' || state.dir === 'left' || state.dir === 'right' ? state.dir : 'down';
  if (kind !== 'eraser' && kind !== 'goblin_king') return null;
  const column = Math.max(0, Math.min(ACTION_FRAMES.hurt + 1, actionColumn(
    t, phase, !!state.moving, positive(state.animT),
    positive(state.attackT), positive(state.castT), positive(state.hurtT),
  )));
  if (kind === 'eraser') {
    const flash = finite(state.flashT) > 0 || finite(state.hurtT) > 0;
    const variant: MonsterFrameVariant = flash ? 'flash' : 'normal';
    const cycle = normalizeAngle(t * ERASER_FRAME.rate + phase);
    const step = Math.min(ERASER_FRAME.steps - 1, Math.floor((cycle / TAU) * ERASER_FRAME.steps));
    const active = column < ACTION_FRAMES.idle || column >= ACTION_FRAMES.attack;
    const frame: RasterSelection = {
      ...(active ? { eraserAction: column } : {}),
      kind: 'eraser',
      key: `eraser:${variant}:${step}`,
      variant,
      dir,
      row: 0,
      column: step,
      sway: 0,
      width: ERASER_FRAME.width,
      height: ERASER_FRAME.height,
      anchorX: ERASER_FRAME.anchorX,
      anchorY: ERASER_FRAME.anchorY,
    };
    return frame;
  }
  const variant: MonsterFrameVariant =
    finite(state.flashT) > 0 ? 'flash' : state.telegraph === true ? 'telegraph' : 'normal';
  const row = DIR_ROW[dir] ?? 0;
  const hammer = hammerStep(state.attackT);
  const sway = Math.max(-2, Math.min(2, Math.round(Math.sin(t * 4 + phase) * 2))) + 0;
  return {
    kind: 'goblin_king',
    key: `goblin_king:${row}:${column}:${variant}:${sway}` + (hammer ? ':s'+hammer : ''),
    ...(hammer && {hammer}),
    variant,
    dir,
    row,
    column,
    sway,
    width: KING_FRAME.width,
    height: KING_FRAME.height,
    anchorX: KING_FRAME.anchorX,
    anchorY: KING_FRAME.anchorY,
  };
}

function findKingIdlePhase(column: number, targetAngle: number): { time: number; phase: number } {
  for (let lap = 0; lap < 4; lap++) {
    for (let step = 0; step < 64; step++) {
      const time = step * 0.05;
      const phase = targetAngle - 4 * time + TAU * lap;
      if (phase < 0) continue;
      if (actionColumn(time, phase, false, 0, 0, 0, 0) === column) return { time, phase };
    }
  }
  return { time: 0, phase: normalizeAngle(targetAngle) };
}

function gesture(column: number) {
  let moving = false;
  let animT = 0;
  let attackT = 0;
  let castT = 0;
  let hurtT = 0;
  if (column < ACTION_FRAMES.idle) {
    moving = true;
    animT = (column - ACTION_FRAMES.walk + 0.5) / kingTiming.walkRate;
  } else if (column >= ACTION_FRAMES.attack && column < ACTION_FRAMES.cast) {
    attackT = kingTiming.attackDuration * (1 - (column - ACTION_FRAMES.attack + 0.5) / 4);
  } else if (column >= ACTION_FRAMES.cast && column < ACTION_FRAMES.hurt) {
    castT = kingTiming.castDuration * (1 - (column - ACTION_FRAMES.cast + 0.5) / 4);
  } else if (column >= ACTION_FRAMES.hurt) {
    hurtT = kingTiming.hurtDuration * (column === ACTION_FRAMES.hurt ? 0.75 : 0.25);
  }
  return { moving, animT, attackT, castT, hurtT };
}

/** Canonical draw state that reproduces a selection through drawMonsterSprite. */
export function monsterFrameBake(selection: RasterSelection): MonsterFrameBake {
  if (selection.kind === 'eraser') {
    const step = Math.max(0, Math.min(ERASER_FRAME.steps - 1, selection.column));
    return {
      ...gesture(eraserGesture(selection)),
      time: (((step + 0.5) / ERASER_FRAME.steps) * TAU) / ERASER_FRAME.rate,
      phase: 0,
      dir: selection.dir,
      flashT: selection.variant === 'flash' ? 0.1 : 0,
      bossTelegraph: 0,
      stunT: 0,
    };
  }
  const column = Math.max(0, Math.min(ACTION_FRAMES.hurt + 1, selection.column));
  const targetAngle = Math.asin(Math.max(-1, Math.min(1, selection.sway / 2)));
  let time = 0;
  let phase = 0;
  if (column === ACTION_FRAMES.idle || column === ACTION_FRAMES.idle + 1) {
    const solved = findKingIdlePhase(column, targetAngle);
    time = solved.time;
    phase = solved.phase;
  } else {
    time = selection.variant === 'telegraph' ? Math.PI / 48 : 0;
    phase = normalizeAngle(targetAngle - 4 * time);
  }
  return {
    time,
    phase,
    dir: selection.dir,
    ...gesture(column),
    ...(column === ACTION_FRAMES.attack + 1 && { attackT: selection.hammer ? 0.315 - selection.hammer * 0.02 : 0.33 }),
    flashT: selection.variant === 'flash' ? 0.1 : 0,
    bossTelegraph: selection.variant === 'telegraph' ? 0.2 : 0,
    stunT: 0,
  };
}

function syntheticMonster(selection: MonsterFrameSelection, bake: MonsterFrameBake): Monster {
  return {
    kind: selection.kind,
    name: selection.kind,
    hp: 1,
    maxHp: 1,
    dmg: 0,
    speed: 0,
    exp: 0,
    aggroR: 0,
    attackCd: 0,
    homeX: 0,
    homeY: 0,
    dead: false,
    respawnT: 0,
    idleT: 0,
    targetX: 0,
    targetY: 0,
    x: selection.anchorX,
    y: selection.anchorY,
    dir: bake.dir,
    moving: bake.moving,
    animT: bake.animT,
    attackT: bake.attackT,
    castT: bake.castT,
    hurtT: bake.hurtT,
    flashT: bake.flashT,
    phase: bake.phase,
    bossTelegraph: bake.bossTelegraph,
    stunT: bake.stunT,
  };
}

function rasterizeMonsterFrame(
  sprites: Readonly<Record<'slime' | 'goblin', HTMLImageElement>>,
  selection: MonsterFrameSelection,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = selection.width;
  canvas.height = selection.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;
  const bake = monsterFrameBake(selection);
  ctx.save();
  drawMonsterSprite(ctx, sprites as Record<'slime' | 'goblin', HTMLImageElement>, syntheticMonster(selection, bake), {
    time: bake.time,
    camX: 0,
    camY: 0,
    night: 0,
  });
  ctx.restore();
  return canvas;
}

/**
 * Bounded LRU cache of reusable procedural frames. Each key rasterises once and
 * is reused until evicted; the cache never emits gameplay events or holds state.
 */
export function createMonsterFrameCache(options: MonsterFrameCacheOptions): MonsterFrameCache {
  const maxFrames = Math.max(1, Math.floor(finite(options.maxFrames ?? DEFAULT_MAX_FRAMES)));
  const frames = new Map<string, HTMLCanvasElement>();
  const rasterize =
    options.rasterize ??
    ((selection: MonsterFrameSelection) => rasterizeMonsterFrame(options.sprites, selection));
  let builds = 0;
  return Object.freeze({
    resolve(selection: MonsterFrameSelection): HTMLCanvasElement | null {
      // Public eraser keys remain eight clock steps per variant. A cached
      // raster also owns a facing and pose, unlike the clock itself.
      const key = selection.kind === 'eraser'
        ? `${selection.key}:${selection.dir}:${eraserGesture(selection)}`
        : selection.key;
      const existing = frames.get(key);
      if (existing) {
        frames.delete(key);
        frames.set(key, existing);
        return existing;
      }
      const canvas = rasterize(selection);
      if (!canvas) return null;
      if (frames.size >= maxFrames) {
        const oldest = frames.keys().next().value;
        if (typeof oldest === 'string') frames.delete(oldest);
      }
      frames.set(key, canvas);
      builds++;
      return canvas;
    },
    clear(): void {
      frames.clear();
    },
    get size(): number {
      return frames.size;
    },
    get builds(): number {
      return builds;
    },
    maxFrames,
  });
}


export function sampleMonsterAtlas(kind: WildKind | 'slime' | 'goblin' | 'forest_wolf', state: AnimState, time: number, fieldBoss?: Monster['fieldBoss']) {
  const column = entityFrameCol(state, time, {
    time, camX: 0, camY: 0, attackDuration: 0.4, castDuration: fieldBoss ? FIELD_BOSSES[fieldBoss].windup : wildKind(kind) ? WILD[kind].windup : kind === 'forest_wolf' ? WOLF_POUNCE.windup : 0.4,
    hurtDuration: 0.22, walkRate: kind === 'slime' ? 6 : 9,
  });
  return { row: DIR_ROW[state.dir], column };
}
