import { isCreatureId, type CreatureId } from '../../data';
import type { CreatureRig, CreatureSkin } from '../atlases/creature-model';
import registry from '../atlases/creatures.json';

// Symbol keeps Object.values(sprites) compatible with atlas-only consumers.
const skins = Symbol('creatures');
export type CreatureSheets = { readonly [skins]?: Readonly<Partial<Record<CreatureId, CreatureSkin>>> };
export function creatureSkin(sheets: CreatureSheets, kind: CreatureId) {
  return sheets[skins]?.[kind];
}

function freezeRig(value: unknown) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return;
  for (const child of Object.values(value)) freezeRig(child);
  Object.freeze(value);
}

export async function loadCreatureSheets(
  base: string,
  optional: (path: string) => Promise<HTMLImageElement | null>,
  only?: CreatureId,
): Promise<CreatureSheets> {
  const library: Partial<Record<CreatureId, CreatureSkin>> = {};
  await Promise.all(
    Object.entries(registry).map(async ([kind, entry]) => {
      if (!isCreatureId(kind) || (only !== undefined && only !== kind)) return;
      const pack = await fetch(base + 'chapter-one/' + kind + '.json')
        .then(r => r.ok ? r.json() : null).catch(() => null) as
        {file:string;hash:string;rig:CreatureRig} | null;
      if (!pack?.rig || pack.file !== entry.file || pack.hash !== entry.hash) return;
      const image = await optional(base + 'monsters/rigs/' + entry.file);
      if (!image || !(image.naturalWidth > 0 && image.naturalHeight > 0)) return;
      const rig = pack.rig;
      for(const clip of rig.clips){
        const byBone:Record<string,typeof clip.keys[number][]>=Object.create(null);
        for(const key of clip.keys)(byBone[key.bone]??=[]).push(key);
        Object.defineProperty(clip,'byBone',{value:Object.freeze(Object.fromEntries(
          Object.entries(byBone).map(([id,keys])=>[id,Object.freeze(keys)])))});
      }
      if (
        Object.values(rig.parts).some(
          (p) => p.x + p.width > image.naturalWidth || p.y + p.height > image.naturalHeight,
        )
      )
        return;
      freezeRig(rig);
      library[kind] = Object.freeze({ kind, rig, image });
    }),
  );
  return { [skins]: Object.freeze(library) };
}

/** Registered game skins, independent of the images currently in memory. */
export const creatureIds: readonly CreatureId[] = Object.freeze(Object.keys(registry).filter(isCreatureId));
