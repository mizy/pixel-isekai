import { fittedLayers } from './standard';
import {
  assemblyBase,
  bodyProfile,
  equippedSlots,
  type AssemblyLibrary,
  type ActorRecipe,
  type AssemblySlot,
  type Piece,
} from '../../assets';
import type { articulateHumanoid, SkinLayer } from './humanoid';
import type { Point } from './pose';
import { oblique, sampleAction, type FramePose } from '../transitions/action';

function direction(p: FramePose) {
  return oblique(p.customClip ? { ...p, customClip: undefined } : p) ?? (p.dir === 'left' ? 'right' : p.dir);
}
function channel(p: FramePose) {
  const a = sampleAction(p);
  if (p.customClip) return { name: p.customClip.id, phase: 0, seconds: p.customClip.seconds };
  if (p.kick !== undefined) return { name: 'kick', phase: p.kick };
  if (a.action === 'strike')
    return { name: p.weapon ? 'cut' + (p.stage ?? 0) : 'attack', phase: ((p.strike ?? 0) + 1) / 2 };
  if (p.defense) return { name: p.defense.kind === 'guard' ? 'guard' : 'dash', phase: p.defense.progress };
  if (a.action === 'jump') return { name: 'jump', phase: a.jumpPhase };
  if (a.action === 'cast') return { name: 'cast', phase: a.cast };
  if (a.hurt > 0) return { name: 'hurt', phase: 1 - a.hurt };
  if (a.action === 'idle') return { name: 'idle', phase: 0, seconds: a.time };
  return { name: p.sprint ? 'run' : a.action, phase: a.phase };
}
function place(
  name: string,
  p: Piece,
  source: HTMLImageElement,
  x: number,
  y: number,
  rotation: number,
  sx: number,
  sy: number,
  alpha: number,
): SkinLayer {
  const [u, v, width, height] = p.uv,
    [dx, dy, w, h] = p.box;
  return {
    name,
    x,
    y,
    rotation,
    alpha,
    source: p.source ?? source,
    scaleX: (sx * w) / width,
    scaleY: (sy * h) / height,
    part: { x: u, y: v, width, height, pivotX: (-dx * width) / w, pivotY: (-dy * height) / h, u: 0, v: 0 },
  };
}
function crop(p: Piece, end: number) {
  const [x, y, w, h] = p.box,
    [u, v, width, height] = p.uv;
  const fraction = Math.min(1, Math.max(0, (end - y) / h));
  return { ...p, uv: [u, v, width, height * fraction], box: [x, y, w, h * fraction] };
}
// Body scale is relative to the feet. Head attachments scale together around the neck.
export function costumeLayers(...args: Parameters<typeof baseCostumeLayers>) {
  const proportions = args[1].proportions;
  if (!proportions) return baseCostumeLayers(...args);
  const layers = baseCostumeLayers(...args);
  const origin = args[3];
  const pivot = layers?.find(l => l.name === 'head');
  if (!layers || !pivot) return layers;
  const { scale, head } = proportions;
  return layers.map(l => {
    const factor = ['head', 'hat', 'hair', 'hairBack'].includes(l.name) ? head : 1;
    return {
      ...l,
      x: origin.x + scale * (l.x - origin.x + (factor - 1) * (l.x - pivot.x)),
      y: origin.y + scale * (l.y - origin.y + (factor - 1) * (l.y - pivot.y)),
      scaleX: l.scaleX * scale * factor,
      scaleY: l.scaleY * scale * factor,
    };
  });
}

function baseCostumeLayers(
  lib: AssemblyLibrary,
  recipe: ActorRecipe,
  pose: FramePose,
  origin: Point,
  size: number,
  native?: readonly SkinLayer[],
  endpoint?: 0 | 1,
  production?: HTMLImageElement | null,
) {
  const dir = direction(pose),
    base = assemblyBase(recipe.body),
    profile = bodyProfile(recipe.body);
  const pack = lib.bases[base],
    view = pack.views[dir],
    slots = pose.wardrobe ? { ...recipe.slots, ...equippedSlots(lib, pose.wardrobe) } : recipe.slots;
  const requested = channel(pose);
  const action = view.frames[requested.name] ? requested : { name: 'idle', phase: 0, seconds: pose.time };
  const frames = view.frames[action.name];
  if (!frames) return;
  const t =
    action.seconds === undefined
      ? Math.max(0, Math.min(1, action.phase))
      : ((action.seconds * 25) / frames.length) % 1;
  const loop = ['idle', 'walk', 'run', 'reception'].includes(action.name);
  const at = t * (frames.length - (loop ? 0 : 1)),
    i = Math.floor(at) % frames.length,
    r = endpoint ?? at - Math.floor(at);
  const frame = frames[i],
    next = frames[(i + 1) % frames.length];
  if (!frame) return;
  const texture = lib.bodyTextures?.[recipe.id];
  const tallVariant = texture && recipe.body === 'tall';
  const sign = pose.dir === 'left' ? -1 : 1,
    unit = size / 1130;
  const { width, height } = profile;
  const match =
    !texture &&
    !native &&
    production &&
    fittedLayers(production, recipe.body, slots, dir + '-' + requested.name, t, origin, size, sign, endpoint);
  if (match && match.sameHead) return match.layers;
  const fitted = match && match.layers;
  // Project sleeve motion relative to the angle already painted into the limb.
  const gait = !native && (action.name === 'walk' || action.name === 'run');
  function angle(rotation: number, piece: Piece, limb?: Piece) {
    const relative = rotation - sign * (piece.restAngle ?? 0);
    const fit = gait && limb?.gait;
    return fit ? relative * fit[0] + sign * fit[1] * Math.PI / 180 : relative;
  }
  const result: SkinLayer[] = [];
  let cape: SkinLayer | undefined;
  const lookup = (slot: AssemblySlot, bone: string) => {
    const part = lib.items[dir][slot]?.[slots[slot] ?? 'none']?.[bone];
    return part && lib.ready(part) ? part : undefined;
  };
  const face = lookup('face', 'head'),
    hair = lookup('hair', 'head'),
    hat = lookup('hat', 'head');
  const helm = hat?.hideHair;
  const matched =
    face?.native && hat?.fitted && slots.hat === slots.face && slots.hat === slots.hair && hair?.native;
  for (const row of frame) {
    const { id, uv, pivot } = view.layers[row[0]],
      b = next.find((f) => f[0] === row[0]) ?? row;
    const val = (j: number) => row[j] + (b[j] - row[j]) * r;
    const arm = /Arm$|Hand$/.test(id);
    const leg = /^(near|far)(Boot)?$/.test(id);
    // The base and fitted back views use opposite near/far hip pivots.
    // Sample the base gait for unbound limbs, preserving combat and flight anchors.
    const baseLimb =
      native &&
      !pose.weapon &&
      ['idle', 'walk', 'run'].includes(action.name) &&
      ((arm && !lookup('coat', id)?.binding) || (leg && !lookup('socks', id)?.binding));
    // Standard coat pivots at the waist. Interchangeable coats start at the
    // collar, and their single hand tile includes the forearm from the elbow.
    const cuff = id.endsWith('Hand') && native?.find((l) => l.name === id.replace(/Hand$/, 'Sleeve-cuff'));
    const anchor = baseLimb
      ? undefined
      : cuff || native?.find((l) => l.name === id || (id === 'skirt' && l.name === 'skirt0'));
    const collar = id === 'body' && anchor && native?.some((l) => l.name === 'torso') ? 195 * unit : 0;
    const lateral = arm ? profile.shoulders : width;
    // Translate a whole leg from its rest hip, retaining the authored stride.
    const root = leg && view.bones[id.startsWith('near') ? 'near' : 'far'];
    const stance = root ? (root[1] - view.bones.hip[1]) * ((recipe.proportions?.stance ?? 1) - 1) : 0;
    const x = anchor
      ? anchor.x + Math.sin(anchor.rotation) * collar
      : origin.x + sign * (val(1) - 576 + stance) * unit * lateral;
    // Maintain the same floor and hip seam when the leg ratio changes.
    const hip = view.bones.hip?.[2] ?? 925;
    const dy = leg ? (val(2) - 1320) * profile.legs : (val(2) - hip) * height + (hip - 1320) * profile.legs;
    const y = anchor ? anchor.y - Math.cos(anchor.rotation) * collar : origin.y + dy * unit;
    const rotation = anchor?.rotation ?? (sign * val(3) * Math.PI) / 180;
    const sx = unit * sign * val(4) * (id === 'head' ? profile.head : width),
      sy = unit * val(5) * (id === 'head' ? profile.head : leg ? profile.legs : height);
    // S1 thigh tiles carry an extra hip cap above the original trouser crop.
    const hipCap = texture && recipe.body === 'sturdy' && (id === 'near' || id === 'far') ? 44 : 0;
    const overlap = tallVariant && id === 'body' ? 24 : hipCap;
    // F1's head was drawn in a wider frame than the motion atlas. Keep its vertical pivot.
    const headWidth = texture && recipe.body === 'female' && id === 'head' ? 1.23 : 1;
    const raw: Piece = { uv, box: [-pivot[0] * headWidth, -pivot[1] - overlap, uv[2] * headWidth, uv[3] + overlap] };
    const coat = lookup('coat', id),
      sock = lookup('socks', id),
      shoe = lookup('shoes', id);
    const shift = lookup('coat', id.replace(/Hand$/, 'Arm'))?.shoulderX ?? 0;
    function draw(p: Piece, tag = id, factor = 1, offset = 0) {
      if (!p.box[3]) return;
      const part = place(
        tag,
        p,
        id === 'head' && base === 'male' ? pack.source : texture ?? pack.source,
        x + shift * unit * sign,
        y + offset * unit,
        angle(rotation, p, coat),
        sx * factor,
        sy * factor,
        val(6),
      );
      result.push(endpoint === undefined ? part : { ...part, bone: id });
    }
    if (id === 'head') {
      if (cape) result.push(cape);
      if (matched) {
        draw({ ...face!.native!, source: face!.source });
        draw({ ...hair!.native!, source: hair!.source }, 'hair');
      } else {
        const original = lib.originalCast?.[recipe.id]?.slots;
        const bare = !slots.coat || slots.coat === 'none';
        let portrait = face ?? raw;
        if (face && original && (bare || original.face !== slots.face)) {
          // Scale uniformly about the neck. The back view can contain only a sliver
          // of the fitted head under the hair, so measure the complete front view.
          const reference = lib.items[dir].face?.[original.face ?? '']?.head;
          const target = bare || !reference ? raw.box : reference.box;
          const front = fitted && production && dir !== 'down' ?
            fittedLayers(production, recipe.body, slots, 'down-idle', 0, origin, size, sign)?.layers : fitted || undefined;
          const head = !bare && anchor?.binding ? anchor : front?.find(l => l.name === 'head');
          const height = head ? head.part.height * head.scaleY / sy : target[3];
          const bottom = head ? (head.part.height - head.part.pivotY) * head.scaleY / sy : target[1] + target[3];
          const [left, , width, sourceHeight] = face.box;
          const factor = height / sourceHeight;
          portrait = { ...face, box: [left * factor, bottom - height, width * factor, height] };
        }
        if (hair && !helm)
          for (const lock of hair.under ?? [])
            draw({ ...lock, source: hair.source }, 'hairBack', profile.hair);
        draw(portrait, id, helm ? 0.84 : 1, helm ? 14 : 0);
        if (hair && !helm) draw(hair, 'hair', profile.hair);
      }
      if (hat) draw(hat, 'hat', helm ? 1 : profile.hair, helm ? -32 : 0);
    } else if (id === 'skirt') {
      const skirt = lookup('skirt', id);
      if (!skirt) {
        draw(raw);
        continue;
      }
      // Use six articulated bands from the authored mesh, anchored to the current waist.
      const [u, v, w, h] = skirt.uv;
      const span = uv[2],
        target = skirt.box[2],
        length = skirt.box[3];
      for (let j = 0; j < 6; j++) {
        const dx = val(7 + 4 * j) - val(7);
        const segment = {
          ...skirt,
          uv: [u, v + (h * j) / 6, w, h / 6],
          box: [(skirt.aligned ? skirt.box[0] : (span - target) / 2) + dx, skirt.box[1] + (length * j) / 6, target, length / 6 + 1],
        };
        draw(segment, 'skirt' + j);
      }
    } else if (coat) {
      for (const layer of coat.under ?? []) draw({ ...layer, source: coat.source }, layer.tag);
      if (coat.mode === 'over') draw(raw);
      if (coat.mode === 'coat') draw(crop(raw, coat.hideBelow ?? 24));
      draw(coat);
      if (coat.overlay) {
        draw({ ...coat.overlay, source: coat.source }, 'cape');
        cape = result.pop();
      }
    } else if (sock || shoe) {
      if (!shoe && sock) {
        // A detachable trouser hem leaves the lower leg to the base when boots are unequipped.
        const hem = sock.box[1] + sock.box[3];
        if (sock.binding && hem < raw.box[1] + raw.box[3] - 24) {
          const top = Math.max(0, hem - raw.box[1] - 3);
          const pixels = (top * uv[3]) / raw.box[3];
          draw(
            {
              uv: [uv[0], uv[1] + pixels, uv[2], uv[3] - pixels],
              box: [raw.box[0], raw.box[1] + top, raw.box[2], raw.box[3] - top],
            },
            id + 'Foot',
          );
        }
        draw(sock);
      } else if (shoe) {
        const under = crop(sock ?? raw, shoe.hideBelow ?? shoe.box[1]);
        if (under.box[3] > 4) draw(under);
        draw(shoe, id + 'Shoe');
      }
    } else draw(raw);
  }
  // The illustrated sleeve and cuff share a pivot inside their opaque overlap.
  // Rotate that point with the upper arm, including mirrored views.
  for (const side of ['near', 'far']) {
    const joint = lookup('coat', side + 'Hand')?.elbow;
    if (!joint) continue;
    const upper = result.find(l => l.name === side + 'Arm');
    if (!upper) continue;
    const sleeve = lookup('coat', side + 'Arm');
    const key = frame.find(k => view.layers[k[0]].id === side + 'Arm');
    if (!sleeve || !key) continue;
    // Batch rendering interpolates world-space endpoints. Rotate the elbow
    // at each key before interpolation so the CPU preview follows the same path.
    const localX = joint[0] - upper.part.pivotX;
    const localY = joint[1] - upper.part.pivotY;
    const offset = (angle: number, sx: number, sy: number) => {
      const c = Math.cos(angle), s = Math.sin(angle);
      const dx = localX * sx, dy = localY * sy;
      return { x: c * dx - s * dy, y: s * dx + c * dy };
    };
    const atKey = (k: readonly number[]) => offset(
      angle(sign * k[3] * Math.PI / 180, sleeve, sleeve),
      unit * sign * k[4] * width * sleeve.box[2] / sleeve.uv[2],
      unit * k[5] * height * sleeve.box[3] / sleeve.uv[3],
    );
    const tween = !native && (action.name === 'idle' || action.name === 'walk');
    const from = tween ? atKey(key) : offset(upper.rotation, upper.scaleX, upper.scaleY);
    const to = tween ? atKey(next.find(k => k[0] === key[0]) ?? key) : from;
    const x = upper.x + from.x + (to.x - from.x) * r;
    const y = upper.y + from.y + (to.y - from.y) * r;
    for (const [i,l] of result.entries()) {
      if (l.name === side + 'Hand' || l.name === side + 'Sleeve-cuff')
        result[i] = { ...l, x, y };
    }
  }
  if (fitted) {
    const head = fitted.find((l) => l.name === 'head')!;
    const replacement = result.filter((l) => ['head', 'hair', 'hat', 'hairBack'].includes(l.name));
    return [
      ...fitted.filter((l) => !['head', 'hair', 'hat', 'back'].includes(l.name)),
      ...replacement.map((l) => ({ ...l, x: head.x, y: head.y, rotation: head.rotation })),
    ];
  }
  // Retain authored pivots, occlusion, and keyframe replacements for each matching slot.
  // Other outfits still use the same bones, including when a single item is exchanged.
  const binding = native?.find((l) => l.binding)?.binding;
  if (!native || !binding) return result;
  const keepHead = face?.binding === binding && hair?.binding === binding && !helm;
  const keepHair = hair?.binding === binding && !helm && native.some(l => l.name === 'hair');
  const keepCoat = lookup('coat', 'body')?.binding === binding;
  const keepLegs =
    lookup('socks', 'near')?.binding === binding &&
    (lookup('shoes', 'near') ?? lookup('shoes', 'nearBoot'))?.binding === binding;
  const out: SkinLayer[] = [];
  const used = new Set<string>();
  function insert(name: string) {
    if (used.has(name)) return;
    used.add(name);
    for (const layer of result) if (layer.name === name) out.push(layer);
  }
  for (const layer of native) {
    const id = layer.name;
    if (id.endsWith('-blade')) continue;
    if (id === 'hair') {
      if (keepHair) out.push(layer);
      insert('hat');
    } else if (id === 'head' || id === 'nod') {
      if (keepHead) out.push(layer);
      else {
        if (!keepHair) insert('hairBack');
        insert('head');
        if (!keepHair) insert('hair');
      }
      if (!native.some((l) => l.name === 'hair')) insert('hat');
    } else if (/^(near|far)(Boot|Shoe(-shaft)?)?$|^(sole|bent|pants)$/.test(id)) {
      if (keepLegs) out.push(layer);
      else {
        const bone = id === 'sole' || id === 'bent' ? 'near' : id;
        insert(bone + 'Foot');
        insert(bone);
        insert(bone + 'Shoe');
      }
    } else {
      if (keepCoat || (id === 'neck' && lookup('coat', 'body'))) out.push(layer);
      else insert(id === 'fist' ? 'nearHand' : id);
      if (id === 'body' && lookup('skirt', 'skirt')) for (let n = 0; n < 6; n++) insert('skirt' + n);
    }
  }
  return out;
}

export function dressRig(rig: ReturnType<typeof articulateHumanoid>, layers: SkinLayer[]) {
  const dressed: SkinLayer[] = [];
  let nearHand = rig.nearHand,
    farHand = rig.farHand,
    tip = rig.tip;
  for (const layer of layers) {
    if (layer.name === 'nearHand' || layer.name === 'farHand' || layer.name === 'fist') {
      const near = layer.name !== 'farHand';
      const offset = (layer.part.height * 0.8 - layer.part.pivotY) * layer.scaleY;
      const grip = layer.binding
        ? near
          ? rig.nearHand
          : rig.farHand
        : {
            x: layer.x - Math.sin(layer.rotation) * offset,
            y: layer.y + Math.cos(layer.rotation) * offset,
          };
      if (near) nearHand = grip;
      else farHand = grip;
      const blade = rig.layers.find((l) => l.name === (near ? 'near-blade' : 'far-blade'));
      if (blade) {
        dressed.push({ ...blade, ...grip });
        if (near && tip && !layer.binding) tip = { x: tip.x + grip.x - blade.x, y: tip.y + grip.y - blade.y };
      }
    }
    dressed.push(layer);
  }
  return {
    ...rig,
    layers: dressed,
    nearHand,
    farHand,
    tip,
    joints: { ...rig.joints, nearHand, farHand, tip },
    cast: tip ?? { x: (nearHand.x + farHand.x) / 2, y: (nearHand.y + farHand.y) / 2 },
  };
}
