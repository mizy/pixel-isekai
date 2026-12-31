import {loadIronPreview,type IronPreview} from './iron-preview';
import { loadStudio, loadRooms, type RoomImages, type RoomSources, type RoomArtMap } from './room';
import type { WildKind } from '../../data';
import {loadCreatureSheets,type CreatureSheets} from './creatures';
import { loadBossSheets, type BossSheets } from './bossSheets';
import { monsterLight, lighting } from '../atlases/monster-light';
import { bindResidentSkin, bindHero, type HumanoidSkin } from '../atlases/hero-parts';
import { actorClips, loadActorClips } from '../atlases/clips';
import type { ActorRigLibrary, ActorRigSource } from '../atlases/rig-model';
import { loadActorRigs } from '../atlases/rigs';
import { createImageCache } from '../cache/images';
import { createFireballTexture } from '../textures/fireball';
import { createImageBatch, readImage } from './images';
import { ACTOR_ATLAS, PORTRAIT_HD_SIZE } from '../../data';
import { royalSheet, townWalk } from '../atlases/draw';
export { drawEntitySprite, drawMonsterSprite, monsterSheetKey, drawSpriteFrame, entityFrameCol } from '../atlases/draw';
export type { MonsterDrawOpts, SpriteDrawOpts } from '../atlases/draw';
export interface EnvSprite {
  img: HTMLImageElement;
  /** 相对锚点的绘制偏移（世界坐标直接加） */
  ox: number;
  oy: number;
}
/**
 * AI 环境美术（public/assets/ai/env/，由 scripts/ai-art/env-build.mjs 从豆包部件/材质拼装）：
 * 注意：所有 env 图只换外观，不改建筑占地、碰撞、NPC 坐标、门位与交互点。
 */
export interface EnvAssets {
  title: HTMLImageElement | null;
  buildings: Record<string, EnvSprite>;
  houses: readonly EnvSprite[];
  stalls: readonly EnvSprite[];
  props: Record<string, readonly EnvSprite[]>;
  lamp: EnvSprite | null;
  portal: EnvSprite | null;
  /** 环境资产存储倍率（3 = 3× 高清；运行时按 naturalWidth / hdScale 还原逻辑尺寸） */
  hdScale: number;
}
export const CAST_CELL: Record<number, number> = Object.freeze({
  16: 0,
  0: 1,
  8: 2,
  2: 3,
  1: 4,
  4: 5,
  5: 6,
  6: 7,
  9: 8,
  10: 9,
  17: 10,
  18: 11,
  19: 12,
  20: 13,
  21: 14,
  22: 15,
});
/** 对话头像索引 → portraits-hd 文件 id（0/16 主角与 14 位 NPC + 场景徽记 12/13）。 */
const PORTRAIT_ID_BY_INDEX: Record<number, string> = Object.freeze({
  0: 'hero',
  1: 'geln',
  2: 'roland',
  4: 'luna',
  5: 'rosa',
  6: 'aila',
  8: 'mira',
  9: 'balo',
  10: 'lily',
  12: 'scene-12',
  13: 'scene-13',
  16: 'hero-civil',
  17: 'vera',
  18: 'ranger',
  19: 'tom',
  20: 'pip',
  21: 'nico',
  22: 'bain',
});
const PORTRAIT_HD_SCENE_IDS = ['scene-12', 'scene-13'] as const;
/** 与 CAST_CELL 同序的 16 位角色半身像（scene-12/13 另载，保持程序化徽记）。 */
const PORTRAIT_HD_CHAR_IDS = [
  'hero-civil',
  'hero',
  'mira',
  'roland',
  'geln',
  'luna',
  'rosa',
  'aila',
  'balo',
  'lily',
  'vera',
  'ranger',
  'tom',
  'pip',
  'nico',
  'bain',
] as const;
const PORTRAIT_HD_IDS = [...PORTRAIT_HD_SCENE_IDS, ...PORTRAIT_HD_CHAR_IDS] as const;
/** 第一幕 · 现代《没画完的稿》高清美术（public/assets/ai/modern/，豆包 Seedream 5.0 Flash 生成） */
export interface ModernAssets {
  /** 1920×1080 现代画室 key art（可叠热点描边与清晰文字） */
  keyart: HTMLImageElement | null;
  /** 可选的手机消息特写 / 画中画特写（由 keyart 裁切或单独生成） */
  phone: HTMLImageElement | null;
  canvas: HTMLImageElement | null;
  window: HTMLImageElement | null;
}
export interface ActorSheets {
  readonly production?: HTMLImageElement | null;
  readonly ironPreview?: IronPreview;
  readonly skins?: readonly (HumanoidSkin | undefined)[];
  readonly clips?: Awaited<ReturnType<typeof loadActorClips>>;
  readonly rigs?: ActorRigLibrary;
  cast: HTMLImageElement;
  hero: HTMLImageElement;
  skill: HTMLImageElement;
  royal: HTMLCanvasElement;
  royalSkill: HTMLCanvasElement;
  walk: HTMLCanvasElement;
  /** 背面（朝上走）的 16 格立绘与 8 步行走条；缺图时回退到正面 */
  castBack?: HTMLImageElement | null;
  walkBack?: HTMLCanvasElement | null;
}
/** Missing or unaudited resident packs keep the established portrait mapping. */
export function residentCell(actors: ActorSheets | null, npc: Readonly<{ id: string; portrait: number }>) {
  return (
    actors?.clips?.residentCell?.(npc.id) ??
    actors?.rigs?.residentCell(npc.id) ??
    CAST_CELL[npc.portrait] ??
    ACTOR_ATLAS.fallbackCell
  );
}
export interface Assets {
  actors: ActorSheets | null;
  paving: HTMLImageElement | null;
  guild: HTMLImageElement | null;
  lanes: HTMLImageElement | null;
  decor: HTMLImageElement | null;
  knightBanner?: readonly [HTMLImageElement,HTMLImageElement];
  sprites: Record<WildKind | 'slime' | 'goblin' | 'forest_wolf' | 'wolf_king', HTMLImageElement> & BossSheets & CreatureSheets;
  panel: HTMLImageElement;
  icons: HTMLImageElement;
  /** 旧版 40×40 小头像表（仅小图标 / 场景特殊头像回退；对话不得使用） */
  portraits: HTMLImageElement;
  /** 高清对话头像 512×512（按角色 id） */
  portraitsHd: Record<string, HTMLImageElement>;
  cast: HTMLImageElement | null;
  /** 第一幕现代高清美术；缺失时回退程序化出租屋 */
  modern: ModernAssets | null;
  atelier?:Readonly<Record<string,HTMLImageElement>>;
  innArt?: RoomImages;
  roomArt?: RoomArtMap;
  districtArt?:Readonly<Record<string,HTMLImageElement|undefined>>;
  tileset: HTMLImageElement;
  /** AI 环境美术；缺省时世界/标题回退程序化绘制 */
  env: EnvAssets | null;
  /** 静态 16×16 火球贴图（一次性绘制、origin-clean，由渲染层按源缓存复用） */
  icebolt: HTMLCanvasElement;
  fireball: HTMLCanvasElement;
}
interface EnvFileRef {
  file: string;
  ox?: number;
  oy?: number;
}
interface EnvRuntimeManifest {
  hdScale?: number;
  title?: string;
  tileset?: string;
  buildings?: Record<string, EnvFileRef>;
  houses?: EnvFileRef[];
  stalls?: EnvFileRef[];
  props?: Record<string, EnvFileRef[]>;
  lamp?: EnvFileRef | null;
  portal?: EnvFileRef | null;
}
/** 读取 AI 环境清单并加载图片；缺失/失败时返回 null（世界与标题回退程序化绘制）。 */
export async function loadEnvAssets(
  base: string,
  images: Pick<ReturnType<typeof createImageBatch>, 'signal' | 'loadImage' | 'loadOptional'>,
): Promise<EnvAssets | null> {
  let manifest: EnvRuntimeManifest;
  try {
    const controller = new AbortController();
    const abort = () => controller.abort();
    images.signal.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(abort, 10000);
    try {
      const res = await fetch(`${base}ai/env/env.json`, { signal: controller.signal });
      if (!res.ok) return null;
      manifest = (await res.json()) as EnvRuntimeManifest;
    } finally {
      clearTimeout(timer);
      images.signal.removeEventListener('abort', abort);
    }
  } catch {
    return null;
  }
  const load = (file: string) => images.loadImage(`${base}ai/env/${file}`);
  const { loadOptional } = images;
  const spr = async (ref: EnvFileRef | null | undefined): Promise<EnvSprite | null> => {
    if (!ref || typeof ref.file !== 'string') return null;
    try {
      const img = await load(ref.file);
      return { img, ox: ref.ox ?? 0, oy: ref.oy ?? 0 };
    } catch {
      return null;
    }
  };
  // 各类别彼此独立，不能让每组道具再等一次网络往返。
  const group = async (refs: EnvFileRef[] = []) =>
    (await Promise.all(refs.map(spr))).filter((s): s is EnvSprite => !!s);
  const [title, buildingPairs, houses, stalls, propPairs, lamp, portal] = await Promise.all([
    manifest.title === 'title.png'
      ? loadOptional(`${base}web/title.webp`)
      : manifest.title
        ? load(manifest.title).catch(() => null)
        : null,
    Promise.all(
      Object.entries(manifest.buildings ?? {}).map(async ([key, ref]) => [key, await spr(ref)] as const),
    ),
    group(manifest.houses),
    group(manifest.stalls),
    Promise.all(
      Object.entries(manifest.props ?? {}).map(async ([key, refs]) => [key, await group(refs)] as const),
    ),
    spr(manifest.lamp),
    spr(manifest.portal),
  ]);
  const buildings: Record<string, EnvSprite> = {};
  for (const [key, sprite] of buildingPairs) if (sprite) buildings[key] = sprite;
  const props = Object.fromEntries(propPairs.filter(([, list]) => list.length));
  return { title, buildings, houses, stalls, props, lamp, portal, hdScale: manifest.hdScale ?? 3 };
}
type AssetProgress = (stage: 'art' | 'clips', done: number, total: number) => void;
type StudioSources=Readonly<Record<string,Readonly<{path:string}>>>;
export function createAssetLibrary(idleBudget = 0, rooms?:RoomSources, studio:StudioSources={}) {
  const cache = createImageCache(readImage, idleBudget);
  function acquire(rigSources: readonly ActorRigSource[] = [], report?: AssetProgress) {
    const images = createImageBatch(cache);
    const ready = loadBundle(images, rooms, studio, structuredClone(rigSources), (stage, done, total) => {
      if (!images.signal.aborted) report?.(stage, done, total);
    })
      .then((assets) => {
        if (images.signal.aborted) throw new DOMException('Assets released', 'AbortError');
        return assets;
      })
      .catch((err) => {
        images.release();
        throw err;
      });
    return Object.freeze({ ready, release: images.release });
  }
  return Object.freeze({ acquire });
}
export async function loadAssets(rigSources: readonly ActorRigSource[] = []): Promise<Assets> {
  const bundle = createAssetLibrary().acquire(rigSources);
  try {
    return await bundle.ready;
  } finally {
    bundle.release();
  }
}
async function loadBundle(
  images: ReturnType<typeof createImageBatch>,
  rooms: RoomSources|undefined, studio:StudioSources, rigSources: readonly ActorRigSource[],
  report: AssetProgress,
): Promise<Assets> {
  const { loadImage, loadFirst, loadOptional } = images;
  const base = `${import.meta.env.BASE_URL}assets/`;
  function track<T extends readonly Promise<unknown>[]>(tasks: T) {
    let done = 0;
    for (const task of tasks) {
      void task.then(() => report('art', ++done, tasks.length), () => {});
    }
    return Promise.all(tasks);
  }
  const [
    panel,
    icons,
    portraits,
    roomArt, districtArt, atelier, tileset,
    env,
    cast,
    modernKeyart,
    modernPhone,
    modernCanvas,
    modernWindow,
    slime,
    goblin,
    cave_bat, bristle_boar, spore_mushroom, marsh_crab,
    ink_moth, brush_imp, hourglass, thread_soldier, chroma_leech, broken_mask,
    ruin_acolyte, cave_scorpion, paper_crane, joint_puppet,
    thorn_vine, reed_serpent, shell_beetle, lantern_wisp,
    forest_wolf,
    wolf_king,
    bossSheets, creatureSheets, blade, tassel,
    people,
    hero,
    skill,
    decor,
    lanes,
    guild,
    paving,
    castBack,
    residents,
    ...hdImgs
  ] = await track([
    loadImage(`${base}ui/panel.png`),
    loadImage(`${base}ui/icons.png`),
    // 旧 16 格小头像表（仅小图标 / 场景特殊头像回退；对话走 portraits-hd）
    loadFirst([`${base}ai/portraits.png`, `${base}ui/portraits.png`]),
    // AI 地形 tileset（豆包图块 48×48 HD 拼装）优先；缺失时回退程序化 tileset
    loadRooms(images,rooms),
    Promise.all(['street','grain','glen','rosa','market','guild'].map(async id=>
      [id,await loadOptional(base+'ai/district/'+id+'.png')??undefined] as const)).then<NonNullable<Assets['districtArt']>>(pairs=>Object.freeze(Object.fromEntries(pairs))),
    loadStudio(images,studio),
    loadFirst([`${base}ai/env/tileset.png`, `${base}tiles/tileset.png`]),
    // AI 环境清单：建筑/道具/标题全景；缺失时世界与标题回退程序化绘制
    loadEnvAssets(base, images),
    loadOptional(`${base}web/cast.webp`),
    loadOptional(`${base}web/keyart.webp`),
    loadOptional(`${base}web/phone.webp`),
    loadOptional(`${base}web/canvas.webp`),
    loadOptional(`${base}web/window.webp`),
    loadFirst([`${base}monsters/slime.png`, `${base}sprites/slime.png`]),
    loadFirst([`${base}monsters/goblin.png`, `${base}sprites/goblin.png`]),
    loadImage(base + 'monsters/cave_bat.png'),
    loadImage(base + 'monsters/bristle_boar.png'),
    loadImage(base + 'monsters/spore_mushroom.png'),
    loadImage(base + 'monsters/marsh_crab.png'),
    loadImage(base + 'monsters/ink_moth.png'),
    loadImage(base + 'monsters/brush_imp.png'),
    loadImage(base + 'monsters/hourglass.png'),
    loadImage(base + 'monsters/thread_soldier.png'),
    loadImage(base + 'monsters/chroma_leech.png'),
    loadImage(base + 'monsters/broken_mask.png'),
    loadImage(base + 'monsters/ruin_acolyte.png'),
    loadImage(base + 'monsters/cave_scorpion.png'),
    loadImage(base + 'monsters/paper_crane.png'),
    loadImage(base + 'monsters/joint_puppet.png'),
    loadImage(base + 'monsters/thorn_vine.png'),
    loadImage(base + 'monsters/reed_serpent.png'),
    loadImage(base + 'monsters/shell_beetle.png'),
    loadImage(base + 'monsters/lantern_wisp.png'),
    loadImage(base + 'monsters/forest_wolf.png'),
    loadOptional(base + 'monsters/wolf_king.png'),
    loadBossSheets(base,loadOptional), loadCreatureSheets(base,loadOptional),
    loadOptional(base+'valley/blade-4x.png'), loadOptional(base+'valley/tassel-4x.png'),
    loadOptional(base + 'web/dawn-cast.webp'),
    loadOptional(base + 'web/dawn-hero.webp'),
    loadOptional(base + 'web/dawn-skill.webp'),
    loadOptional(base + 'web/dawn-decor.webp'),
    loadOptional(base + 'web/lanes.webp'),
    loadOptional(base + 'web/guild.webp'),
    loadOptional(base + 'web/paving.webp'),
    loadOptional(base + 'web/dawn-cast-back.webp'),
    Promise.all(
      actorClips
        .filter((clip) => clip.parts)
        .map(async ({ cell, parts }) => {
          const image = await loadOptional(base + parts);
          return { cell, skin: image ? bindResidentSkin(image, cell) : undefined };
        }),
    ),
    ...PORTRAIT_HD_IDS.map((id) => loadOptional(`${base}ai/portraits-hd/${id}.png`)),
  ] as const);
  const sprites = { ink_moth, brush_imp, hourglass, thread_soldier, chroma_leech, broken_mask,
    ruin_acolyte, cave_scorpion, paper_crane, joint_puppet,
    thorn_vine, reed_serpent, shell_beetle, lantern_wisp,
    cave_bat, bristle_boar, spore_mushroom, marsh_crab, slime, goblin, forest_wolf,
    ...bossSheets, ...creatureSheets,
    wolf_king: wolf_king ?? forest_wolf, [lighting]: monsterLight(images.signal) };
  const royal = hero ? royalSheet(hero) : undefined;
  const skins = [hero ? bindHero(hero) : undefined, royal ? bindHero(royal) : undefined];
  for (const { cell, skin } of residents) skins[cell] = skin;
  const imageForActor = (path: string) => loadOptional(base + path);
  let loaded = 0;
  const clips = people && hero && skill ? await loadActorClips(actorClips, async (path) => {
    const image = await imageForActor(path);
    report('clips', ++loaded, actorClips.length);
    return image;
  }) : undefined;
  const rigs =
    clips && rigSources.length ? await loadActorRigs(rigSources, skins, imageForActor, clips) : undefined;
  const portraitsHd: Record<string, HTMLImageElement> = {};
  PORTRAIT_HD_IDS.forEach((id, i) => {
    const img = hdImgs[i];
    if (img) portraitsHd[id] = img;
  });
  const modern: ModernAssets | null = modernKeyart
    ? { keyart: modernKeyart, phone: modernPhone, canvas: modernCanvas, window: modernWindow }
    : null;
  return {
    actors:
      people && hero && skill
        ? {
            production: await imageForActor('actors/production.webp'),
            ironPreview: await loadIronPreview(),
            clips,
            rigs,
            cast: people,
            hero,
            skill,
            royal: royal!,
            skins: Object.freeze(skins),
            royalSkill: royalSheet(skill),
            walk: townWalk(people),
            castBack: castBack ?? null,
            walkBack: castBack ? townWalk(castBack) : null,
          }
        : null,
    decor,
    lanes,
    guild,
    paving,
    sprites,
    ...(blade&&tassel&&{knightBanner:[blade,tassel] as const}),
    panel,
    icons,
    portraits,
    portraitsHd,
    cast,
    modern,
    atelier, districtArt, roomArt, innArt:roomArt['moon-deer-tavern'], tileset,
    env,
    icebolt: createFireballTexture(true),
    fireball: createFireballTexture(),
  };
}
/** 旧版小头像 40x40，索引 0-15，4 列 4 行（仅小图标 / 场景特殊头像回退） */
export function drawPortrait(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  index: number,
  x: number,
  y: number,
  size = 40,
): void {
  const col = index % 4;
  const row = Math.floor(index / 4);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, col * 40, row * 40, 40, 40, x, y, size, size);
}
/** 按对话头像索引取高清头像；特殊剧情索引（旧卷轴/行商等）返回 null 走旧表回退 */
export function portraitHdImage(a: Assets, index: number): HTMLImageElement | null {
  const id = PORTRAIT_ID_BY_INDEX[index];
  return id ? (a.portraitsHd[id] ?? null) : null;
}
/** 高清对话头像：512 源图缩放显示，开启高质量平滑避免 nearest 丢笔画；不改动全局画布设置 */
export function drawHdPortrait(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  size: number,
): void {
  const prevSmooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    img,
    0,
    0,
    img.naturalWidth || PORTRAIT_HD_SIZE,
    img.naturalHeight || PORTRAIT_HD_SIZE,
    x,
    y,
    size,
    size,
  );
  ctx.imageSmoothingEnabled = prevSmooth;
}
/** 图标 16×16，8 列 3 行。scale 控制显示倍率 */
export function drawIcon(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  index: number,
  x: number,
  y: number,
  scale = 1,
): void {
  const col = index % 8;
  const row = Math.floor(index / 8);
  const s = 16 * scale;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, col * 16, row * 16, 16, 16, Math.round(x), Math.round(y), s, s);
}
