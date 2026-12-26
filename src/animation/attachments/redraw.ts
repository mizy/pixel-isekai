import { ACTOR_ATLAS } from '../../data';

// 局部替换仅用于有独立遮罩的分层源稿。整张动作图集无此元数据，保持原像素。
type Rect = Readonly<{ x: number; y: number; width: number; height: number }>;
type EditablePart = 'nearArm' | 'farArm' | 'legs' | 'hem';

export type RedrawDefinition = Readonly<{
  frameId: string;
  protectedHead: Rect;
  masks: Readonly<Partial<Record<EditablePart, Rect>>>;
}>;

export type LocalReplacement = Readonly<{
  frameId: string;
  part: EditablePart;
  region: Rect;
  sourceId: string;
}>;

function valid(rect: Rect | undefined): rect is Rect {
  return !!rect && [rect.x, rect.y, rect.width, rect.height].every(Number.isInteger)
    && rect.x >= 0 && rect.y >= 0 && rect.width > 0 && rect.height > 0
    && rect.x + rect.width <= ACTOR_ATLAS.cell && rect.y + rect.height <= ACTOR_ATLAS.cell;
}

export function resolveReplacement(
  definition: RedrawDefinition | undefined,
  patch: LocalReplacement | undefined,
  available: (sourceId: string) => boolean,
): LocalReplacement | null {
  if (!definition || !patch || !definition.frameId || patch.frameId !== definition.frameId) return null;
  const { protectedHead: head, masks } = definition;
  if (!['nearArm', 'farArm', 'legs', 'hem'].includes(patch.part)) return null;
  const mask = masks?.[patch.part];
  const r = patch.region;
  if (!valid(head) || !valid(mask) || !valid(r)) return null;
  if (r.x < mask.x || r.y < mask.y || r.x + r.width > mask.x + mask.width
    || r.y + r.height > mask.y + mask.height) return null;
  if (r.x < head.x + head.width && head.x < r.x + r.width
    && r.y < head.y + head.height && head.y < r.y + r.height) return null;
  if (!patch.sourceId || !available(patch.sourceId)) return null;
  return Object.freeze({ ...patch, region: Object.freeze({ ...r }) });
}
