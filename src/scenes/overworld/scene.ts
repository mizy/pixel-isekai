import {appendDecorations} from './decorations';
import {appendResident} from './chapterActors';
import { wildKind,isInteriorId,type MonsterKind } from '../../data';
import {
  visitSkin, monsterMotion, CREATURE_FLASH, creatureLayers, creaturePose, kingAction, type CreaturePose,
  sampleActorRig,
  sampleMonsterFrame,
  sampleMonsterAtlas,
  type FramePose,
  type MonsterFrameResolver,
} from '../../animation';
export const WORLD_ACTOR_SCALE = 0.85;
/**
 * Pure, read-only adapter from Game.sceneSnapshot() + World.visibleTerrainChunks()
 * + public asset atlases to the WebGPU renderer SceneInput.
 *
 * Procedural monsters (eraser / goblin_king) resolve small reusable frames through
 * the query-owned MonsterFrameResolver. Static bindings belong to one scene builder.
 * No runtime Game import, no screen Canvas upload, no state ownership.
 * Unsupported states return null so the host can skip world submission.
 */
import { type CreatureSkin, creatureSkin, monsterSheetKey, residentCell, type ActorSheets, type Assets } from '../../assets';
import type { AnimState, NpcSpawn } from '../../data';
import { SPELL_EFFECTS, SPRITE_FEET_Y, SPRITE_H, SPRITE_W } from '../../data';
import {
  groundPatch,
  sceneBackground,
  type SceneInput,
  type SceneTextureSource,
  type WorldSprite,
} from '../../graphics';
import type { TerrainChunkHandle, World } from '../../world';
import { worldLighting, type LightQuery } from './lights';
import type { SceneActorSnapshot, SceneSnapshot, SnapshotProjectile } from './snapshot';

export type WorldAtlasAssets = Pick<Assets, 'actors' | 'sprites' | 'fireball' | 'icebolt' | 'dot'>;

export interface WorldTerrainQuery {
  readonly lamps?: World['lamps'];
  visibleDecorations: World['visibleDecorations'];
  visibleTerrainChunks(
    camX: number,
    camY: number,
    width?: number,
    height?: number,
  ): readonly TerrainChunkHandle[];
  readonly npcSpawns?: readonly NpcSpawn[];
}

export interface WorldSceneQuery extends LightQuery {
  readonly mode: string;
  readonly world: WorldTerrainQuery;
  readonly dungeon: {
    readonly data: Readonly<{ staticCanvas: HTMLCanvasElement; width: number; height: number }>;
  } | null;
  readonly run?: number;
  readonly details?: (snapshot: SceneSnapshot, generation: number, lit: boolean, blocked?: LightQuery['lightBlocked']) => readonly WorldSprite[];
  sceneGeneration(): number;
  sceneSnapshot(): SceneSnapshot;
  heroPose(): FramePose;
  heroCell(): number;
  /** Optional read-only frame query owned by the presentation session. */
  readonly monsterFrame?: MonsterFrameResolver;
}

const PROJECTILE_DRAW_SIZE = 16;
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

function appendActor(
  actor: SceneActorSnapshot,
  actors: ActorSheets,
  cell: number,
  pose: FramePose,
  layers: WorldSprite[],
): boolean {
  const rig = sampleActorRig(actors, cell, pose, actor, WORLD_ACTOR_SCALE);
  if (!rig) return false;
  const { root, body, frame, ring } = rig;
  const { sheet, sx, sy } = frame;
  const source = ring && pose.castFrame?.(ring.phase);
  if (ring && source) {
    layers.push({
      id: actor.id + ':cast',
      texture: { source },
      x: root.x,
      y: root.y,
      width: ring.width,
      height: ring.height,
      anchorX: 0.5,
      anchorY: 0.5,
      sortY: actor.y - 0.001,
      mirrorX: root.mirror,
    });
  }
  if (rig.live) {
    const skeleton = rig.live;
    layers.push({
      id: actor.id + ':shadow',
      texture: { source: skeleton.sheet, frame: skeleton.shadow },
      x: root.x,
      y: root.y,
      anchorX: 0.5,
      anchorY: 0.5,
      sortY: actor.y - 0.002,
      width: (14 - 6 * frame.jump) * WORLD_ACTOR_SCALE,
      height: 4 * WORLD_ACTOR_SCALE,
    });
    let order = 0;
    visitSkin(skeleton, (bone, pass, dx, alpha) => {
      const part = bone.part;
      layers.push({
        id: actor.id + ':' + pass + ':' + bone.name,
        texture: {
          source: bone.source ?? skeleton.sheet,
          frame: { x: part.x, y: part.y, width: part.width, height: part.height },
        },
        x: bone.x + dx,
        y: bone.y,
        width: part.width * Math.abs(bone.scaleX),
        height: part.height * bone.scaleY,
        anchorX: part.pivotX / part.width,
        anchorY: part.pivotY / part.height,
        mirrorX: bone.scaleX < 0,
        rotation: bone.rotation,
        alpha,
        additive: pass === 'flash'||pass==='edge',
        sortY: actor.y - 0.0005 + order++ * 0.00001,
      });
    });
    return true;
  }
  const size = 96;
  layers.push({
    id: actor.id,
    texture: { source: sheet, frame: { x: sx, y: sy, width: size, height: size } },
    x: body.x,
    y: body.y,
    width: body.size,
    height: body.size,
    anchorX: 0.5,
    anchorY: 94 / 96,
    sortY: actor.y,
    rotation: body.rotation,
    mirrorX: body.mirror,
  });
  return true;
}

function monsterFrameSize(image: HTMLImageElement): { width: number; height: number } {
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  if (width >= 32 && height >= 8) {
    return { width: width / 16, height: height / 4 };
  }
  return { width: SPRITE_W, height: SPRITE_H };
}

/** Only sprite-sheet monsters can be expressed as atlas refs. */
function monsterSprite(
  actor: SceneActorSnapshot,
  time: number,
  assets: WorldAtlasAssets,
): WorldSprite | null {
  if (actor.type !== 'slime' && actor.type !== 'goblin' && actor.type !== 'forest_wolf' && !wildKind(actor.type)) return null;
  const boss = actor.echo ? 'faceless_puppet' : actor.fieldBoss;
  const image = assets.sprites[monsterSheetKey(actor.type, actor.wolfKing, boss)] ?? assets.sprites[actor.type];
  if (!image) return null;
  const { row, column: col } = sampleMonsterAtlas(actor.type, animStateOf(actor), time, boss);
  const size = monsterFrameSize(image);
  const pose = monsterMotion(actor.type, actor.facing, actor.animation, actor.fieldBoss, actor.wolfKing);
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
    stretch: pose,
    rotation: pose?.rotation,
    anchorX: 0.5,
    anchorY: SPRITE_FEET_Y / SPRITE_H,
    ...(actor.echo && { alpha: .48 }),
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

function buildNpcCells(npcSpawns: readonly NpcSpawn[], actors: ActorSheets): Map<string, number> {
  const cells = new Map<string, number>();
  for (const spawn of npcSpawns) {
    cells.set(spawn.id, residentCell(actors, spawn));
  }
  return cells;
}

function npcIdOf(actor: SceneActorSnapshot): string {
  return actor.id.startsWith('npc:') ? actor.id.slice(4) : actor.id;
}

/** Procedural monsters reuse small baked frames supplied by the query owner. */
function proceduralMonsterSprite(
  actor: SceneActorSnapshot,
  time: number,
  resolve: MonsterFrameResolver | undefined,
): WorldSprite | null {
  if (!resolve) return null;
  const body = actor.type === 'goblin_king' ? kingAction({ ...actor, ...actor.animation }) : actor.animation;
  const selection = sampleMonsterFrame(
    actor.type,
    {
      dir: actor.facing,
      moving: body.moving, animT: body.animT, attackT: body.attackT, castT: body.castT,
      hurtT: body.hurtT, flashT: body.flashT, phase: body.phase,
      telegraph: actor.telegraph === true,
    },
    time,
  );
  if (!selection) return null;
  const source = resolve(selection);
  if (!source) return null;
  const pose = monsterMotion(actor.type, actor.facing, body);
  return {
    id: actor.id,
    stretch: pose,
    rotation: pose?.rotation,
    texture: { source },
    x: actor.x,
    y: actor.y,
    width: selection.width,
    height: selection.height,
    anchorX: selection.anchorX / selection.width,
    anchorY: selection.anchorY / selection.height,
    sortY: actor.y,
  };
}

function appendCreature(
  sprites: WorldSprite[], skin: CreatureSkin, pose: CreaturePose,
  id: string, x: number, y: number, alpha: number, flash = false,
) {
  // The renderer sorts equal feet by id. Keep all body parts together in authored order.
  for (const [order, layer] of creatureLayers(skin.rig, pose).entries()) {
    const p = layer.part;
    const part = {
      id: id + ':' + String(order).padStart(4, '0') + ':' + layer.id,
      texture: { source: skin.image, frame: { x: p.x, y: p.y, width: p.width, height: p.height } },
      x: x + layer.x, y: y + layer.y, rotation: layer.rotation, mirrorX: layer.mirrorX,
      width: p.width / skin.rig.density, height: p.height / skin.rig.density,
      anchorX: p.pivotX / p.width, anchorY: p.pivotY / p.height, sortY: y,
      ...(alpha < 1 && { alpha }),
    };
    sprites.push(part);
    if (flash && layer.id !== 'root')
      sprites.push({ ...part, id: part.id + ':flash', additive: true, alpha: alpha * CREATURE_FLASH });
  }
}

/**
 * Pure conversion of already-queried read-only data into SceneInput.
 * Returns null for invalid viewports, missing atlases,
 * unresolved NPC cells, unknown actor kinds.
 */
function convertWorldScene(
  snapshot: SceneSnapshot,
  assets: WorldAtlasAssets,
  heroCell: number,
  heroPose: FramePose,
  npcCells: ReadonlyMap<string, number>,
  ground: SceneInput['ground'],
  sprites: WorldSprite[],
  monsterFrame?: MonsterFrameResolver,
): SceneInput | null {
  if (!(snapshot.viewport.width > 0) || !(snapshot.viewport.height > 0)) return null;
  const actors = assets.actors;
  if (!actors) return null;

  const motionTime = snapshot.motionTime ?? snapshot.time;
  for (const actor of snapshot.actors) {
    let sprite: WorldSprite | null;
    if (actor.kind === 'player') {
      if (!appendActor(actor, actors, heroCell, heroPose, sprites)) return null;
      continue;
    } else if (actor.kind === 'npc') {
      if(appendResident(actors,actor,npcIdOf(actor),snapshot.time,snapshot.actors[0],sprites,.5*WORLD_ACTOR_SCALE))continue;
      const cell = npcCells.get(npcIdOf(actor));
      if (
        cell === undefined ||
        !appendActor(
          actor,
          actors,
          cell,
          {
            dir: actor.facing,
            time: snapshot.time,
            phase: actor.animation.phase,
            stride: actor.animation.animT,
            moving: actor.animation.moving,
            aimAngle: actors.skins?.[cell] ? actor.moveAngle : undefined,
            customClip: actor.animation.customClip,
            flash: actor.animation.flashT > 0,
          },
          sprites,
        )
      )
        return null;
      continue;
    } else if (actor.kind === 'monster') {
      if (actor.creature) {
        const skin = creatureSkin(assets.sprites, actor.creature);
        if (skin) {
          const pose = creaturePose(skin.rig, {
            ...actor, ...actor.animation, kind: actor.type as MonsterKind,
            dir: actor.facing, x: 0, y: 0,
            targetX: actor.lockX ?? 0, targetY: actor.lockY ?? 0,
          }, motionTime);
          appendCreature(sprites, skin, pose, actor.id, actor.x, actor.y, actor.echo ? .48 : 1, actor.animation.flashT > 0);
          continue;
        }
      }
      sprite =
        actor.type === 'eraser' || actor.type === 'goblin_king'
          ? proceduralMonsterSprite(actor, motionTime, monsterFrame)
          : monsterSprite(actor, motionTime, assets);
    } else {
      sprite = null;
    }
    if (!sprite) return null;
    sprites.push(sprite);
  }
  for (const exit of snapshot.exits ?? []) {
    const skin = creatureSkin(assets.sprites, exit.creature);
    if (skin) appendCreature(sprites, skin, exit, 'exit:' + exit.id, exit.x, exit.y, exit.alpha);
  }
  for (const projectile of snapshot.projectiles) {
    if (projectile.type === 'arrow' || projectile.type === 'orb' || projectile.type === 'shard') continue;
    const sprite = projectileSprite(projectile, assets[SPELL_EFFECTS[projectile.element ?? 'fire'].flight.texture]);
    if (!sprite) return null;
    sprites.push(sprite);
  }

  return {
    ...(snapshot.battleParticles && { battleParticles: snapshot.battleParticles }),
    sceneId: snapshot.sceneId,
    time: snapshot.time,
    camera: { x: snapshot.camera.x, y: snapshot.camera.y, zoom: 1 },
    viewport: {
      logicalWidth: snapshot.viewport.width,
      logicalHeight: snapshot.viewport.height,
    },
    background: sceneBackground('world'),
    ground,
    sprites,
  };
}

export function worldSceneId(scene: SceneSnapshot['sceneId'], generation: number, run?: number) {
  return scene + '-' + generation + (run ? '-' + run : '');
}

/** One cache per run. Only immutable patches and content bindings span frames. */
export function createWorldSceneBuilder(source: WorldSceneQuery, assets: WorldAtlasAssets) {
  let atlas: ActorSheets | undefined;
  let spawns: readonly NpcSpawn[] | undefined;
  let cells = new Map<string, number>();
  let last: readonly TerrainChunkHandle[] | undefined;
  let ground: SceneInput['ground'] = [];
  let generation = -1;
  const scenerySprites = new WeakMap<HTMLCanvasElement, WorldSprite>();

  return function build(): SceneInput | null {
    if (['title', 'slots', 'prologue', 'ending'].includes(source.mode)) return null;
    let snapshot: SceneSnapshot;
    let terrain: readonly TerrainChunkHandle[];
    try {
      snapshot = source.sceneSnapshot();
      // The room painter composites the real actors with furniture in foot order.
      if(isInteriorId(snapshot.sceneId))return {
        sceneId:worldSceneId(snapshot.sceneId,source.sceneGeneration(),source.run),
        time:snapshot.time,camera:{x:0,y:0,zoom:1},
        viewport:{logicalWidth:snapshot.viewport.width,logicalHeight:snapshot.viewport.height},
        ground:[],sprites:[],background:sceneBackground('world'),
      };
      if (snapshot.sceneId === 'dungeon') {
        const data = source.dungeon?.data;
        if (!data) return null;
        const tile = last?.[0];
        terrain = last && tile?.id === 'vault' && tile.source === data.staticCanvas &&
          tile.width === data.width && tile.height === data.height ? last : Object.freeze([
            Object.freeze({ id: 'vault', source: data.staticCanvas, x: 0, y: 0, width: data.width, height: data.height }),
          ]);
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
    const next = source.sceneGeneration();
    if (!assets.actors) return null;
    if (generation !== next || atlas !== assets.actors || spawns !== source.world.npcSpawns) {
      atlas = assets.actors;
      spawns = source.world.npcSpawns;
      cells = buildNpcCells(spawns ?? [], atlas);
      generation = next;
      last = undefined;
    }
    if (terrain !== last) {
      ground = Object.freeze(terrain.map(tile => {
        const patch = groundPatch(tile);
        Object.freeze(patch.texture);
        return Object.freeze(patch);
      }));
      last = Object.isFrozen(terrain) && terrain.every(Object.isFrozen) ? terrain : undefined;
    }
    const sprites: WorldSprite[] = [];
    const scene = convertWorldScene(
      snapshot, assets, source.heroCell(), source.heroPose(), cells, ground, sprites, source.monsterFrame,
    );
    if (!scene) return null;
    const sceneId = worldSceneId(snapshot.sceneId, next, source.run);
    const lighting = worldLighting(snapshot, source, source.world.lamps);
    if (source.details) for (const detail of source.details(snapshot, generation, !!lighting, source.lightBlocked)) sprites.push(detail);
    const refraction = !source.lowDetail;
    appendDecorations(sprites,assets.dot,snapshot,source.lowDetail);
    if (snapshot.sceneId === 'dungeon')
      return { ...scene, sceneId, refraction, lighting, background: sceneBackground('dungeon') };
    const { camera, viewport, actors } = snapshot;
    const scenery = source.world.visibleDecorations(
      camera.x,
      camera.y,
      viewport.width,
      viewport.height,
      actors,
      snapshot.time,
      source.lowDetail,
    );
    for (const item of scenery) {
      const { source, id, x, y, width, height, sortY, alpha } = item;
      let sprite = scenerySprites.get(source);
      if (!sprite || sprite.alpha !== alpha || sprite.id !== id || sprite.x !== x ||
          sprite.y !== y || sprite.width !== width || sprite.height !== height || sprite.sortY !== sortY) {
        sprite = Object.freeze({ id, x, y, width, height, sortY, alpha,
          texture: Object.freeze({ source }), anchorX: 0, anchorY: 0 });
        scenerySprites.set(source, sprite);
      }
      sprites.push(sprite);
    }
    return { ...scene, sceneId, refraction, lighting };
  };
}

/** One-shot snapshots for callers such as the studio which may retain a frame. */
export function buildWorldSceneInput(source: WorldSceneQuery, assets: WorldAtlasAssets) {
  return createWorldSceneBuilder(source, assets)();
}
