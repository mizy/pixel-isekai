import { withBodyVariant, bindResidentLibrary, assemblyBase, withRecipe, residentLooks } from '../../../src/assets/index.ts';
import { createWorldQuery } from '../../../src/world/index.ts';
import {
  sampleActorRig,
  drawSkin,
  drawExpressiveSkin,
  facePose,
  paintActorPortrait,
} from '../../../src/animation/index.ts';
import { ACTOR_ATLAS } from '../../../src/data/index.ts';
import { heroSheets, resident, sharedAssembly } from './actors.js';



const dirs = ['down', 'se', 'right', 'ne', 'up', 'nw', 'left', 'sw'];
const names = {
  ...Object.fromEntries(createWorldQuery().npcSpawns.map((n) => [n.id, n.name])),
  'hero-four': '主角',
};
const cells = new Map([['hero-four', 0], ...residentLooks.map((v) => [v.actorId, v.cell])]);

export function actorPreview(row, open) {
  if (
    row.id !== 'actor' ||
    !row.builtin ||
    row.preview ||
    (!cells.has(row.value) && row.category !== '城镇居民')
  )
    return row;
  return { ...row, preview: { kind: 'wardrobe', actor: row.value, open } };
}
export async function wardrobeSources(preview) {
  const assembly = await sharedAssembly();
  const requested = preview.actor ?? preview.target ?? preview.look;
  if (preview.actor && !cells.has(requested)) throw Error('缺少角色绑定 ' + requested);
  const hosts = new Map();
  for (const row of residentLooks) {
    const body = assembly.cast[row.actorId]?.body;
    if (body && !hosts.has(body)) hosts.set(body, row.actorId);
  }
  const id = cells.has(requested) ? requested : (hosts.get(preview.body) ?? 'mira');
  const cell = cells.get(id),
    recipe = assembly.cast[id];
  if (!recipe) throw Error('缺少角色配方 ' + id);
  const { body } = recipe;
  const sheets = cell === 0 ? await heroSheets() : await resident(cell);
  sheets.assembly = assembly;
  const base = assemblyBase(body),
    pack = assembly.bases[base];
  const actors = Object.values(assembly.cast).map((row) => ({ ...row, name: names[row.id] ?? row.id }));
  const looks = { base: { name: '基础装', slots: {} }, ...(base === 'female' ? pack.looks : {}) };
  for (const a of actors)
    if (a.body === body && (a.id === id || Object.keys(a.slots).length))
      looks[a.id] = { name: a.name, slots: a.slots };
  preview = {
    ...preview,
    target: undefined,
    actor: id,
    look: looks[preview.look] ? preview.look : preview.body ? 'base' : id,
  };
  await Promise.all(Object.values(looks).map((row) => assembly.prepare(row.slots)));
  const entries = [];
  for (const [slot, list] of Object.entries(assembly.catalog)) {
    for (const [key, name] of Object.entries(list)) {
      const parts = assembly.items.down[slot][key];
      const p = parts.head ?? parts.body ?? parts.skirt ?? parts.near ?? Object.values(parts)[0];
      entries.push({
        body,
        slot,
        id: key,
        name,
        source: names[key] ?? '通用部件',
        status: '已入库',
        get texture() {
          return p.source;
        },
        uv: p.uv,
      });
    }
  }
  let variantTexture = null;
  const variants = new WeakMap();
  let selectedVariant = null;
  function variant(source, index) {
    if (!selectedVariant || !variantTexture || source.assembly.cells[index].body !== body) return source;
    if (!variants.has(source)) variants.set(source, {
      ...source, assembly: withBodyVariant(source.assembly, index, selectedVariant, variantTexture),
    });
    return variants.get(source);
  }
  const configured = new WeakMap();
  function configure(slots) {
    if (!configured.has(slots))
      configured.set(slots, { ...sheets, assembly: withRecipe(assembly, cell, { ...recipe, slots }) });
    return configured.get(slots);
  }
  async function loadPart(entry) {
    await assembly.prepare({ [entry.slot]: entry.id });
    return Object.values(assembly.items).every((view) =>
      Object.values(view[entry.slot]?.[entry.id] ?? {}).every(assembly.ready),
    );
  }
  const original = sheets,
    blank = configure({});
  const swaps = new WeakMap();
  const skins = cell ? sheets.skins : bindResidentLibrary(sheets.skins[0]);
  function model(slots, target) {
    if (!target || target === body) return { source: configure(slots), cell };
    if (!swaps.has(slots)) swaps.set(slots, new Map());
    const cache = swaps.get(slots);
    if (!cache.has(target)) {
      const host = hosts.get(target);
      const index = cells.get(host);
      const source = { skins, production:sheets.production, assembly: withRecipe(assembly, index, { ...assembly.cast[host], slots }) };
      cache.set(target, { source, cell: index });
    }
    return cache.get(target);
  }
  const line = '欢迎来到公会，今天想接哪一份委托？'.repeat(6);
  function expression(mood, t) {
    const seconds = mood === 'neutral' ? 0 : t * 3.65;
    return [
      mood === 'blink' || mood === 'neutral' ? '' : line,
      seconds,
      seconds,
      mood === 'blink' || mood === 'neutral' ? 'speak' : mood,
    ];
  }
  function draw(ctx, action, t, dir, scale, skin, slots, points, target, mood) {
    const { source, cell: index } =
      skin === 'original'
        ? { source: original, cell }
        : skin === 'base' && !target
          ? { source: blank, cell }
          : model(skin === 'base' ? blank.assembly.cells[cell].slots : slots, target);
    const moving = action === 'walk' || action === 'run';
    const pose = {
      dir: dir.length === 2 ? (dir.endsWith('w') ? 'left' : 'right') : dir,
      aimAngle: ((2 - dirs.indexOf(dir)) * Math.PI) / 4,
      phase: 0,
      stride: t,
      moving,
      sprint: action === 'run',
      time: t * 1.6,
    };
    if (/^cut[012]$/.test(action))
      Object.assign(pose, { weapon: 'iron_sword', strike: t * 2 - 1, stage: Number(action.at(-1)) });
    if (['guard', 'dash'].includes(action))
      pose.defense = { kind: action === 'dash' ? 'dodge' : 'guard', progress: t };
    if (['jump', 'kick', 'cast'].includes(action)) pose[action] = t;
    if (action === 'hurt') pose.hurt = 1 - t;
    if (action === 'attack') pose.strike = 2 * t - 1;
    if (
      ![
        'idle',
        'walk',
        'run',
        'jump',
        'kick',
        'guard',
        'dash',
        'attack',
        'cast',
        'hurt',
        'cut0',
        'cut1',
        'cut2',
      ].includes(action)
    )
      pose.customClip = { id: action, seconds: (t * pack.views.down.frames[action].length) / 25 };
    const zoom =
      (scale * 1130) / ((index ? ACTOR_ATLAS.npcWidth : ACTOR_ATLAS.heroWidth) * ACTOR_ATLAS.zoomFactor);
    const rig = sampleActorRig(skin === 'original' ? source : variant(source, index), index, pose, { x: 0, y: 0 }, zoom);
    if (!rig?.live) throw Error('角色动作缺失 ' + id + '/' + dir + '/' + action);
    const live = rig.live;
    if (dir === 'down' && mood && mood !== 'neutral') {
      const args = expression(mood, t);
      drawExpressiveSkin(ctx, live, source.assembly.cells[index], facePose(...args), args[3]);
    } else drawSkin(ctx, live);
    if (points)
      for (const l of live.layers) {
        ctx.fillStyle = '#4affe0';
        ctx.beginPath();
        ctx.arc(l.x, l.y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
  }
  function portrait(ctx, mood, t, look, x = 120, y = 20, size = 300, target) {
    const [text, elapsed, clock, emotion] = expression(mood, t);
    const { source, cell: index } = model(typeof look === 'string' ? looks[look].slots : look, target);
    if (!paintActorPortrait(ctx, variant(source, index), index, emotion, text, elapsed, clock, x, y, size))
      throw Error('缺少表情绑定 ' + id);
  }
  return { setBodyVariant(ref, texture) { selectedVariant = ref; variantTexture = texture; }, portrait, draw, body, entries, looks, preview, pack, recipe, loadPart, configure };
}
