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
export type ActorRecipe = Readonly<{
  id: string;
  body: BodyType;
  proportions?: Readonly<{ scale: number; head: number; stance?: number }>;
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
  sturdy: { reference: 'S1', label: 'S1 · 壮硕男性（保留头部）', texture: 'actors/bodies/sturdy-male.webp', retainHead: true },
  male: { reference: 'M1', label: 'M1 · 标准男性（保留头部）', texture: 'actors/bodies/standard-male.webp', retainHead: true },
  tall: { reference: 'T1', label: 'T1 · 手绘版', texture: tallHandTexture },
  female: { reference: 'F1', label: 'F1 · 蓝发素体', texture: 'actors/bodies/standard-blue.webp' },
} as const;
export type AssemblyLibrary = Readonly<{
  originalCast?: Readonly<Record<string, ActorRecipe>>;
  bodyTextures?: Readonly<Record<string, HTMLImageElement>>;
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
export function withBodyVariant(lib: AssemblyLibrary, cell: number, ref: (typeof bodyVariants)[keyof typeof bodyVariants]['reference'], texture: HTMLImageElement): AssemblyLibrary {
  const actor = lib.cells[cell];
  if (!actor || !Object.entries(bodyVariants).some(([body, v]) => body === actor.body && v.reference === ref))
    throw Error(ref + ' 仅适用于' + ({ T1: '高挑女性', F1: '标准女性', M1: '标准男性', S1: '壮硕男性' })[ref]);
  return { ...withRecipe(lib, cell, actor), bodyTextures: { ...lib.bodyTextures, [actor.id]: texture } };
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
export function validateRecipe(recipe: ActorRecipe, catalog: Catalog) {
  if (
    !recipe ||
    !Object.hasOwn(profiles, recipe.body) ||
    !recipe.slots ||
    Array.isArray(recipe.slots) ||
    typeof recipe.slots !== 'object'
  )
    throw Error('无效体型或槽位');
  if (recipe.proportions !== undefined) {
    const p = recipe.proportions;
    if (!p || ![p.scale, p.head, p.stance === undefined ? 1 : p.stance].every(n => Number.isFinite(n) && n > 0))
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
  const row = { ...recipe, slots: { ...recipe.slots } };
  return {
    ...library,
    originalCast: library.originalCast ?? library.cast,
    cast: { ...library.cast, [recipe.id]: row },
    cells: { ...library.cells, [cell]: row },
  };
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
    catalogData.then(k => k.sourcePages ? undefined : Promise.all([
      texture(assemblyFiles.texture),
      data(assemblyFiles.common),
      texture(assemblyFiles.commonTexture),
    ] as const)),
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
        if (kit.sourcePages && Object.values(pieces).some(p => !p.page || !known.has(p.page)))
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
    validateRecipe(resolved, catalog);
    cast[actorId] = cells[cell] = resolved;
  }
  for (const id of Object.keys(cast)) if (!identities.has(id)) throw Error('未登记角色 ' + id);
  await Promise.all(Object.values(cells).map((row) => prepare(row.slots)));
  if (kit.sourcePages && missing.length) throw Error('部件引用异常 ' + missing.join(', '));
  return {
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
