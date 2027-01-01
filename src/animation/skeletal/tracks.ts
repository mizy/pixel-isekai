import type { RigBone, RigKey, RigMotion, RigTransform, RigView } from '../../assets';
import type { Dir } from '../../data';

// Find neighbors without sorting or mutating the editor's key order.
export function sampleRigKey(clip: Pick<RigMotion,'keys'|'frames'|'loop'> & {readonly byBone?:Readonly<Record<string,readonly RigKey[]>>}, boneId: string, frame: number, view?: RigKey['view']): RigTransform {
  if (!Number.isFinite(frame)) throw RangeError('frame 需要有限数值');
  const { frames, loop } = clip;
  const time = loop ? ((frame % frames) + frames) % frames : frame;
  let first: RigKey | undefined,
    last: RigKey | undefined,
    before: RigKey | undefined,
    after: RigKey | undefined;
  for (const key of clip.byBone ? clip.byBone[boneId]??[] : clip.keys) {
    if (key.bone !== boneId || key.view !== view) continue;
    if (!first || key.frame < first.frame) first = key;
    if (!last || key.frame > last.frame) last = key;
    if (key.frame <= time && (!before || key.frame > before.frame)) before = key;
    if (key.frame >= time && (!after || key.frame < after.frame)) after = key;
  }
  if (!first || !last) return { x: 0, y: 0, angle: 0 };
  const a = before ?? (loop ? last : first);
  const b = after ?? (loop ? first : last);
  const start = a.frame - (loop && !before ? frames : 0);
  const end = b.frame + (loop && !after ? frames : 0);
  const t = a === b ? 0 : (time - start) / (end - start);
  const mix = (field: keyof RigTransform) => a[field] * (1 - t) + b[field] * t;
  return { x: mix('x'), y: mix('y'), angle: mix('angle') };
}

// The exporter stores three rows. Left uses the side row and mirrors only once.
export function rigView(dir: Dir): RigView {
  return dir === 'left' ? 'right' : dir;
}

export function rigBinding<T>(bone: RigBone<T>, dir: Dir): RigBone<T> {
  const local = bone.views?.[rigView(dir)];
  if (!local) return bone;
  const result = { ...bone, ...local };
  for (const k of ['x', 'y', 'angle', 'pivotX', 'pivotY'] as const) result[k] = bone[k] + (local[k] ?? 0);
  return result;
}

// Native order follows each sampled motion, including hand occlusion at windup.
// Attachments travel with their slot. A grip covers its handle. Other children
// follow the parent, e.g. a feather on a hat. Explicit planes remain stable.
export function rigDrawOrder(
  layers: readonly { name: string }[],
  solved: ReadonlyMap<string, { definition: RigBone<unknown> }>,
) {
  const native = new Set(layers.map((layer) => layer.name));
  const attached = new Map<string | null, string[]>();
  for (const { definition: b } of solved.values()) {
    if (native.has(b.id)) continue;
    if (!attached.has(b.parent)) attached.set(b.parent, []);
    attached.get(b.parent)!.push(b.id);
  }
  const planes: Record<'back' | 'auto' | 'front', string[]> = { back: [], auto: [], front: [] };
  function slot(id: string) {
    const b = solved.get(id)!.definition;
    const children = attached.get(id) ?? [];
    const grip = id === 'near-glove' || id === 'far-glove';
    if (grip) children.forEach(slot);
    if (native.has(id) || b.image) planes[b.order ?? 'auto'].push(id);
    if (!grip) children.forEach(slot);
  }
  slot('root');
  native.forEach(slot);
  return [...planes.back, ...planes.auto, ...planes.front];
}
