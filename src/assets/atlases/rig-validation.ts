import { ACTOR_ATLAS } from '../../data';
import type { ActorRigSource, RigBinding, RigBone, RigMotion } from './rig-model';

export const parents: Readonly<Record<string, string | null>> = Object.freeze({
  root: null,
  hips: 'root',
  torso: 'hips',
  head: 'torso',
  coat: 'hips',
  scarf: 'torso',
  'near-sleeve': 'torso',
  'near-glove': 'near-sleeve',
  'near-blade': 'near-glove',
  'near-thigh': 'hips',
  'near-boot': 'near-thigh',
  'far-sleeve': 'torso',
  'far-glove': 'far-sleeve',
  'far-blade': 'far-glove',
  'far-thigh': 'hips',
  'far-boot': 'far-thigh',
});
const actions = Object.freeze([
  'strike1',
  'strike2',
  'strike3',
  'idle',
  'walk',
  'run',
  'dash',
  'guard',
  'dodge',
  'cast',
  'jump',
]);
const views = Object.freeze(['down', 'right', 'up']);
const transform = Object.freeze(['x', 'y', 'angle'] as const);
const coordinates = Object.freeze([...transform, 'pivotX', 'pivotY'] as const);

function check(ok: unknown, field: string): asserts ok {
  if (!ok) throw Error('Invalid actor rig: ' + field);
}

function fields(value: object, required: readonly string[], optional: readonly string[] = []) {
  check(
    value && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value)),
    'object',
  );
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    check(
      typeof key === 'string' &&
        (required.includes(key) || optional.includes(key)) &&
        descriptor?.enumerable &&
        'value' in descriptor,
      String(key),
    );
  }
  for (const key of required) check(Object.hasOwn(value, key), key);
}

function list<T>(items: readonly T[]) {
  check(
    Array.isArray(items) &&
      Object.getPrototypeOf(items) === Array.prototype &&
      Reflect.ownKeys(items).length === items.length + 1,
    'array',
  );
  for (let i = 0; i < items.length; i++) {
    const descriptor = Object.getOwnPropertyDescriptor(items, i);
    check(descriptor?.enumerable && 'value' in descriptor, 'array entry');
  }
  return items;
}

function id(value: string) {
  check(
    typeof value === 'string' &&
      /^[\p{L}\p{N}_-]+$/u.test(value) &&
      !Object.hasOwn(Object.prototype, value) &&
      value !== 'prototype',
    'id',
  );
}

function integer(value: number, min: number, max: number, field: string) {
  check(Number.isSafeInteger(value) && value >= min && value <= max, field);
}

function binding(pose: Partial<RigBinding>) {
  for (const key of coordinates) if (Object.hasOwn(pose, key)) check(Number.isFinite(pose[key]), key);
  if (Object.hasOwn(pose, 'hidden')) check(typeof pose.hidden === 'boolean', 'hidden');
  if (Object.hasOwn(pose, 'order')) check(['auto', 'back', 'front'].includes(pose.order!), 'order');
}

function copyBone(bone: RigBone, seen: Set<string>, hasSheet: boolean): RigBone {
  fields(bone, ['id', 'parent', ...coordinates], ['hidden', 'order', 'views', 'image']);
  id(bone.id);
  check(!seen.has(bone.id), 'duplicate bone ' + bone.id);
  if (Object.hasOwn(parents, bone.id)) check(bone.parent === parents[bone.id], 'parent of ' + bone.id);
  if (bone.id !== 'root') check(bone.parent !== null && seen.has(bone.parent), 'bone order');
  seen.add(bone.id);
  binding(bone);
  const copy = { ...bone };
  if (Object.hasOwn(bone, 'views')) {
    fields(bone.views!, [], views);
    const poses = { ...bone.views };
    for (const [view, pose] of Object.entries(bone.views!)) {
      fields(pose, [], [...coordinates, 'order', 'hidden']);
      binding(pose);
      poses[view as keyof typeof poses] = Object.freeze({ ...pose });
    }
    copy.views = Object.freeze(poses);
  }
  if (Object.hasOwn(bone, 'image')) {
    check(hasSheet && bone.image, 'missing PNG or region');
    const rect = bone.image;
    fields(rect, ['x', 'y', 'width', 'height']);
    integer(rect.width, 1, 2048, 'region width');
    integer(rect.height, 1, 2048, 'region height');
    integer(rect.x, 0, 4096 - rect.width, 'region x');
    integer(rect.y, 0, 4096 - rect.height, 'region y');
    copy.image = Object.freeze({ ...rect });
  }
  return Object.freeze(copy);
}

function copyMotion(clip: RigMotion, ids: Set<string>, bones: Set<string>): RigMotion {
  fields(clip, ['id', 'base', 'frames', 'fps', 'loop', 'keys']);
  id(clip.id);
  check(!ids.has(clip.id), 'duplicate motion ' + clip.id);
  ids.add(clip.id);
  check(actions.includes(clip.base) && typeof clip.loop === 'boolean', 'motion');
  integer(clip.frames, 2, 64, 'frames');
  integer(clip.fps, 1, 60, 'fps');
  const seen = new Set<string>();
  const keys = list(clip.keys).map((key) => {
    fields(key, ['bone', 'frame', ...transform], ['view']);
    if (Object.hasOwn(key, 'view')) check(views.includes(key.view!), 'key view');
    check(bones.has(key.bone), 'key bone');
    integer(key.frame, 0, clip.frames - 1, 'key frame');
    for (const field of transform) check(Number.isFinite(key[field]), field);
    const name = [key.bone, key.frame, key.view].join(':');
    check(!seen.has(name), 'duplicate key ' + name);
    seen.add(name);
    return Object.freeze({ ...key });
  });
  return Object.freeze({ ...clip, keys: Object.freeze(keys) });
}

function copySource(source: ActorRigSource): ActorRigSource {
  fields(
    source,
    ['version', 'actorId', 'cell', 'baseCell', 'weapon', 'resident', 'bones', 'clips'],
    ['image'],
  );
  id(source.actorId);
  check(source.version === 1 && typeof source.resident === 'boolean', 'version or resident');
  integer(source.cell, source.resident ? ACTOR_ATLAS.castCells : 0, Number.MAX_SAFE_INTEGER, 'cell');
  integer(source.baseCell, 0, ACTOR_ATLAS.castCells - 1, 'baseCell');
  check(['none', 'apprentice_sword', 'iron_sword', 'gale_dualblade'].includes(source.weapon), 'weapon');
  if (Object.hasOwn(source, 'image')) {
    check(
      typeof source.image === 'string' &&
        /^(?:[\p{L}\p{N}_.-]+\/)*[\p{L}\p{N}_.-]+\.png$/iu.test(source.image) &&
        !source.image.split('/').some((segment) => segment === '.' || segment === '..'),
      'PNG path',
    );
  }
  const seen = new Set<string>();
  const bones = list(source.bones).map((bone) => copyBone(bone, seen, !!source.image));
  for (const name of Object.keys(parents)) check(seen.has(name), 'missing bone ' + name);
  const ids = new Set<string>();
  const clips = list(source.clips).map((clip) => copyMotion(clip, ids, seen));
  check(clips.length, 'empty motions');
  if (source.resident)
    check(
      clips.some((clip) => clip.id === 'idle' && clip.base === 'idle'),
      'resident idle',
    );
  return Object.freeze({ ...source, bones: Object.freeze(bones), clips: Object.freeze(clips) });
}

export function snapshotRigs(sources: readonly ActorRigSource[]) {
  const cells = new Set<number>();
  const residents = new Set<string>();
  return list(sources).map((input) => {
    const source = copySource(input);
    check(!cells.has(source.cell), 'duplicate cell');
    cells.add(source.cell);
    if (source.resident) {
      check(!residents.has(source.actorId), 'duplicate resident ID');
      residents.add(source.actorId);
    }
    return source;
  });
}
