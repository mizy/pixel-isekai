import type { ActorRecipe, AssemblySlot } from '../../assets';
import type { SkinLayer } from './humanoid';

function region(name: string) {
  if (/^(head|nod|hair|hat|back|hairBack)$/.test(name)) return 'head';
  if (/^skirt/.test(name)) return 'skirt';
  if (/^(sole|bent)$/.test(name)) return 'nearLeg';
  if (name === 'pants') return 'pants';
  const side = name.match(/^(near|far)/)?.[0];
  if (!side) return name === 'fist' ? 'nearHand' : 'body';
  if (/Arm$/.test(name)) return side + 'Arm';
  if (/Hand|Forearm|Sleeve|palm/.test(name)) return side + 'Hand';
  return side + 'Leg';
}

// Use authored order for calibrated pieces, retaining the shared chain for a
// cropped sock/boot pair and the same insertion point for every replacement.
export function composeLayers(
  parts: SkinLayer[],
  track: readonly SkinLayer[] | undefined,
  expected: ActorRecipe['slots'] | undefined,
  slots: ActorRecipe['slots'],
  tail: boolean,
  native: boolean,
  anatomy: ActorRecipe['anatomy'],
  mapRegion = (key: string) => key,
) {
  const segmented = !native && track?.some((l) => l.name === 'pelvis') && track.some((l) => l.name === 'torso');
  const empty = (slot: AssemblySlot) => !slots[slot] || slots[slot] === 'none';
  // A fitted face and boots can stay equipped while removing both outer garments.
  const equipped =
    native || (segmented && !empty('face') && !empty('shoes')) || [slots.coat, slots.skirt, slots.socks, slots.shoes].filter((v) => v && v !== 'none').length > 1;
  const same = (key: AssemblySlot) => equipped && (expected?.[key] ?? 'none') === (slots[key] ?? 'none');
  const legs = same('socks') && same('shoes') && !anatomy?.legs;
  const undressed = segmented && equipped && !anatomy?.torso && empty('coat');
  const coat = same('coat') || undressed;
  const head = same('face') && same('hair') && same('hat');
  const skirt = same('skirt') && !!expected?.skirt;
  if (!track || !expected || (!native && !coat && !skirt && !head && !legs)) {
    if (tail) {
      const i = parts.findIndex((l) => l.name === 'hairBack');
      if (i > 0) parts.unshift(...parts.splice(i, 1));
    }
    return parts;
  }
  const keep = (key: string) => {
    if (key === 'head') return head;
    if (key === 'skirt') return skirt;
    if (key === 'pants' || key.endsWith('Leg')) return legs;
    return coat && !(key === 'body' ? anatomy?.torso : anatomy?.arms);
  };
  const out: SkinLayer[] = [],
    used = new Set<string>();
  const pivot = track.find((l) => l.name === 'head');
  const groups = new Map<string, SkinLayer[]>();
  for (const layer of parts) {
    const key = mapRegion(region(layer.name));
    if (key === 'skirt' && segmented && legs && coat && empty('skirt')) continue;
    if (keep(key)) continue;
    const placed =
      key === 'head' && pivot && !native && coat
        ? { ...layer, x: pivot.x, y: pivot.y, rotation: pivot.rotation }
        : layer;
    if (tail && layer.name === 'hairBack') {
      out.push(placed);
      continue;
    }
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(placed);
  }
  function insert(key: string) {
    if (used.has(key)) return;
    used.add(key);
    out.push(...(groups.get(key) ?? []));
  }
  for (const layer of track) {
    if (layer.name.endsWith('-blade')) continue;
    if (undressed && layer.name === 'body') continue;
    if (undressed && !anatomy?.arms && layer.name.endsWith('Sleeve')) continue;
    const key = region(layer.name);
    if (keep(key)) out.push(undressed && layer.name === 'torso' ? { ...layer, name: 'body' } : layer);
    else if (layer.name !== 'back' && (key !== 'body' || layer.name === 'body')) insert(key);
    if (
      layer.name === 'body' &&
      slots.skirt &&
      slots.skirt !== 'none' &&
      !track.some((l) => l.name.startsWith('skirt'))
    )
      insert('skirt');
  }
  return out;
}
