import { bindChest } from './chest';
import { anatomyGroup, anatomyPiece } from './anatomy';
import { composeLayers } from './composition';
import { projectCycle, registerSockets } from './retarget';
import { fittedLayers, locomotion } from './standard';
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
import { actorView, sampleAction, type FramePose } from '../transitions/action';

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
export function usesBodyMotion(pose: FramePose) {
  return ['idle', 'walk', 'run'].includes(channel(pose).name);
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
function waistFit(view: AssemblyLibrary['bases']['female']['views'][string], piece: Piece) {
  const rest = view.frames.idle[0];
  const y = (name: string) => rest.find((row) => view.layers[row[0]].id === name)![2];
  const length = y('skirt') - y('body');
  const hem = piece.box[1] + piece.box[3];
  return hem > 0 && hem < length ? (length + length * 0.16) / hem : 1;
}

function crop(p: Piece, end: number) {
  const [x, y, w, h] = p.box,
    [u, v, width, height] = p.uv;
  const fraction = Math.min(1, Math.max(0, (end - y) / h));
  return { ...p, uv: [u, v, width, height * fraction], box: [x, y, w, h * fraction] };
}
// Body scale is relative to the feet. Head attachments scale together around the neck.
export function costumeLayers(...args: Parameters<typeof baseCostumeLayers>) {
  const recipe = args[1];
  const profile = bodyProfile(recipe.body);
  const personal = recipe.proportions;
  if ('displayScale' in profile) {
    // Resolve once for both skin layers and their world-space attachments.
    args[1] = {
      ...recipe,
      proportions: {
        ...personal,
        scale: profile.displayScale * (personal?.scale ?? 1),
        head: profile.displayHead * (personal?.head ?? 1),
      },
    };
  }
  const proportions = args[1].proportions;
  if (!proportions) return baseCostumeLayers(...args);
  const layers = baseCostumeLayers(...args);
  const origin = args[3];
  const pivot = layers?.find((l) => l.name === 'head');
  if (!layers || !pivot) return layers;
  const { scale, head } = proportions;
  // Use rig units so a different face, hat or partially hidden back view never shifts the neck.
  const drop = 'neckShortening' in profile ? (args[4] * profile.neckShortening) / 1130 : 0;
  return layers.map((l) => {
    const onHead = ['head', 'hat', 'hair', 'hairBack'].includes(l.name);
    const factor = onHead ? head : 1;
    const width = onHead ? 1 : (proportions.bodyWidth ?? 1);
    return {
      ...l,
      x: origin.x + scale * ((l.x - origin.x) * width + (factor - 1) * (l.x - pivot.x)),
      y: origin.y + scale * (l.y - origin.y + (factor - 1) * (l.y - pivot.y) + (onHead ? drop : 0)),
      scaleX: l.scaleX * scale * factor * width,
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
  anchors?: readonly SkinLayer[],
  endpoint?: 0 | 1,
  production?: HTMLImageElement | null,
  look = 0,
) {
  const dir = actorView(pose),
    base = assemblyBase(recipe.body),
    profile = bodyProfile(recipe.body);
  const pack = lib.bases[base],
    view = pack.views[dir],
    slots = pose.wardrobe ? { ...recipe.slots, ...equippedSlots(lib, pose.wardrobe) } : recipe.slots;
  const requested = channel(pose);
  const key = dir + '-' + requested.name;
  const cycle = locomotion[recipe.body].motions[key];
  const action =
    cycle || view.frames[requested.name] ? requested : { name: 'idle', phase: 0, seconds: pose.time };
  const native = cycle ? undefined : anchors;
  const frames = cycle ?? view.frames[action.name];
  if (!frames) return;
  const t =
    action.seconds === undefined
      ? Math.max(0, Math.min(1, action.phase))
      : ((action.seconds * 25) / frames.length) % 1;
  const loop = ['idle', 'walk', 'run', 'reception'].includes(action.name);
  const at = t * (frames.length - (loop ? 0 : 1)),
    i = Math.floor(at) % frames.length,
    r = endpoint ?? at - Math.floor(at);
  const projection = cycle && projectCycle(recipe.body, dir, view, cycle, i);
  const frame = projection?.frame ?? frames[i],
    next = projection?.next ?? frames[(i + 1) % frames.length];
  if (!frame) return;
  const sign = pose.dir === 'left' ? -1 : 1,
    unit = size / 1130;
  const { width, height } = profile;
  const variant = locomotion[recipe.body].skins[look] ? look : 0;
  const calibration =
    cycle && production
      ? fittedLayers(production, recipe.body, variant, key, t, origin, size, sign, endpoint)
      : undefined;
  const fitted =
    calibration?.expected.face === lib.originalCast?.[recipe.id]?.slots.face
      ? calibration?.layers
      : undefined;
  // Project sleeve motion relative to the angle already painted into the limb.
  const gait = !native && (action.name === 'walk' || action.name === 'run');
  function angle(rotation: number, piece: Piece, limb?: Piece) {
    const relative = rotation - sign * (piece.restAngle ?? 0);
    const fit = gait && limb?.gait;
    return fit ? relative * fit[0] + (sign * fit[1] * Math.PI) / 180 : relative;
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
  // A short bodice can rely on its own high-waisted skirt for coverage.
  // A calibrated skirt instead starts at the rig waist. Fit the bodice to
  // that seam in bind space, so breathing and stride never change its size.
  const bodice = lookup('coat', 'body');
  const waist = calibration?.expected.skirt;
  const fitBodice =
    waist &&
    slots.skirt === waist &&
    slots.coat !== calibration?.expected.coat &&
    bodice?.mode === 'replace' &&
    lookup('skirt', 'skirt');
  const coatFit = fitBodice && bodice ? waistFit(view, bodice) : 1;
  for (const row of frame) {
    const { id, uv } = view.layers[row[0]],
      b = next.find((f) => f[0] === row[0]) ?? row;
    const val = (j: number) => row[j] + (b[j] - row[j]) * r;
    const arm = anatomyGroup(id) === 'arms';
    const leg = anatomyGroup(id) === 'legs';
    // Standard coat pivots at the waist. Interchangeable coats start at the
    // collar, and their single hand tile includes the forearm from the elbow.
    const cuff = id.endsWith('Hand') && native?.find((l) => l.name === id.replace(/Hand$/, 'Sleeve-cuff'));
    const anchor = cuff || native?.find((l) => l.name === id || (id === 'skirt' && l.name === 'skirt0'));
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
    const raw = anatomyPiece(lib, recipe, dir, view.layers[row[0]]);
    const coat = lookup('coat', id),
      sock = lookup('socks', id),
      shoe = lookup('shoes', id);
    const shift = lookup('coat', id.replace(/Hand$/, 'Arm'))?.shoulderX ?? 0;
    function draw(p: Piece, tag = id, factor = 1, offset = 0) {
      if (!p.box[3]) return;
      const part = place(
        tag,
        p,
        pack.source,
        x + shift * unit * sign,
        y + offset * unit,
        angle(rotation, p, coat),
        sx * factor * (id === 'body' ? coatFit : 1),
        sy * factor * (id === 'body' ? coatFit : 1),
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
          const front =
            fitted && production && dir !== 'down'
              ? fittedLayers(production, recipe.body, variant, 'down-idle', 0, origin, size, sign)?.layers
              : fitted || undefined;
          const head = bare ? undefined : anchor?.binding ? anchor : front?.find((l) => l.name === 'head');
          const height = head ? (head.part.height * head.scaleY) / sy : target[3];
          const bottom = head
            ? ((head.part.height - head.part.pivotY) * head.scaleY) / sy
            : target[1] + target[3];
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
          box: [
            (skirt.aligned ? skirt.box[0] : (span - target) / 2) + dx,
            skirt.box[1] + (length * j) / 6,
            target,
            length / 6 + 1,
          ],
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
          const [u, v, w, h] = raw.uv;
          const pixels = (top * h) / raw.box[3];
          draw(
            {
              source: raw.source,
              uv: [u, v + pixels, w, h - pixels],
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
  if (projection && calibration?.layers.some((l) => l.name === 'pelvis') && recipe.body === 'tall')
    registerSockets(result, calibration.layers, projection.region, origin,
      !bodice && !slots.skirt && !slots.shoes, !!recipe.anatomy?.arms);
  // The illustrated sleeve and cuff share a pivot inside their opaque overlap.
  // Rotate that point with the upper arm, including mirrored views.
  for (const side of ['near', 'far']) {
    const joint = lookup('coat', side + 'Hand')?.elbow;
    if (!joint) continue;
    const upper = result.find((l) => l.name === side + 'Arm');
    if (!upper) continue;
    const sleeve = lookup('coat', side + 'Arm');
    const key = frame.find((k) => view.layers[k[0]].id === side + 'Arm');
    if (!sleeve || !key) continue;
    // Batch rendering interpolates world-space endpoints. Rotate the elbow
    // at each key before interpolation so the CPU preview follows the same path.
    const localX = joint[0] - upper.part.pivotX;
    const localY = joint[1] - upper.part.pivotY;
    const offset = (angle: number, sx: number, sy: number) => {
      const c = Math.cos(angle),
        s = Math.sin(angle);
      const dx = localX * sx,
        dy = localY * sy;
      return { x: c * dx - s * dy, y: s * dx + c * dy };
    };
    const atKey = (k: readonly number[]) =>
      offset(
        angle((sign * k[3] * Math.PI) / 180, sleeve, sleeve),
        (unit * sign * k[4] * width * sleeve.box[2]) / sleeve.uv[2],
        (unit * k[5] * height * sleeve.box[3]) / sleeve.uv[3],
      );
    const tween = !native && (action.name === 'idle' || action.name === 'walk');
    const from = tween ? atKey(key) : offset(upper.rotation, upper.scaleX, upper.scaleY);
    const to = tween ? atKey(next.find((k) => k[0] === key[0]) ?? key) : from;
    const x = upper.x + from.x + (to.x - from.x) * r;
    const y = upper.y + from.y + (to.y - from.y) * r;
    for (const [i, l] of result.entries()) {
      if (l.name === side + 'Hand' || l.name === side + 'Sleeve-cuff') result[i] = { ...l, x, y };
    }
  }
  // Long side locks follow the head but sit behind the torso and swinging arm.
  const tail = hair?.under?.[0]?.tag === 'hairTail' && !helm;
  const binding = native?.find((l) => l.binding)?.binding;
  const expected =
    calibration?.expected ??
    (binding
      ? {
          face: binding,
          hair: binding,
          coat: binding,
          socks: binding,
          shoes: binding,
        }
      : undefined);
  const composed = composeLayers(
    result,
    calibration?.layers ?? native,
    expected,
    slots,
    tail,
    !!native,
    recipe.anatomy,
    projection?.region,
  );
  return bindChest(composed,recipe,locomotion[recipe.body],key,i,r,origin,unit,sign);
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
      const grip =
        layer.binding && !layer.bone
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
    joints: { ...rig.joints, ...layers.find(l=>l.chest)?.chest, nearHand, farHand, tip },
    cast: tip ?? { x: (nearHand.x + farHand.x) / 2, y: (nearHand.y + farHand.y) / 2 },
  };
}
