import { wildKind, type WildKind } from '../../data';
import type { CreatureRig, CreatureSkin } from '../atlases/creature-model';
import registry from '../atlases/creatures.json';

// Symbol keeps Object.values(sprites) compatible with atlas-only consumers.
const skins = Symbol('creatures');
export type CreatureSheets = { readonly [skins]?: Readonly<Partial<Record<WildKind, CreatureSkin>>> };
export function creatureSkin(sheets: CreatureSheets, kind: WildKind) {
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
): Promise<CreatureSheets> {
  const library: Partial<Record<WildKind, CreatureSkin>> = {};
  await Promise.all(
    Object.entries(registry).map(async ([kind, entry]) => {
      if (!wildKind(kind)) return;
      const image = await optional(base + 'monsters/rigs/' + entry.file);
      if (!image || !(image.naturalWidth > 0 && image.naturalHeight > 0)) return;
      const rig = entry.rig as CreatureRig;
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
