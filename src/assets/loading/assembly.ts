import profiles from '../atlases/bodies.json';
import { residentLooks } from '../atlases/resident-looks';
export const wardrobeAssets = Object.freeze({
  data: 'actors/bodies/female-base.json',
  texture: 'actors/bodies/female-base.webp',
});

export const maleWardrobeAssets = Object.freeze({
  data: 'actors/bodies/male-base.json',
  texture: 'actors/bodies/male-base.webp',
});

export const assemblyFiles = Object.freeze({
  cast: 'actors/cast.json',
  common: 'actors/parts/common.json',
  commonTexture: 'actors/parts/common.webp',
  femaleMotion: 'actors/motions/female.json',
  maleMotion: 'actors/motions/male.json',
  kit: 'actors/catalog.json',
  texture: 'actors/parts/town.webp',
});
export const assemblySlots = Object.freeze(['face', 'hair', 'hat', 'coat', 'skirt', 'socks', 'shoes'] as const);
export type AssemblySlot = (typeof assemblySlots)[number];
export type BodyType = keyof typeof profiles;
const fits = {
  'female-town': {
    scale: 0.98,
    head: 1.025,
  },
  'sturdy-town': {
    scale: 0.94,
    head: 0.83,
  },
  'male-town': {
    scale: 0.89,
    head: 0.75,
  },
} as const;
export type AnatomyGroup = 'head' | 'torso' | 'arms' | 'legs';
export type Anatomy = Readonly<
  Partial<
    Record<AnatomyGroup, BodyType | (typeof bodyVariants)[BodyType & keyof typeof bodyVariants]['reference']>
  >
>;
export type ActorRecipe = Readonly<{
  id: string;
  body: BodyType;
  anatomy?: Anatomy;
  fit?: keyof typeof fits;
  proportions?: Readonly<{ scale: number; head: number; stance?: number; bodyWidth?: number }>;
  slots: Readonly<Partial<Record<AssemblySlot, string>>>;
}>;
export type Piece = Readonly<{
  uv: readonly number[];
  box: readonly number[];
  mode?: string;
  hideBelow?: number;
  native?: Piece;
  binding?: string;
  fitted?: boolean;
  hideHair?: boolean;
  page?: string;
  under?: readonly (Piece & { tag: string })[];
  restAngle?: number;
  gait?: readonly [number, number];
  elbow?: readonly number[];
  aligned?: boolean;
  overlay?: Piece;
  shoulderX?: number;
  source?: HTMLImageElement;
}>;
type Items = Record<string, Record<string, Record<string, Piece>>>;
type View = {
  bones: Record<string, readonly [string | null, number, number]>;
  layers: { id: string; uv: number[]; pivot: number[] }[];
  frames: Record<string, number[][][]>;
};
function validateSkeleton(view: View, dir: string) {
  const parents: Record<string, string | null> = {
    hip: null,
    chest: 'hip',
    body: 'chest',
    head: 'chest',
    skirt: 'hip',
  };
  for (const side of ['near', 'far']) {
    parents[side] = 'hip';
    parents[side + 'Arm'] = 'chest';
    parents[side + 'Hand'] = side + 'Arm';
    if (dir !== 'down' && dir !== 'up') parents[side + 'Boot'] = side;
  }
  const tiles = new Set(view.layers.map((layer) => layer.id));
  for (const [key, parent] of Object.entries(parents)) {
    const point = view.bones[key];
    if (
      !point ||
      point[0] !== parent ||
      !Number.isFinite(point[1] + point[2]) ||
      (key !== 'hip' && key !== 'chest' && !tiles.has(key))
    )
      throw Error('骨骼挂点不匹配 ' + dir + '/' + key);
  }
  if (tiles.size !== view.layers.length || view.layers.some((l) => !Object.hasOwn(parents, l.id)))
    throw Error('底模图层异常 ' + dir);
}
type Pack = { views: Record<string, View> };
type Catalog = Record<string, Record<string, string>>;
type Kit = {
  sourcePages?: boolean;
  gear?: Record<string, ActorRecipe['slots']>;
  pages?: string[];
  views: Record<string, Items>;
  names: Catalog;
};
export const tallHandTexture = 'actors/bodies/tall-hand.webp';
export const bodyVariants = {
  sturdy: {
    reference: 'S1',
    label: 'S1 · 壮硕男性（保留头部）',
    texture: 'actors/bodies/sturdy-male.webp',
    retainHead: true,
  },
  male: {
    reference: 'M1',
    label: 'M1 · 标准男性（保留头部）',
    texture: 'actors/bodies/standard-male.webp',
    retainHead: true,
  },
  tall: { reference: 'T1', label: 'T1 · 手绘版', texture: tallHandTexture },
  female: { reference: 'F1', label: 'F1 · 蓝发素体', texture: 'actors/bodies/standard-blue.webp' },
} as const;
export type AssemblyLibrary = Readonly<{
  originalCast?: Readonly<Record<string, ActorRecipe>>;
  prepareAnatomy: (body: BodyType, parts: Anatomy) => Promise<void>;
  variantPage: (ref: string) => HTMLImageElement | undefined;
  cast: Readonly<Record<string, ActorRecipe>>;
  cells: Readonly<Record<number, ActorRecipe>>;
  bases: Readonly<Record<'female' | 'male', Pack & { source: HTMLImageElement }>>;
  catalog: Catalog;
  items: Readonly<Record<string, Items>>;
  gear: Readonly<Record<string, ActorRecipe['slots']>>;
  missing: readonly string[];
  prepare: (slots: ActorRecipe['slots']) => Promise<void>;
  ready: (piece: Piece) => boolean;
}>;
// Scope each replacement to one actor without mutating the shared base pack.
export function withBodyVariant(
  lib: AssemblyLibrary,
  cell: number,
  ref: (typeof bodyVariants)[keyof typeof bodyVariants]['reference'],
  texture: HTMLImageElement,
): AssemblyLibrary {
  const actor = lib.cells[cell];
  if (!actor || !Object.entries(bodyVariants).some(([body, v]) => body === actor.body && v.reference === ref))
    throw Error(ref + ' 仅适用于' + { T1: '高挑女性', F1: '标准女性', M1: '标准男性', S1: '壮硕男性' }[ref]);
  const anatomy: Anatomy = {
    legs: ref,
    arms: ref,
    torso: ref,
    ...(ref === 'M1' || ref === 'S1' ? {} : { head: ref }),
  };
  return withRecipe({ ...lib, variantPage: (key) => (key === ref ? texture : lib.variantPage(key)) }, cell, {
    ...actor,
    anatomy,
  });
}
export function withTallHandBase(lib: AssemblyLibrary, cell: number, texture: HTMLImageElement): AssemblyLibrary {
  return withBodyVariant(lib, cell, 'T1', texture);
}
export function bodyProfile(body: BodyType) {
  return profiles[body];
}
export function assemblyBase(body: BodyType) {
  return profiles[body].base as 'female' | 'male';
}
function validateAnatomy(body: BodyType, parts: Anatomy) {
  const variant = bodyVariants[body as keyof typeof bodyVariants];
  if (!parts || typeof parts !== 'object' || Array.isArray(parts)) throw Error('无效底模');
  for (const [key, ref] of Object.entries(parts)) {
    if (
      !['head', 'torso', 'arms', 'legs'].includes(key) ||
      typeof ref !== 'string' ||
      (!Object.hasOwn(profiles, ref) &&
        (!variant || variant.reference !== ref || (key === 'head' && 'retainHead' in variant)))
    )
      throw Error('无效底模分件 ' + key + '/' + ref);
  }
}
// Preview uses a resident render cell only as a skin carrier. Neither identity nor
// face fitting, personal dimensions or alternate textures transfer to the new body.
export function previewBody(lib: AssemblyLibrary, cell: number, body: BodyType, slots: ActorRecipe['slots']) {
  if (cell < 2 || !lib.cells[cell]) throw Error('无效预览格');
  const row: ActorRecipe = { id: 'preview-' + body, body, slots: { ...slots } };
  validateRecipe(row, lib.catalog);
  return {
    ...lib,
    cells: { ...lib.cells, [cell]: row },
    cast: { ...lib.cast, [row.id]: row },
    originalCast: { ...(lib.originalCast ?? lib.cast), [row.id]: { ...row, slots: {} } },
  };
}
export function validateRecipe(recipe: ActorRecipe, catalog: Catalog) {
  if (
    !recipe ||
    !Object.hasOwn(profiles, recipe.body) ||
    !recipe.slots ||
    Array.isArray(recipe.slots) ||
    typeof recipe.slots !== 'object'
  )
    throw Error('无效体型或槽位');
  if (recipe.anatomy !== undefined) validateAnatomy(recipe.body, recipe.anatomy);
  if (recipe.fit !== undefined && (!Object.hasOwn(fits, recipe.fit) || recipe.fit !== recipe.body + '-town'))
    throw Error('无效体型适配 ' + recipe.id);
  if (recipe.proportions !== undefined) {
    const p = recipe.proportions;
    if (
      !p ||
      ![p.scale, p.head, p.bodyWidth === undefined ? 1 : p.bodyWidth, p.stance === undefined ? 1 : p.stance].every(
        (n) => Number.isFinite(n) && n > 0,
      )
    )
      throw Error('无效角色比例 ' + recipe.id);
  }
  for (const [slot, key] of Object.entries(recipe.slots)) {
    if (
      !assemblySlots.includes(slot as AssemblySlot) ||
      typeof key !== 'string' ||
      (key !== 'none' && !Object.hasOwn(catalog[slot], key))
    )
      throw Error('无效部件 ' + slot + '/' + key);
  }
}
export function withRecipe(library: AssemblyLibrary, cell: number, recipe: ActorRecipe): AssemblyLibrary {
  validateRecipe(recipe, library.catalog);
  const prev = library.cells[cell];
  if (!prev || prev.id !== recipe.id || prev.body !== recipe.body) throw Error('角色身份或体型不符');
  for (const ref of Object.values(recipe.anatomy ?? {}))
    if (!Object.hasOwn(profiles, ref) && !library.variantPage(ref)) throw Error('请先加载底模 ' + ref);
  const row = { ...recipe, slots: { ...recipe.slots }, ...(recipe.anatomy && { anatomy: { ...recipe.anatomy } }) };
  if (recipe.fit && !recipe.proportions) row.proportions = fits[recipe.fit];
  return {
    ...library,
    originalCast: library.originalCast ?? library.cast,
    cast: { ...library.cast, [recipe.id]: row },
    cells: { ...library.cells, [cell]: row },
  };
}
// Both runtime consumers acquire the calibrated atlas with its matching wardrobe.
export async function loadActorAppearance(...args: Parameters<typeof loadAssembly>) {
  const [assembly, production] = await Promise.all([
    loadAssembly(...args),
    args[0]('actors/production.webp'),
  ]);
  if (!production) throw Error('缺少正式角色图集 actors/production.webp');
  return { assembly, production };
}

export async function loadAssembly(
  texture: (path: string) => Promise<HTMLImageElement | null | undefined>,
  data: (path: string) => Promise<unknown>,
): Promise<AssemblyLibrary> {
  const catalogData = Promise.resolve(data(assemblyFiles.kit)) as Promise<Kit>;
  const [f, m, kit, raw, ft, mt, packed, fMotion, mMotion] = await Promise.all([
    data(wardrobeAssets.data),
    data(maleWardrobeAssets.data),
    catalogData,
    data(assemblyFiles.cast),
    texture(wardrobeAssets.texture),
    texture(maleWardrobeAssets.texture),
    catalogData.then((k) =>
      k.sourcePages
        ? undefined
        : Promise.all([
            texture(assemblyFiles.texture),
            data(assemblyFiles.common),
            texture(assemblyFiles.commonTexture),
          ] as const),
    ),
    data(assemblyFiles.femaleMotion),
    data(assemblyFiles.maleMotion),
  ]);
  const [kt, common, ct] = packed ?? [];
  if (!ft || !mt || (!kit.sourcePages && (!kt || !ct))) throw Error('拼装图集未加载');
  const female = f as Pack,
    male = m as Pack,
    cast = { ...(raw as Record<string, ActorRecipe>) };
  const shared = common as { catalog: Catalog; views: Record<string, Items> } | undefined;
  const missing: string[] = [];
  const dirs = ['down', 'se', 'right', 'ne', 'up'];
  for (const profile of Object.values(profiles)) {
    if (
      !['male', 'female'].includes(profile.base) ||
      Object.entries(profile).some(([key, v]) => key !== 'base' && (!Number.isFinite(v) || Number(v) <= 0))
    )
      throw Error('无效体型参数');
  }
  for (const [pack, motion] of [
    [female, fMotion],
    [male, mMotion],
  ] as const) {
    for (const dir of dirs) {
      const v = pack.views[dir];
      validateSkeleton(v, dir);
      v.frames = (motion as Record<string, View['frames']>)[dir];
      if (!v.frames?.idle?.length) throw Error('缺少基础动作 ' + dir);
    }
  }
  const pages = new Map<string, HTMLImageElement>();
  const pending = new Map<string, Promise<void>>();
  const known = new Set(kit.pages ?? []);
  function request(key: string) {
    let task = pending.get(key);
    if (!task) {
      task = Promise.resolve()
        .then(async () => {
          if (!known.has(key) || !/^[a-z][a-z0-9_-]*$/.test(key)) throw Error(key);
          const image = await texture('actors/parts/' + key + (kit.sourcePages ? '.png' : '.webp'));
          if (!image) throw Error(key);
          pages.set(key, image);
        })
        .catch(() => {
          missing.push('page/' + key);
        });
      pending.set(key, task);
    }
    return task;
  }
  function ready(p: Piece) {
    if (!p.page || pages.has(p.page)) return true;
    void request(p.page);
    return false;
  }
  async function prepare(slots: ActorRecipe['slots']) {
    const files = new Set<string>();
    for (const [slot, key] of Object.entries(slots))
      for (const d of dirs)
        for (const p of Object.values(items[d][slot]?.[key] ?? {})) if (p.page) files.add(p.page);
    await Promise.all([...files].map(request));
  }
  const items: Record<string, Items> = {},
    catalog: Catalog = {};
  for (const slot of assemblySlots) catalog[slot] = { ...shared?.catalog[slot], ...kit.names[slot] };

  // Drop an incomplete variant in every direction to avoid flicker when turning.
  for (const slot of assemblySlots)
    for (const key of Object.keys(catalog[slot])) {
      if (
        dirs.some((d) => !Object.keys(kit.views[d]?.[slot]?.[key] ?? shared?.views[d][slot]?.[key] ?? {}).length)
      ) {
        missing.push(slot + '/' + key);
        delete catalog[slot][key];
      }
    }
  for (const dir of dirs) {
    const output: Items = {};
    items[dir] = output;
    for (const slot of assemblySlots) {
      output[slot] = {};
      for (const key of Object.keys(catalog[slot])) {
        const extra = kit.views[dir][slot]?.[key];
        const pieces = extra ?? shared?.views[dir][slot]?.[key];
        if (!pieces) throw Error('缺失方向 ' + dir + '/' + slot + '/' + key);
        if (kit.sourcePages && Object.values(pieces).some((p) => !p.page || !known.has(p.page)))
          throw Error('缺少源图引用 ' + dir + '/' + slot + '/' + key);
        output[slot][key] = Object.fromEntries(
          Object.entries(pieces).map(([bone, p]) => [
            bone,
            {
              ...p,
              get source() {
                return p.page ? pages.get(p.page) : extra ? kt! : ct!;
              },
            },
          ]),
        );
      }
    }
  }
  for (const [id, row] of Object.entries(kit.gear ?? {}))
    for (const [slot, key] of Object.entries(row))
      if (key !== 'none' && !Object.hasOwn(catalog[slot] ?? {}, key))
        missing.push('gear/' + id + '/' + slot + '/' + key);
  const cells: Record<number, ActorRecipe> = {};
  const identities = new Set<string>();
  for (const { cell, actorId } of [{ cell: 0, actorId: 'hero-four' }, ...residentLooks]) {
    if (Object.hasOwn(cells, cell)) throw Error('重复角色格号 ' + cell);
    if (identities.has(actorId)) throw Error('重复角色身份 ' + actorId);
    identities.add(actorId);
    const row = cast[actorId];
    if (!row || row.id !== actorId) throw Error('缺少角色 ' + actorId);
    const slots = { ...row.slots };
    for (const key of assemblySlots) {
      const value = slots[key];
      if (typeof value === 'string' && value && value !== 'none' && !Object.hasOwn(catalog[key], value)) {
        missing.push(actorId + '/' + key + '/' + value);
        delete slots[key];
      }
    }
    const resolved = { ...row, slots };
    if (row.fit && !row.proportions) resolved.proportions = fits[row.fit];
    validateRecipe(resolved, catalog);
    cast[actorId] = cells[cell] = resolved;
  }
  for (const id of Object.keys(cast)) if (!identities.has(id)) throw Error('未登记角色 ' + id);
  const variants = new Map<string, HTMLImageElement>();
  const loads = new Map<string, Promise<void>>();
  async function prepareAnatomy(body: BodyType, parts: Anatomy) {
    validateAnatomy(body, parts);
    const variant = bodyVariants[body as keyof typeof bodyVariants];
    if (!variant || !Object.values(parts).includes(variant.reference)) return;
    const { reference, texture: path } = variant;
    if (!loads.has(reference))
      loads.set(
        reference,
        Promise.resolve(texture(path))
          .then((page) => {
            if (!page) throw Error('缺少底模 ' + reference);
            variants.set(reference, page);
          })
          .catch((error) => {
            loads.delete(reference);
            throw error;
          }),
      );
    await loads.get(reference);
  }
  await Promise.all(
    Object.values(cells).map((row) =>
      Promise.all([prepare(row.slots), prepareAnatomy(row.body, row.anatomy ?? {})]),
    ),
  );
  if (kit.sourcePages && missing.length) throw Error('部件引用异常 ' + missing.join(', '));
  return {
    prepareAnatomy,
    variantPage: (ref: string) => variants.get(ref),
    prepare,
    ready,
    missing,
    gear: kit.gear ?? {},
    cast,
    cells,
    items,
    catalog,
    bases: { female: { ...female, source: ft }, male: { ...male, source: mt } },
  };
}

// The loadout owns gameplay. Rendering overlays slot references without mutating the saved recipe.
export function equippedSlots(lib: AssemblyLibrary, ids: readonly (string | undefined)[]) {
  const slots: Partial<Record<AssemblySlot, string>> = {};
  for (const id of ids)
    if (id && Object.hasOwn(lib.gear, id)) {
      const row = lib.gear[id]!;
      const valid = Object.entries(row).every(
        ([slot, key]) =>
          key === 'none' ||
          (Object.hasOwn(lib.catalog[slot] ?? {}, key) &&
            Object.values(lib.items.down[slot]?.[key] ?? {}).every(lib.ready)),
      );
      if (valid) Object.assign(slots, row);
    }
  return slots;
}
