import {residentLook} from './resident-looks';
import type { loadActorClips } from './clips';
import type { HumanoidSkin } from './hero-parts';
import type { ActorRigLibrary, ActorRigSource, BoundActorRig, RigBone } from './rig-model';
import { snapshotRigs } from './rig-validation';

function appendParts(base: HumanoidSkin, parts: HTMLImageElement, bones: readonly RigBone[]) {
  const { naturalWidth: width, naturalHeight: height } = parts;
  if (![width, height].every((size) => Number.isInteger(size) && size > 0 && size <= 4096))
    throw Error('Invalid actor rig PNG dimensions');
  const offset = base.sheet.height;
  if (offset + height > 4096 || base.sheet.width > 4096)
    throw Error('Combined actor rig sheet exceeds 4096 px');
  const shifted = bones.map((bone) => {
    const rect = bone.image;
    if (!rect) return bone;
    if (rect.x + rect.width > width || rect.y + rect.height > height)
      throw Error('Actor rig region outside PNG: ' + bone.id);
    return Object.freeze({ ...bone, image: Object.freeze({ ...rect, y: rect.y + offset }) });
  });

  const sheet = document.createElement('canvas');
  sheet.width = Math.max(base.sheet.width, width);
  sheet.height = offset + height;
  const context = sheet.getContext('2d');
  if (!context) throw Error('Cannot create actor rig sheet');
  context.drawImage(base.sheet, 0, 0);
  context.drawImage(parts, 0, offset);
  return { skin: Object.freeze({ ...base, sheet }), bones: Object.freeze(shifted) };
}

export async function loadActorRigs(
  sources: readonly ActorRigSource[],
  skins: readonly (HumanoidSkin | undefined)[],
  load: (path: string) => Promise<HTMLImageElement | null>,
  clips?: Pick<Awaited<ReturnType<typeof loadActorClips>>, 'residentCell' | 'owner'>,
): Promise<ActorRigLibrary> {
  const rigs = snapshotRigs(sources);
  for (const { cell, actorId } of rigs) {
    const owner = clips?.owner(cell);
    const resident = clips?.residentCell(actorId);
    if (owner !== undefined && owner !== actorId) throw Error('Conflicting actor cell');
    if (resident !== undefined && resident !== cell) throw Error('Conflicting resident ID');
  }

  const actors = new Map<number, BoundActorRig>();
  const residents = new Map<string, number>();
  for (const source of rigs) {
    const { actorId, cell, resident, weapon, image } = source;
    const look=residentLook(actorId);
    const base = look?.cell===cell && look.baseCell===source.baseCell ? skins[cell]??skins[source.baseCell] : skins[source.baseCell];
    if (!base) continue;
    const parts = image ? await load(image) : null;
    if (image && !parts) continue;
    const binding = parts ? appendParts(base, parts, source.bones) : { skin: base, bones: source.bones };
    const motions = new Map(source.clips.map((clip) => [clip.id, clip]));
    actors.set(
      cell,
      Object.freeze({
        actorId,
        cell,
        resident,
        weapon,
        ...binding,
        motion: (id: string) => motions.get(id),
      }),
    );
    if (resident) residents.set(actorId, cell);
  }
  return Object.freeze({
    find: (cell: number) => actors.get(cell),
    residentCell: (actorId: string) => residents.get(actorId),
  });
}
