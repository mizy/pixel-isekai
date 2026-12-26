import { DEFAULT_OUTFIT_ID, isOutfitId, type OutfitId } from '../data';
export function resolveOutfit(id: unknown, ownsAdventurer: boolean): OutfitId {
  if (id === 'starlight' || (id === 'adventurer' && !ownsAdventurer)) return DEFAULT_OUTFIT_ID;
  return isOutfitId(id) ? id : DEFAULT_OUTFIT_ID;
}
