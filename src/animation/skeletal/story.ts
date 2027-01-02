import { residentLook, type ActorSheets, type ChapterArt } from '../../assets';
import { actorFaceSurface } from '../frames/actor-expression';
import type { FramePose } from '../transitions/action';
import { sampleActorRig } from '../frames/directions';
import type { SkinLayer } from './humanoid';

type Raw = NonNullable<ReturnType<ChapterArt['motion']>>;
export type StoryFrame = Pick<Raw, 'cuts' | 'frame' | 'image'> & {
  faces?: Readonly<Record<number,HTMLCanvasElement>>;
  sources?: Readonly<Record<number, HTMLImageElement>>;
};
const dirs = Object.freeze(['right', 'se', 'down', 'sw', 'left', 'nw', 'up', 'ne']);
type Joint = { x: number; y: number; angle: number; alpha: number };

function standing(sheets: ActorSheets, cell: number, view: string, expression?: FramePose['expression']) {
  const index = dirs.indexOf(view);
  const dir = index === 2 ? 'down' : index === 6 ? 'up' : index >= 3 && index <= 5 ? 'left' : 'right';
  const pose = { expression,dir, aimAngle: (index * Math.PI) / 4, moving: false, phase: 0, stride: 0, time: 0 } as const;
  return sampleActorRig(sheets, cell, pose, { x: 0, y: 0 }, 2.35);
}

// Project pivots and prop transforms use foot-relative pixels. Resolve every visible
// body layer from the same pose as the map, retaining the authored painter order.
export function assembleStory(
  sheets: ActorSheets | undefined,
  take: Raw | undefined,
  expression?: FramePose['expression'],
): StoryFrame | undefined {
  if (!take?.joints || !take.actor) return take;
  if (!sheets?.assembly) return;
  const { view, joints } = take;
  const cell = residentLook(take.actor === 'traveler_forest' ? 'ranger' : take.actor)?.cell;
  if (cell === undefined) return;
  const sample=standing(sheets,cell,view,expression);
  const layers = sample?.live?.layers ?? [];
  let faces: Record<number,HTMLCanvasElement> | undefined;
  if (!layers.length) return;
  const anchors = new Map<string, Joint>();
  for (const [i, a, b, c, d, u, v, alpha] of take.frame) {
    const bone = joints[i];
    if (!bone) continue;
    const [name, x, y] = bone;
    anchors.set(name, { x: u + a * x + c * y, y: v + b * x + d * y, angle: Math.atan2(b, a), alpha });
  }
  const head = anchors.get('head') ?? anchors.get('headTurn1') ?? anchors.get('headTurn2');
  const waist = anchors.get('torso');
  if (!head || !waist) return;
  const cuts = take.cuts.slice(),
    frame: number[][] = [],
    sources: Record<number, HTMLImageElement> = {};
  const seatedDesk = anchors.has('leftLeg');
  const hip = seatedDesk ? { ...waist, x: waist.x + 7, y: waist.y + 18 } : waist;
  const center = layers.find((l) => l.name === 'body');
  const rootFor = (side: string) =>
    layers.find((l) => [side, side + 'Thigh', side + 'Trouser'].includes(l.name));
  const legY = rootFor('near')?.y ?? -25;
  const neck = layers.find((l) => l.name === 'head');
  if (!center || !neck) return;
  function stamp(
    layer: SkinLayer,
    j: Joint,
    ox = 0,
    oy = 0,
    angle = j.angle,
    sy = layer.scaleY,
    lo = 0,
    hi = layer.part.height,
  ) {
    if (!layer.source || hi <= lo) return;
    const { x, y, width, pivotX, pivotY } = layer.part;
    const idx = cuts.push([x, y + lo, width, hi - lo]) - 1;
    sources[idx] = layer.source;
    const cos = Math.cos(angle),
      sin = Math.sin(angle);
    const a = cos * layer.scaleX,
      b = sin * layer.scaleX,
      c = -sin * sy,
      d = cos * sy;
    const dx = ox - pivotX * layer.scaleX,
      dy = oy + (lo - pivotY) * sy;
    frame.push([
      idx,
      a,
      b,
      c,
      d,
      j.x + dx * cos - dy * sin,
      j.y + dx * sin + dy * cos,
      layer.alpha * j.alpha,
    ]);
  }
  const armX = (side: string) => layers.find((l) => l.name === side + 'Arm')?.x ?? 0;
  const armSpan = (anchors.get('nearUpper')?.x ?? 0) - (anchors.get('farUpper')?.x ?? 0);
  const reverseArms = (armX('near') - armX('far')) * armSpan < 0;
  // A segmented arm inherits its shoulder from the dressed torso. Match the
  // authored elbow without assuming the sleeve was painted perfectly vertical.
  function armSocket(elbow: Joint, arm: SkinLayer, lower: SkinLayer) {
    const dx = arm.x - center!.x, dy = arm.y - neck!.y - 1;
    const c = Math.cos(waist!.angle), s = Math.sin(waist!.angle);
    const x = head!.x + c * dx - s * dy, y = head!.y + s * dx + c * dy;
    const length = Math.hypot(elbow.x - x, elbow.y - y);
    const ux = lower.x - arm.x, uy = lower.y - arm.y;
    const stretch = Math.max(0.25, length / Math.max(0.01, Math.hypot(ux, uy)));
    const angle = Math.atan2(x - elbow.x, elbow.y - y) - Math.atan2(-ux, uy * stretch);
    return { x, y, angle, stretch };
  }
  function leg(side: string, segment: string, j: Joint) {
    const root = anchors.get(side + 'Thigh') ?? j;
    const shin = anchors.get(side + 'Boot') ?? anchors.get(side + 'Shin'),
      foot = anchors.get(side + 'Foot');
    const length = shin ? Math.hypot(root.x - shin.x, root.y - shin.y) : 0;
    const start =
      segment === 'Foot'
        ? length + (shin ? Math.hypot(j.x - shin.x, j.y - shin.y) : 0)
        : segment === 'Thigh'
          ? 0
          : length;
    const end =
      segment === 'Thigh' && shin
        ? length
        : segment === 'Shin' && foot
          ? start + Math.hypot(j.x - foot.x, j.y - foot.y)
          : Infinity;
    for (const l of layers.filter((l) =>
      ['', 'Thigh', 'Shorts', 'Trouser', 'Shin', 'Cuff', 'Calf', 'Shoe-shaft', 'Shoe', 'Boot', 'BootShoe'].some(
        (s) => l.name === side + s,
      ),
    )) {
      const y = l.y - (rootFor(side)?.y ?? l.y);
      const at = (dy: number) => l.part.pivotY + (dy - y) / l.scaleY;
      stamp(
        l,
        j,
        0,
        y - start,
        j.angle,
        l.scaleY,
        start ? Math.max(0, at(start - 0.45)) : 0,
        Math.min(l.part.height, at(end + 0.45)),
      );
    }
  }
  // When a foreground surface separates sleeves from hands, carry the
  // articulated sleeves over that surface, still behind held objects.
  const upperIndex = take.frame.findIndex(([i]) => joints[i]?.[0] === 'nearUpper');
  const handIndex = take.frame.findIndex(([i]) => joints[i]?.[0] === 'farGlove');
  const surface = upperIndex >= 0 && handIndex > upperIndex + 1 &&
    layers.some((l) => l.name === 'nearForearm') && !joints[take.frame[upperIndex + 1][0]]
    ? take.frame[upperIndex + 1] : undefined;
  const sleeves: number[][] = [];
  for (const row of take.frame) {
    const bone = joints[row[0]];
    if (!bone) {
      frame.push(row);
      if (row === surface) frame.push(...sleeves);
      continue;
    }
    const name = bone[0],
      j = anchors.get(name)!;
    if (name.startsWith('head')) {
      const active = name==='head'?sample:standing(sheets,cell,dirs[(dirs.indexOf(view)+(name==='headTurn1'?1:2))%8],expression);
      const turned=active?.live?.layers??layers;
      const pivot = turned.find((l) => l.name === 'head') ?? neck;
      for(const l of turned){
        if(!['head','hat','hair','hairBack'].includes(l.name))continue;
        const index=cuts.length;
        stamp(l,j,l.x-pivot.x,l.y-pivot.y);
        if(active?.expression && l.name==='head' && cuts.length>index){
          const canvas=actorFaceSurface(active,l);
          if(canvas)(faces??={})[index]=canvas;
        }
      }
    } else if (name === 'torso') {
      for (const l of layers) {
        if (['neck', 'torso', 'body'].includes(l.name)) stamp(l, head, l.x - center.x, l.y - neck.y - 1, j.angle);
        if (l.name.startsWith('skirt') || l.name === 'scarf' || l.name === 'pelvis') stamp(l, hip, l.x - center.x, l.y - legY + 2);
      }
    } else if (name === 'leftLeg' || name === 'rightLeg') {
      leg(name === 'leftLeg' ? 'far' : 'near', 'Thigh', { ...j, x: j.x + 4, y: j.y - 5 });
    } else if (/^(near|far)/.test(name)) {
      const side = name.startsWith('near') ? 'near' : 'far',
        part = name.slice(side.length);
      if (part === 'Upper' || part === 'Glove') {
        const upper = part === 'Upper';
        const elbow = anchors.get(side + 'Glove');
        const limb = reverseArms ? (side === 'near' ? 'far' : 'near') : side;
        const arm = layers.find((l) => l.name === limb + 'Arm');
        const lower = layers.find((l) => l.name === limb + 'Forearm');
        const socket = upper && elbow && arm && lower && arm.source === lower.source
          ? armSocket(elbow, arm, lower) : undefined;
        const angle = socket?.angle ?? (upper && elbow ? Math.atan2(j.x - elbow.x, elbow.y - j.y) : j.angle);
        const pieces = upper ? ['Arm', 'Sleeve'] : ['Forearm', 'Hand', '-palm'];
        const group = layers.filter((l) => pieces.some((s) => l.name === limb + s));
        const pivot = upper ? arm ?? group[0] : lower ?? group.find((l) => l.name === limb + 'Hand') ?? group[0];
        const start = frame.length;
        for (const l of group) {
          const joint = socket ? { ...j, x: socket.x, y: socket.y } : j;
          stamp(l, joint, l.x - pivot.x, l.y - pivot.y, angle, l.scaleY * (socket?.stretch ?? 1));
        }
        if (socket && surface && (side === 'near' || view === 'down'))
          sleeves.push(...frame.splice(start));
      } else leg(side, part, j);
    }
  }
  return { image: take.image, frame, cuts, sources, faces };
}
