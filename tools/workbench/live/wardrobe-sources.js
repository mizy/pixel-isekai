import {
  previewBody,
  bindResidentLibrary,
  assemblyBase,
  withRecipe,
  residentLooks,
} from '../../../src/assets/index.ts';
import { createWorldQuery } from '../../../src/world/index.ts';
import { sampleActorRig, drawActorSkin, paintActorPortrait } from '../../../src/animation/index.ts';
import { ACTOR_ATLAS } from '../../../src/data/index.ts';
import { heroSheets, resident, sharedAssembly } from './actors.js';

const dirs = ['down', 'se', 'right', 'ne', 'up', 'nw', 'left', 'sw'];
const names = {
  ...Object.fromEntries(createWorldQuery().npcSpawns.map((n) => [n.id, n.name])),
  'hero-four': '主角',
};
const cells = new Map([['hero-four', 0], ...residentLooks.map((v) => [v.actorId, v.cell])]);

export function actorPreview(row, open) {
  if (row.id !== 'actor' || !row.builtin || row.preview || (!cells.has(row.value) && row.category !== '城镇居民'))
    return row;
  return { ...row, preview: { kind: 'wardrobe', actor: row.value, open } };
}
export async function wardrobeSources(preview) {
  let assembly = await sharedAssembly();
  const requested = preview.actor ?? preview.target ?? preview.look;
  if (preview.actor && !cells.has(requested)) throw Error('缺少角色绑定 ' + requested);
  const index = residentLooks[0].cell;
  const id = cells.has(requested) ? requested : preview.body ? 'preview-' + preview.body : 'mira';
  const cell = preview.body ? index : cells.get(id);
  if (preview.body) assembly = previewBody(assembly, cell, preview.body, {});
  const recipe = assembly.cells[cell];
  if (!recipe) throw Error('缺少角色配方 ' + id);
  const { body } = recipe;
  const sheets = cell === 0 || preview.body ? await heroSheets() : await resident(cell);
  if (preview.body) sheets.skins = bindResidentLibrary(sheets.skins[0]);
  sheets.assembly = assembly;
  const base = assemblyBase(body),
    pack = assembly.bases[base];
  const actors = Object.values(assembly.cast).map((row) => ({ ...row, name: names[row.id] ?? row.id }));
  const looks = { base: { name: '基础装', slots: {} }, ...(base === 'female' ? pack.looks : {}) };
  for (const a of actors)
    if (a.body === body && a.id !== 'preview-' + body && (a.id === id || Object.keys(a.slots).length))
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
  let parts = null,
    variants = new WeakMap();
  function variant(source, index) {
    const row = source.assembly.cells[index];
    if (!parts || row.body !== body) return source;
    if (!variants.has(source))
      variants.set(source, {
        ...source,
        assembly: withRecipe(source.assembly, index, { ...row, anatomy: parts }),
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
      const source = {
        skins,
        production: sheets.production,
        assembly: previewBody(assembly, index, target, slots),
      };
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
    if (mood && mood !== 'neutral') {
      const [text, elapsed, clock, emotion] = expression(mood, t);
      pose.expression = { text, elapsed, clock, mood: emotion };
    }
    // Use the world pose at its native scale. Only the camera magnifies the preview.
    const zoom =
      (scale * 1130) / ((index ? ACTOR_ATLAS.npcWidth : ACTOR_ATLAS.heroWidth) * ACTOR_ATLAS.worldScale);
    const rig = sampleActorRig(
      skin === 'original' ? source : variant(source, index),
      index,
      pose,
      { x: 0, y: 0 },
      ACTOR_ATLAS.worldScale,
    );
    if (!rig?.live) throw Error('角色动作缺失 ' + id + '/' + dir + '/' + action);
    const live = rig.live;
    ctx.save();
    ctx.scale(zoom, zoom);
    drawActorSkin(ctx, rig);
    ctx.restore();
    if (points) {
      for (const l of live.layers) {
        ctx.fillStyle = '#4affe0';
        ctx.beginPath();
        ctx.arc(l.x * zoom, l.y * zoom, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const name of ['chestLeft','chestRight']) {
        const joint=rig.attachment(name);
        if(joint.fallback) continue;
        ctx.fillStyle='#ffcd79';
        ctx.beginPath();
        ctx.arc(joint.x*zoom,joint.y*zoom,2.5,0,Math.PI*2);
        ctx.fill();
      }
    }
  }
  function portrait(ctx, mood, t, look, x = 120, y = 20, size = 300, target) {
    const [text, elapsed, clock, emotion] = expression(mood, t);
    const { source, cell: index } = model(typeof look === 'string' ? looks[look].slots : look, target);
    if (!paintActorPortrait(ctx, variant(source, index), index, emotion, text, elapsed, clock, x, y, size))
      throw Error('缺少表情绑定 ' + id);
  }
  return {
    prepareParts: (parts) => assembly.prepareAnatomy(body, parts),
    setParts(next) {
      parts = next;
      variants = new WeakMap();
    },
    portrait,
    draw,
    body,
    entries,
    looks,
    preview,
    pack,
    recipe,
    loadPart,
    configure,
  };
}
