/**
 * DOM-free, read-only presentation snapshot contract for world and dungeon scenes.
 * Only plain values are copied; no game state, renderer, texture or DOM type is referenced.
 */
import type { BattleParticles } from '../../graphics';
import { projectileKind } from '../../data';
import type { AnimState, Dir, Monster, Npc, Projectile } from '../../data';

export type SceneSnapshotId = 'world' | 'dungeon' | 'faded-valley';
export type SnapshotActorKind = 'player' | 'npc' | 'monster';

export interface SnapshotVec2 {
  readonly x: number;
  readonly y: number;
}

export interface SnapshotViewport {
  readonly width: number;
  readonly height: number;
}

export interface SnapshotAnimation {
  readonly customClip?: AnimState['customClip'];
  readonly moving: boolean;
  readonly animT: number;
  readonly attackT: number;
  readonly castT: number;
  readonly hurtT: number;
  readonly flashT: number;
  readonly phase: number;
}

export interface SceneActorSnapshot {
  /** Stable per scene lifetime: `player`, `npc:<id>` or `monster:<monsterId>`. */
  readonly id: string;
  readonly kind: SnapshotActorKind;
  /** Concrete content kind (player, NPC sprite or monster kind). */
  readonly type: string;
  readonly x: number;
  readonly y: number;
  readonly facing: Dir;
  readonly animation: Readonly<SnapshotAnimation>;
  /** Boss wind-up glow (goblin_king telegraph colour/eye flash). */
  readonly telegraph?: boolean;
}

export interface SnapshotProjectile {
  readonly enemy?: boolean;
  /** Stable per projectile lifetime: `projectile:<id>`. */
  readonly id: string;
  /** Concrete projectile kind (fireball or orb). */
  readonly type: string;
  readonly x: number;
  readonly y: number;
  /** Visual heading in radians derived from velocity. */
  readonly rotation: number;
}

export interface SceneSnapshot {
  /** Already copied and frozen by the query owner. */
  readonly battleParticles?: BattleParticles;
  readonly sceneId: SceneSnapshotId;
  readonly tick: number;
  readonly time: number;
  readonly camera: Readonly<SnapshotVec2>;
  readonly viewport: Readonly<SnapshotViewport>;
  readonly actors: readonly Readonly<SceneActorSnapshot>[];
  readonly projectiles: readonly Readonly<SnapshotProjectile>[];
}

export interface SceneSnapshotSource {
  /** Already copied and frozen by the query owner. */
  readonly battleParticles?: BattleParticles;
  readonly sceneId: SceneSnapshotId;
  readonly tick: number;
  readonly time: number;
  readonly camera: Readonly<SnapshotVec2>;
  readonly viewport: Readonly<SnapshotViewport>;
  readonly player: Readonly<AnimState>;
  readonly npcs: readonly Readonly<Npc>[];
  readonly monsters: readonly Readonly<Monster>[];
  readonly monsterId: (monster: Monster) => number;
  readonly projectiles: readonly Readonly<Projectile>[];
  readonly projectileId: (projectile: Projectile) => number;
}

function snapshotAnimation(e: Readonly<AnimState>): Readonly<SnapshotAnimation> {
  const clip = e.customClip;
  return Object.freeze({
    ...(clip ? { customClip: Object.freeze({ id: clip.id, seconds: clip.seconds }) } : {}),
    moving: e.moving,
    animT: e.animT,
    attackT: e.attackT,
    castT: e.castT,
    hurtT: e.hurtT,
    flashT: e.flashT,
    phase: e.phase,
  });
}

function snapshotActor(
  id: string,
  kind: SnapshotActorKind,
  type: string,
  e: Readonly<AnimState>,
  telegraph = false,
): Readonly<SceneActorSnapshot> {
  return Object.freeze({
    id,
    kind,
    type,
    x: e.x,
    y: e.y,
    facing: e.dir,
    animation: snapshotAnimation(e),
    ...(telegraph ? { telegraph: true } : {}),
  });
}

function snapshotProjectile(id: number, projectile: Readonly<Projectile>): Readonly<SnapshotProjectile> {
  const type = projectileKind(projectile);
  return Object.freeze({
    id: `projectile:${id}`,
    type,
    x: projectile.x,
    y: projectile.y,
    rotation: Math.atan2(projectile.vy, projectile.vx),
    ...(type === 'fireball' && projectile.owner === 'enemy' ? { enemy: true } : {}),
  });
}

/** Build an independent, fully frozen scene snapshot; later simulation updates cannot alter it. */
export function createSceneSnapshot(source: SceneSnapshotSource): SceneSnapshot {
  const actors: Readonly<SceneActorSnapshot>[] = [
    snapshotActor('player', 'player', 'player', source.player),
    ...source.npcs.map((n) => snapshotActor(`npc:${n.id}`, 'npc', n.sprite, n)),
    ...source.monsters
      .filter((m) => !m.dead)
      .map((m) =>
        snapshotActor(
          `monster:${source.monsterId(m)}`,
          'monster',
          m.kind,
          m,
          m.bossTelegraph !== undefined && m.bossTelegraph > 0,
        ),
      ),
  ];
  const projectiles = source.projectiles.map((p) => snapshotProjectile(source.projectileId(p), p));
  return Object.freeze({
    ...(source.battleParticles && { battleParticles: source.battleParticles }),
    sceneId: source.sceneId,
    tick: source.tick,
    time: source.time,
    camera: Object.freeze({ x: source.camera.x, y: source.camera.y }),
    viewport: Object.freeze({ width: source.viewport.width, height: source.viewport.height }),
    actors: Object.freeze(actors),
    projectiles: Object.freeze(projectiles),
  });
}
