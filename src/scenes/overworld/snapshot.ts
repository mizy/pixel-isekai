import type { InteriorId } from '../../data';
/**
 * DOM-free, read-only presentation snapshot contract for world and dungeon scenes.
 * Only plain values are copied; no game state, renderer, texture or DOM type is referenced.
 */
import type { BattleParticles } from '../../graphics';
import { creatureId, type CreatureId, launchHeight, projectileKind } from '../../data';
import type { AnimState, Dir, Monster, Npc, Projectile } from '../../data';

export type SceneSnapshotId = 'world' | InteriorId | 'dungeon' | 'faded-valley';
export type SnapshotActorKind = 'player' | 'npc' | 'monster';

type PaperExit = Readonly<{x:number; y:number; dir:Dir; clip:'false_dissolve'; frame:number; alpha:number}>;

export interface SnapshotVec2 {
  readonly x: number;
  readonly y: number;
}

export interface SnapshotViewport {
  readonly width: number;
  readonly height: number;
}

export interface SnapshotAnimation {
  /** Optional presentation-only crossfade, keeping gameplay clocks unchanged. */
  readonly transition?: Readonly<{moving:boolean; stride:number; weight:number}>;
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
  readonly moveAngle?: number;
  readonly animation: Readonly<SnapshotAnimation>;
  /** Boss wind-up glow (goblin_king telegraph colour/eye flash). */
  readonly telegraph?: boolean;
  readonly lockX?:number;
  readonly lockY?:number;
  readonly creature?: CreatureId;
  readonly stunT?:number;
  readonly eliteWindup?:number;
  readonly wildReaction?:Monster['wildReaction'];
  readonly reactionAge?:number;
  readonly eliteCancelAge?:number;
  readonly thrustResult?:Monster['thrustResult'];
  readonly attackCd?:number;
  readonly secondPounce?:boolean;
  readonly wolfKing?: boolean;
  readonly fieldBoss?: Monster['fieldBoss'];
  readonly imitation?: Monster['imitation'];
  readonly echo?: true;
  readonly bossPhase?: number;
  readonly bossMove?: Monster['bossMove'];
  readonly bossTelegraph?: number;
  readonly bossSlamT?: number;
  readonly bossChargeT?: number;
}

export interface SnapshotProjectile {
  readonly element?: Projectile['element'];
  readonly enemy?: boolean;
  /** Stable per projectile lifetime: `projectile:<id>`. */
  readonly id: string;
  /** Concrete projectile kind (fireball, orb or shard). */
  readonly type: string;
  readonly x: number;
  readonly y: number;
  /** Visual heading in radians derived from velocity. */
  readonly rotation: number;
}

export interface SceneSnapshot {
  readonly motionTime?: number;
  readonly exits?: readonly (import('../../animation').ExitFrame & { readonly id: number })[];
  readonly props?: readonly import('../../world').BodyView[];
  /** Already copied and frozen by the query owner. */
  readonly battleParticles?: BattleParticles;
  readonly paperExit?: PaperExit;
  readonly sceneId: SceneSnapshotId;
  readonly tick: number;
  readonly time: number;
  readonly camera: Readonly<SnapshotVec2>;
  readonly viewport: Readonly<SnapshotViewport>;
  readonly actors: readonly Readonly<SceneActorSnapshot>[];
  readonly projectiles: readonly Readonly<SnapshotProjectile>[];
}

export interface SceneSnapshotSource {
  readonly motionTime?: number;
  readonly exits?: SceneSnapshot['exits'];
  readonly props?: readonly import('../../world').BodyView[];
  /** Already copied and frozen by the query owner. */
  readonly battleParticles?: BattleParticles;
  readonly paperExit?: PaperExit;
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

// Enrollment views may expose their clocks through non-enumerable getters.
// Read them here before any legacy sheet pose or object spread.
function monsterSnapshot(m: Readonly<Monster>) {
  return {
    eliteCancelAge: m.eliteCancelAge, creature: creatureId(m), wildReaction: m.wildReaction, reactionAge: m.reactionAge,
    thrustResult: m.thrustResult, eliteWindup: m.eliteWindup, secondPounce: m.secondPounce,
    lockX: m.targetX - m.x, lockY: m.targetY - m.y,
    ...(m.echo && { echo: m.echo }),
    ...(m.fieldBoss && { attackCd: m.attackCd, imitation: m.imitation }),
    ...((m.fieldBoss || m.kind === 'goblin_king') && { bossPhase: m.bossPhase, stunT: m.stunT }),
    ...(m.kind === 'goblin_king' && {
      bossMove: m.bossMove, bossTelegraph: m.bossTelegraph, bossChargeT: m.bossChargeT, bossSlamT: m.bossSlamT,
    }),
  };
}

function sameMonster(prior: SceneActorSnapshot, m: Readonly<Monster>) {
  return prior.creature === creatureId(m) && prior.echo === m.echo &&
    prior.eliteCancelAge === m.eliteCancelAge && prior.wildReaction === m.wildReaction && prior.reactionAge === m.reactionAge &&
    prior.thrustResult === m.thrustResult && prior.eliteWindup === m.eliteWindup &&
    prior.secondPounce === m.secondPounce && prior.lockX === m.targetX - m.x && prior.lockY === m.targetY - m.y &&
    (!m.fieldBoss || (prior.imitation === m.imitation && prior.attackCd === m.attackCd)) &&
    (!(m.fieldBoss || m.kind === 'goblin_king') || (prior.bossPhase === m.bossPhase && prior.stunT === m.stunT)) &&
    (m.kind !== 'goblin_king' || (prior.bossMove === m.bossMove && prior.bossTelegraph === m.bossTelegraph &&
      prior.bossChargeT === m.bossChargeT && prior.bossSlamT === m.bossSlamT));
}

function snapshotActor(
  id: string,
  kind: SnapshotActorKind,
  type: string,
  e: Readonly<AnimState>,
  telegraph = false, wolfKing = false, fieldBoss?: Monster['fieldBoss'],
): Readonly<SceneActorSnapshot> {
  return Object.freeze({
    id,
    kind,
    type,
    x: e.x,
    y: e.y - (kind==='monster'?launchHeight(e as Monster):0),
    facing: e.dir,
    ...(kind==='npc' && e.moving && {moveAngle:(e as Npc).moveAngle}),
    animation: snapshotAnimation(e),
    ...(kind === 'monster' && monsterSnapshot(e as Monster)),
    ...(fieldBoss && { fieldBoss }),
    ...(wolfKing && { wolfKing: true }),
    ...(telegraph ? { telegraph: true } : {}),
  });
}

function snapshotProjectile(id: number, projectile: Readonly<Projectile>): Readonly<SnapshotProjectile> {
  const type = projectileKind(projectile);
  return Object.freeze({
    id: `projectile:${id}`,
    type,
    ...(projectile.element && { element: projectile.element }),
    x: projectile.x,
    y: projectile.y,
    rotation: Math.atan2(projectile.vy, projectile.vx),
    ...(type === 'fireball' && projectile.owner === 'enemy' ? { enemy: true } : {}),
  });
}

/** Build an independent, fully frozen scene snapshot; later simulation updates cannot alter it. */
export function createSceneSnapshot(source: SceneSnapshotSource): SceneSnapshot {
  return collect(source);
}

/** Cache only complete frozen values. A retained frame never points at a live actor. */
export function createSnapshotReader() {
  const cached = new WeakMap<AnimState, SceneActorSnapshot>();
  return (source: SceneSnapshotSource) => collect(source, cached);
}

type ActorCache = WeakMap<AnimState, SceneActorSnapshot>;

function readActor(
  cache: ActorCache | undefined, actor: Readonly<AnimState>, id: string, kind: SnapshotActorKind,
  type: string, telegraph = false, wolfKing = false, fieldBoss?: Monster['fieldBoss'],
) {
  const prior = cache?.get(actor);
  const a = prior?.animation;
  if (prior && a && !actor.customClip && !a.customClip && prior.id === id && prior.kind === kind &&
      prior.type === type && prior.x === actor.x && prior.y === actor.y - (kind==='monster'?launchHeight(actor as Monster):0) && prior.facing === actor.dir &&
      (kind !== 'npc' || !actor.moving || prior.moveAngle === (actor as Npc).moveAngle) &&
      (kind !== 'monster' || sameMonster(prior, actor as Monster)) &&
      prior.fieldBoss === fieldBoss && !!prior.wolfKing === wolfKing && !!prior.telegraph === telegraph && a.moving === actor.moving && a.animT === actor.animT &&
      a.attackT === actor.attackT && a.castT === actor.castT && a.hurtT === actor.hurtT &&
      a.flashT === actor.flashT && a.phase === actor.phase) return prior;
  const value = snapshotActor(id, kind, type, actor, telegraph, wolfKing, fieldBoss);
  cache?.set(actor, value);
  return value;
}

function collect(source: SceneSnapshotSource, cached?: ActorCache): SceneSnapshot {
  const actors: SceneActorSnapshot[] = [readActor(cached, source.player, 'player', 'player', 'player')];
  for (const n of source.npcs) actors.push(readActor(cached, n, 'npc:' + n.id, 'npc', n.sprite));
  for (const m of source.monsters) {
    if (m.dead) continue;
    const telegraph = m.bossTelegraph !== undefined && m.bossTelegraph > 0;
    actors.push(readActor(cached, m, 'monster:' + source.monsterId(m), 'monster', m.kind, telegraph, m.kind === 'forest_wolf' && !!m.wolfKing, m.fieldBoss));
  }
  const projectiles = source.projectiles.map((p) => snapshotProjectile(source.projectileId(p), p));
  return Object.freeze({
    ...(source.props?.length && {props:Object.freeze(source.props.map(s=>Object.freeze({...s})))}),
    ...(source.motionTime !== undefined && {motionTime:source.motionTime}),
    ...(source.exits?.length && {exits:Object.freeze(source.exits.map(e=>Object.freeze({...e})))}),
    ...(source.paperExit && {paperExit:Object.freeze({...source.paperExit})}),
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
