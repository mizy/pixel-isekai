import { companionKit, type CompanionProfile } from '../../characters';
import { isWeaponId } from '../../data';
import type { EntityFrame, EntityChange } from '../../world';

// Simulation only. One transaction changes the instance owner and the recipient's build.
export function planCompanionGift(
  frame: EntityFrame,
  from: string,
  to: string,
  itemId: string,
  profile: CompanionProfile,
) {
  const actor = frame.get(to),
    giver = frame.get(from),
    item = frame.get(itemId);
  if (
    !actor ||
    !giver ||
    from === to ||
    !item ||
    item.links?.owner !== from ||
    !isWeaponId(item.traits.weapon) ||
    !actor.traits.companion ||
    actor.traits.inCombat ||
    giver.traits.inCombat ||
    item.traits.locked ||
    item.traits.reserved ||
    actor.traits.refuses ||
    frame.rows.some((e) => Object.values(e.links ?? {}).includes(itemId))
  )
    return;
  const inventory = frame.rows.filter((e) => e.links?.owner === to);
  if (inventory.length >= Number(actor.traits.capacity ?? Infinity)) return;
  const owned = [...inventory, item].flatMap((e) =>
    isWeaponId(e.traits.weapon) ? [{ id: e.id, weapon: e.traits.weapon }] : [],
  );
  const choice = companionKit(profile, owned, actor.links?.equipped);
  const edits: EntityChange[] = [
    Object.freeze({
      id: itemId,
      links: Object.freeze({ owner: to }),
      position: Object.freeze({ space: actor.space, x: actor.x, y: actor.y }),
    }),
    Object.freeze({
      id: to,
      links: Object.freeze({ equipped: choice.selected?.id ?? null }),
      traits: Object.freeze({
        skill1: choice.skills[0] ?? null,
        skill2: choice.skills[1] ?? null,
        skill3: choice.skills[2] ?? null,
      }),
    }),
  ];
  return Object.freeze({ choice, edits: Object.freeze(edits) });
}
