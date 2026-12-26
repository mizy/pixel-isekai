import mira from './resident2.json';
import roland from './resident3.json';
import geln from './resident4.json';
import luna from './resident5.json';
import rosa from './resident6.json';
import aila from './resident7.json';
import balo from './resident8.json';
import lily from './resident9.json';
import vera from './resident10.json';
import ranger from './resident11.json';
import tom from './resident12.json';
import pip from './resident13.json';
import nico from './resident14.json';
import bain from './resident15.json';
import { ACTOR_ATLAS as atlas, type Dir } from '../../data';

type Point = Readonly<{ x: number; y: number }>;
type Row = {
  actorId: string;
  action: string;
  frameId: string;
  index: number;
  dir: Exclude<Dir, 'left'>;
  durationMs: number;
  loop: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  foot: Point;
  nearHand: Point;
  farHand: Point;
  cast: Point;
};
export type ActorClipSource = Readonly<{
  cell: number;
  actorId: string;
  image: string;
  parts?: string;
  /** Only an opted-in, loaded idle clip may redirect a world NPC by spawn ID. */
  resident?: boolean;
  manifest: unknown;
  /** Pixels per authored pixel and actual sole row after fitting a named clip. */
  framing?: Readonly<{ scale: number; baseline: number }>;
}>;

// Register only reviewed pairs of atlas.png and imported attachments.json.
export const actorClips: readonly ActorClipSource[] = Object.freeze([
  ...[mira, roland, geln, luna, rosa, aila, balo, lily, vera, ranger, tom, pip, nico, bain].map((manifest, slot) => Object.freeze({
    cell: slot + 2,
    actorId: manifest[0].actorId,
    image: 'actors/residents/' + (slot + 2) + '.png',
    parts: 'actors/residents/' + (slot + 2) + '-parts.png',
    manifest,
  })),
]);

function point(p: Point) {
  if (!p || ![p.x, p.y].every((v) => Number.isInteger(v) && v >= 0 && v < atlas.cell))
    throw Error('Invalid frame attachment');
  return Object.freeze({ x: p.x, y: p.y });
}

function readClip(source: ActorClipSource, sheet: HTMLImageElement) {
  const rows: Row[] = Array.isArray(source.manifest) ? source.manifest : [];
  const columns = rows.length / 3;
  const cell = atlas.cell;
  const first = rows[0];
  if (
    !first ||
    !Number.isInteger(columns) ||
    columns > 64 ||
    sheet.naturalWidth !== columns * cell ||
    sheet.naturalHeight !== 3 * cell ||
    !Number.isSafeInteger(source.cell) ||
    source.cell < 0 ||
    typeof source.actorId !== 'string' ||
    !source.actorId ||
    (source.resident !== undefined && typeof source.resident !== 'boolean') ||
    (source.resident && (source.cell < atlas.castCells || first.action !== 'custom:idle')) ||
    typeof first.action !== 'string' ||
    (!['walk', 'idle', 'strike', 'jump', 'dash', 'cast'].includes(first.action) &&
      !/^custom:[\p{L}\p{N}_-]+$/u.test(first.action)) ||
    (first.action === 'walk' && columns !== 8) ||
    typeof first.loop !== 'boolean'
  )
    throw Error('Invalid actor clip');
  const framing = source.framing === undefined ? { scale: 1, baseline: atlas.foot } : source.framing;
  if (
    !framing ||
    !Number.isFinite(framing.scale) ||
    framing.scale <= 0 ||
    framing.scale > 1 ||
    !Number.isFinite(cell / framing.scale) ||
    !Number.isFinite(framing.baseline) ||
    framing.baseline < 0 ||
    framing.baseline > atlas.foot
  )
    throw Error('Invalid actor clip framing');
  const frames = rows.map((row, i) => {
    const index = i % columns;
    const dir = ['down', 'right', 'up'][Math.floor(i / columns)];
    if (
      row.actorId !== source.actorId ||
      row.action !== first.action ||
      row.dir !== dir ||
      row.index !== index ||
      row.frameId !== [source.actorId, dir, first.action, index].join('/') ||
      row.x !== index * cell ||
      row.y !== Math.floor(i / columns) * cell ||
      row.width !== cell ||
      row.height !== cell ||
      row.loop !== first.loop ||
      !Number.isSafeInteger(row.durationMs) ||
      row.durationMs < 1 ||
      row.durationMs !== rows[index].durationMs ||
      row.foot.x !== cell / 2 ||
      row.foot.y !== atlas.foot
    )
      throw Error('Invalid frame identity, timing or pivot');
    return Object.freeze({
      sheet,
      sx: row.x,
      sy: row.y,
      duration: row.durationMs,
      anchors: Object.freeze({
        nearHand: point(row.nearHand),
        farHand: point(row.farHand),
        cast: point(row.cast),
      }),
    });
  });
  const duration = frames.slice(0, columns).reduce((sum, frame) => sum + frame.duration, 0);
  const loop = first.loop;
  return Object.freeze({
    key: source.cell + '/' + first.action,
    resident: source.resident === true,
    framing: Object.freeze({ scale: framing.scale, baseline: framing.baseline }),
    sample(dir: Dir, phase: number | undefined, seconds: number) {
      const offset = (dir === 'down' ? 0 : dir === 'up' ? 2 : 1) * columns;
      let elapsed = phase === undefined ? Math.max(0, seconds) * 1000 : Math.max(0, phase) * duration;
      if (phase === undefined && loop) elapsed %= duration;
      for (let i = offset; i < offset + columns - 1; i++) {
        elapsed -= frames[i].duration;
        if (elapsed < 0) return frames[i];
      }
      return frames[offset + columns - 1];
    },
  });
}

export async function loadActorClips(
  sources: readonly ActorClipSource[],
  load: (image: string) => Promise<HTMLImageElement | null>,
) {
  const clips = new Map<string, ReturnType<typeof readClip>>();
  const owners = new Map<number, string>();
  const residents = new Map<string, number>();
  for (const source of sources) {
    const sheet = await load(source.image);
    if (!sheet) continue;
    const clip = readClip(source, sheet);
    if (clips.has(clip.key)) throw Error('Duplicate actor clip');
    const owner = owners.get(source.cell);
    if (owner !== undefined && owner !== source.actorId) throw Error('Conflicting actor cell');
    owners.set(source.cell, source.actorId);
    if (clip.resident) {
      if (residents.has(source.actorId)) throw Error('Duplicate resident ID');
      residents.set(source.actorId, source.cell);
    }
    clips.set(clip.key, clip);
  }
  return Object.freeze({
    owner: (cell: number) => owners.get(cell),
    residentCell: (id: string) => residents.get(id),
    find: (cell: number, action: string) => clips.get(cell + '/' + action),
  });
}
