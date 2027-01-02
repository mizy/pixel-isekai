import { dotFrames } from '../../assets';
import { TILE, type InteriorId } from '../../data';
import type { WorldSprite } from '../../graphics';
import type { SceneSnapshot } from './snapshot';

type Key = keyof typeof dotFrames;
type Placement = readonly [Key, number, number, number];
// Positions are in map tiles. Keep the middle of roads, doorways and quest targets clear.
const outskirts: readonly Placement[] = Object.freeze<Placement[]>([
  ['at-cloth-display-rack', 152, 147, 31],
  ['at-hand-loom', 153.8, 147, 30],
  ['at-leather-tool-chest', 175, 152, 21],
  ['at-tailor-mannequin', 155.6, 147, 28],
  ['craft-weaver-loom', 199, 146, 31],
  ['craft-merchant-scale-counter', 201, 146, 30],
  ['craft-ceramic-workbench', 203, 146, 31],
  ['craft-reagent-cabinet', 141, 182, 30],
  ['fl-moss-monument', 73, 72, 35],
  ['fl-broken-arch', 80, 67, 48],
  ['fl-hollow-stump', 269, 198, 25],
  ['fl-crystal-outcrop', 310, 149, 30],
  ['mw-ore-minecart', 178, 152, 28],
  ['mw-ore-washing-trough', 180, 152, 32],
  ['mw-wooden-crank-winch', 310, 154, 33],
  ['mw-ore-sorting-sieve', 312, 154, 28],
  ['rs-split-rail-fence', 196, 145, 33],
  ['rs-moss-stone-wall', 75, 67, 32],
  ['rs-plank-footbridge', 118, 162, 48],
  ['rs-bell-shrine', 133, 160, 32],
  ['tg-carved-fountain', 166, 156, 38],
  ['tg-floral-planter', 152.5, 163, 20],
  ['tg-brass-sundial', 159.5, 160.5, 22],
  ['tg-songbird-post', 158, 166, 24],
  ['ts-stone-stairs', 77, 66, 30],
  ['ts-iron-garden-gate', 141, 184, 34],
  ['ts-mill-waterwheel', 207, 149, 39],
  ['vs-herb-rack', 142, 184, 26],
  ['vs-supply-cart', 194, 151, 31],
  ['vs-prayer-stone', 146, 180, 24],
  ['vs-apple-baskets', 196, 151, 19],
  ['we-redcap-cluster', 269, 201, 18],
  ['we-moonbell-flowers', 143, 184, 16],
  ['we-cattail-reeds', 186, 67, 21],
  ['we-moss-fallen-log', 273, 203, 29],
  ['cart-ore', 312, 152, 33],
  ['cart-wood', 272, 198, 31],
  ['cart-crystal', 313, 149, 31],
  ['cart-empty', 205, 146, 31],
  ['shelter-back', 128, 160, 48],
  ['shelter-front', 128, 160, 48],
  ['gate-open', 155, 184, 42],
  ['gate-closed', 145, 184, 34],
]);
const vault: readonly Placement[] = Object.freeze<Placement[]>([
  ['df-ritual-brazier', 3.5, 4, 25],
  ['df-jade-chest', 10.5, 7, 22],
  ['df-rune-pillar', 14.5, 4, 30],
  ['df-floor-lever', 21.5, 13, 19],
]);
const animated = Object.freeze<Key[]>([
  'tg-carved-fountain',
  'df-ritual-brazier',
  'mw-ore-washing-trough',
  'we-cattail-reeds',
  'we-moonbell-flowers',
]);
export function appendDecorations(
  sprites: WorldSprite[],
  source: HTMLImageElement | null | undefined,
  scene: SceneSnapshot,
  low = false,
) {
  if (!source || !(scene.sceneId === 'world' || scene.sceneId === 'dungeon')) return;
  const { camera, viewport } = scene;
  for (const [id, tx, ty, side] of scene.sceneId === 'world' ? outskirts : vault) {
    const x = tx * TILE,
      y = ty * TILE;
    if (
      x < camera.x - side ||
      x > camera.x + viewport.width + side ||
      y < camera.y - side ||
      y > camera.y + viewport.height + side
    )
      continue;
    const key = animated.includes(id) && !low ? ((id + '-' + (Math.floor(scene.time * 6) % 12)) as Key) : id;
    const {
      frame: [u, v, width, height],
      anchor: [ax, ay],
    } = dotFrames[key];
    const scale = side / 64;
    sprites.push({
      id: 'decor:' + id,
      texture: { source, frame: { x: u, y: v, width, height } },
      x,
      y,
      width: side,
      height: (side * height) / width,
      anchorX: ax / (key === id ? 64 : width / 2),
      anchorY: ay / (key === id ? 64 : height / 2),
      sortY: y - (id === 'shelter-back' ? scale * 18 : 0),
    });
  }
}
// Existing room painter sorts these with furnishings and actors. Coordinates use room pixels.
const rooms: Partial<Record<InteriorId, readonly Placement[]>> = Object.freeze({
  'moon-deer-tavern': [
    ['tp-bread-honey', 59, 138, 18],
    ['tp-tea-service', 57, 189, 17],
    ['wh-herb-garland', 130, 49, 31],
  ],
  'morningstar-guild': [
    ['tp-scribe-kit', 114, 201, 17],
    ['wh-guild-notice', 252, 58, 36],
  ],
  'star-tower': [
    ['tp-potion-rack', 248, 174, 21],
    ['wh-scribe-scroll', 196, 52, 32],
  ],
  'morningstar-smithy': [['wh-brass-lantern', 208, 55, 30]],
});
export function roomObjects(source: HTMLImageElement | null | undefined, id: InteriorId) {
  if (!source) return [];
  return (rooms[id] ?? []).map(([key, x, y, side]) => ({
    x,
    y: y + (key.startsWith('tp-') ? 11 : 0),
    paint(ctx: CanvasRenderingContext2D) {
      const {
        frame: [u, v, w, h],
        anchor: [ax, ay],
      } = dotFrames[key];
      ctx.drawImage(source, u, v, w, h, x - (side * ax) / 64, y - (side * ay) / 64, side, side);
    },
  }));
}
