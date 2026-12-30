import type { MonsterKind, FieldBoss } from '../characters/actors';
import { freezeData } from '../schemas/catalog';

// Coordinates in pixels relative to the feet, before airborne height. The
// collision parts never depend on sprite frames, art scale or camera zoom.
type Part = Readonly<{
  part: 'body' | 'head';
  height: number;
  radius: number;
  forward?: number;
  side?: number;
}>;
type Profile = readonly [Part, ...Part[]];
const profiles = freezeData({
  upright: [
    { part: 'head', height: 19, radius: 6 },
    { part: 'body', height: 8, radius: 7 },
  ],
  slime: [{ part: 'body', height: 9, radius: 10 }],
  goblin_king: [
    { part: 'head', height: 33, radius: 11 },
    { part: 'body', height: 13, radius: 14 },
  ],
  forest_wolf: [
    { part: 'head', forward: 7, height: 14, radius: 5 },
    { part: 'body', forward: -2, height: 8, radius: 7 },
  ],
  wolf_king: [
    { part: 'head', forward: 10, height: 20, radius: 8 },
    { part: 'body', forward: -3, height: 11, radius: 10 },
  ],
  reed_serpent: [
    { part: 'head', forward: 7, height: 14, radius: 4 },
    { part: 'body', height: 7, radius: 6 },
    { part: 'body', forward: -7, height: 4, radius: 4 },
  ],
  cave_bat: [
    { part: 'head', forward: 3, height: 19, radius: 4 },
    { part: 'body', height: 16, radius: 5 },
    { part: 'body', side: 7, height: 17, radius: 3 },
    { part: 'body', side: -7, height: 17, radius: 3 },
  ],
  marsh_crab: [{ part: 'body', height: 6, radius: 8 }],
  slime_king: [{ part: 'body', height: 13, radius: 15 }],
  stone_guardian: [
    { part: 'head', height: 27, radius: 8 },
    { part: 'body', height: 11, radius: 12 },
  ],
} satisfies Partial<Record<MonsterKind | FieldBoss | 'upright' | 'wolf_king', Profile>>);

export function hitProfile({
  kind,
  wolfKing,
  fieldBoss,
}: Readonly<{ kind: string; wolfKing?: boolean; fieldBoss?: string }>): Profile {
  if (wolfKing) return profiles.wolf_king;
  if (fieldBoss && Object.hasOwn(profiles, fieldBoss)) return profiles[fieldBoss as keyof typeof profiles];
  return Object.hasOwn(profiles, kind) ? profiles[kind as keyof typeof profiles] : profiles.upright;
}
