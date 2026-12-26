import { sampleActorFrame, type FramePose } from '../../animation';
export const WORLD_ACTOR_SCALE = 0.85;
/**
 * Pure, read-only adapter from Game.sceneSnapshot() + World.visibleTerrainChunks()
 * + public asset atlases to the WebGPU renderer SceneInput.
 *
 * No runtime Game import, no screen Canvas upload, no state ownership.
 * Unsupported states and art return null so the Canvas 2D path stays active.
 */
import { CAST_CELL, entityFrameCol, type ActorSheets, type Assets } from '../../assets';
import type { AnimState, NpcSpawn } from '../../data';
import { DIR_ROW, SPRITE_FEET_Y, SPRITE_H, SPRITE_W } from '../../data';
import type { SceneInput, SceneTextureSource, WorldGroundPatch, WorldSprite } from '../../graphics';
import type { TerrainChunkHandle, World } from '../../world';
import type { SceneActorSnapshot, SceneSnapshot, SnapshotProjectile } from './snapshot';

export type WorldAtlasAssets = Pick<Assets, 'actors' | 'sprites' | 'fireball'>;

export interface WorldTerrainQuery {
  visibleDecorations: World['visibleDecorations'];
  visibleTerrainChunks(
    camX: number,
    camY: number,
    width?: number,
    height?: number,
  ): readonly TerrainChunkHandle[];
  readonly npcSpawns?: readonly NpcSpawn[];
}

export interface WorldSceneQuery {
  readonly mode: string;
  readonly world: WorldTerrainQuery;
  readonly dungeon: {
    readonly data: Readonly<{ staticCanvas: HTMLCanvasElement; width: number; height: number }>;
  } | null;
  sceneGeneration(): number;
  sceneSnapshot(): SceneSnapshot;
  heroPose(): FramePose;
  heroCell(): number;
}

const PROJECTILE_DRAW_SIZE = 16;
const MONSTER_ATTACK_DURATION = 0.4;
const MONSTER_CAST_DURATION = 0.4;
const MONSTER_HURT_DURATION = 0.22;
const SCENE_BACKGROUND = 0x05060d;

function animStateOf(actor: SceneActorSnapshot): AnimState {
  const a = actor.animation;
  return {
    x: actor.x,
    y: actor.y,
    dir: actor.facing,
    moving: a.moving,
    animT: a.animT,
    attackT: a.attackT,
    castT: a.castT,
    hurtT: a.hurtT,
    flashT: a.flashT,
    phase: a.phase,
  };
}

function actorSprite(
  actor: SceneActorSnapshot,
  actors: ActorSheets,
  cell: number,
  pose: FramePose,
): WorldSprite {
  const { sheet, sx, sy, dx, rise, rotation, w } = sampleActorFrame(actors, cell, pose, WORLD_ACTOR_SCALE);
  const sign = pose.dir === 'left' ? -1 : 1;
  return {
    id: actor.id,
    texture: { source: sheet, frame: { x: sx, y: sy, width: 96, height: 96 } },
    x: actor.x + sign * dx * WORLD_ACTOR_SCALE,
    y: actor.y - rise * WORLD_ACTOR_SCALE,
    width: w * WORLD_ACTOR_SCALE,
    height: w * WORLD_ACTOR_SCALE,
    anchorX: 0.5,
    anchorY: 94 / 96,
    sortY: actor.y,
    rotation: rotation * sign,
    mirrorX: sign < 0,
  };
}

function monsterFrameSize(image: HTMLImageElement): { width: number; height: number } {
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  if (width >= 32 && height >= 8) {
    return { width: width / 16, height: height / 4 };
  }
  return { width: SPRITE_W, height: SPRITE_H };
}

/** Only sprite-sheet monsters (slime/goblin) can be expressed as atlas refs. */
function monsterSprite(
  actor: SceneActorSnapshot,
  time: number,
  assets: WorldAtlasAssets,
): WorldSprite | null {
  if (actor.type !== 'slime' && actor.type !== 'goblin') return null;
  const image = assets.sprites[actor.type];
  if (!image) return null;
  const col = entityFrameCol(animStateOf(actor), time, {
    time,
    camX: 0,
    camY: 0,
    attackDuration: MONSTER_ATTACK_DURATION,
    castDuration: MONSTER_CAST_DURATION,
    hurtDuration: MONSTER_HURT_DURATION,
    walkRate: actor.type === 'slime' ? 6 : 9,
  });
  const row = DIR_ROW[actor.facing];
  const size = monsterFrameSize(image);
  return {
    id: actor.id,
    texture: {
      source: image,
      frame: {
        x: col * size.width,
        y: row * size.height,
        width: size.width,
        height: size.height,
      },
    },
    x: actor.x,
    y: actor.y,
    width: SPRITE_W,
    height: SPRITE_H,
    anchorX: 0.5,
    anchorY: SPRITE_FEET_Y / SPRITE_H,
    sortY: actor.y,
  };
}

/** Static fireball texture shared through SceneSpriteLayer's source-keyed texture cache. */
function projectileSprite(projectile: SnapshotProjectile, texture: SceneTextureSource): WorldSprite | null {
  if (projectile.type !== 'fireball') return null;
  return {
    id: projectile.id,
    texture: { source: texture },
    x: projectile.x,
    y: projectile.y,
    width: PROJECTILE_DRAW_SIZE,
    height: PROJECTILE_DRAW_SIZE,
    anchorX: 0.5,
    anchorY: 0.5,
    sortY: projectile.y,
    rotation: projectile.rotation,
  };
}

function buildNpcCells(npcSpawns: readonly NpcSpawn[]): Map<string, number> {
  const cells = new Map<string, number>();
  for (const spawn of npcSpawns) {
    cells.set(spawn.id, CAST_CELL[spawn.portrait] ?? 12);
  }
  return cells;
}

function npcIdOf(actor: SceneActorSnapshot): string {
  return actor.id.startsWith('npc:') ? actor.id.slice(4) : actor.id;
}

/**
 * Pure conversion of already-queried read-only data into SceneInput.
 * Returns null for invalid viewports, missing atlases,
 * unresolved NPC cells, unknown actor kinds.
 */
export function convertWorldScene(
  snapshot: SceneSnapshot,
  terrain: readonly TerrainChunkHandle[],
  assets: WorldAtlasAssets,
  heroCell: number,
  heroPose: FramePose,
  npcSpawns: readonly NpcSpawn[] = [],
): SceneInput | null {
  if (!(snapshot.viewport.width > 0) || !(snapshot.viewport.height > 0)) return null;
  const actors = assets.actors;
  if (!actors) return null;

  const npcCells = buildNpcCells(npcSpawns);
  const ground: WorldGroundPatch[] = terrain.map((chunk) => ({
    id: chunk.id,
    texture: { source: chunk.source },
    x: chunk.x,
    y: chunk.y,
    width: chunk.width,
    height: chunk.height,
  }));

  const sprites: WorldSprite[] = [];
  for (const actor of snapshot.actors) {
    let sprite: WorldSprite | null;
    if (actor.kind === 'player') {
      sprite = actorSprite(actor, actors, heroCell, heroPose);
    } else if (actor.kind === 'npc') {
      const cell = npcCells.get(npcIdOf(actor));
      sprite =
        cell === undefined
          ? null
          : actorSprite(actor, actors, cell, {
              dir: actor.facing,
              time: snapshot.time,
              phase: actor.animation.phase,
              stride: actor.animation.animT,
              moving: actor.animation.moving,
            });
    } else if (actor.kind === 'monster') {
      if (actor.type === 'eraser' || actor.type === 'goblin_king') continue;
      sprite = monsterSprite(actor, snapshot.time, assets);
    } else {
      sprite = null;
    }
    if (!sprite) return null;
    sprites.push(sprite);
  }
  for (const projectile of snapshot.projectiles) {
    if (projectile.type === 'orb') continue;
    const sprite = projectileSprite(projectile, assets.fireball);
    if (!sprite) return null;
    sprites.push(sprite);
  }

  return {
    sceneId: snapshot.sceneId,
    time: snapshot.time,
    camera: { x: snapshot.camera.x, y: snapshot.camera.y, zoom: 1 },
    viewport: {
      logicalWidth: snapshot.viewport.width,
      logicalHeight: snapshot.viewport.height,
    },
    background: SCENE_BACKGROUND,
    ground,
    sprites,
  };
}

/**
 * Query the read-only source and build one SceneInput. Outdoor and dungeon play are
 * supported; other modes return null so Canvas stays active.
 */
export function buildWorldSceneInput(source: WorldSceneQuery, assets: WorldAtlasAssets): SceneInput | null {
  if (source.mode !== 'play') return null;
  let snapshot: SceneSnapshot;
  let terrain: readonly TerrainChunkHandle[];
  try {
    snapshot = source.sceneSnapshot();
    if (snapshot.sceneId === 'dungeon') {
      const data = source.dungeon?.data;
      if (!data) return null;
      terrain = [
        { id: 'vault', source: data.staticCanvas, x: 0, y: 0, width: data.width, height: data.height },
      ];
    } else
      terrain = source.world.visibleTerrainChunks(
        snapshot.camera.x,
        snapshot.camera.y,
        snapshot.viewport.width,
        snapshot.viewport.height,
      );
  } catch {
    return null;
  }
  const scene = convertWorldScene(
    snapshot,
    terrain,
    assets,
    source.heroCell(),
    source.heroPose(),
    source.world.npcSpawns ?? [],
  );
  if (!scene) return null;
  const sceneId = snapshot.sceneId + '-' + source.sceneGeneration();
  if (snapshot.sceneId === 'dungeon') return { ...scene, sceneId, background: 0x101025 };
  const { camera, viewport, actors } = snapshot;
  const scenery = source.world.visibleDecorations(
    camera.x,
    camera.y,
    viewport.width,
    viewport.height,
    actors,
  );
  return {
    ...scene,
    sceneId,
    sprites: [
      ...scene.sprites,
      ...scenery.map(({ source, ...item }) => ({
        ...item,
        texture: { source },
        anchorX: 0,
        anchorY: 0,
      })),
    ],
  };
}
