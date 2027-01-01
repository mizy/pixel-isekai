import type { HeroSkin } from './hero-parts';
import identities from './resident-identities.json';

// Cells are serialized by editable projects. Reordering the list must not remap them.
export const residentLooks = Object.freeze(identities.map((row) => Object.freeze(row)));
export function residentLook(id: string) {
  return residentLooks.find((row) => row.actorId === id);
}

export function bindResidentLibrary(base: HeroSkin | undefined) {
  const skins: (HeroSkin | undefined)[] = [];
  if (base) for (const { cell } of residentLooks) skins[cell] = base;
  return skins;
}
