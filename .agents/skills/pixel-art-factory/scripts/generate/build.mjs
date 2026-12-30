import { checkPlan } from './plan.mjs';
import { preset, validateCreature } from '../rigging/creatures.mjs';
import { writeFileSync, readFileSync, mkdirSync, realpathSync } from 'node:fs';
import { join, relative, isAbsolute } from 'node:path';
import { writePng } from '../../../../../scripts/pixel-buffer.mjs';
import { model, materials, turntable } from '../textures/forge.mjs';
import { paths, village } from '../textures/world.mjs';
import { rig, beast } from '../rigging/actors.mjs';
import { atlas, id, digest } from '../validation/checks.mjs';

export const json = (path, value) =>
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
function input(path) {
  const local = relative(process.cwd(), realpathSync(path));
  if (isAbsolute(local) || local.startsWith('..') || !local.endsWith('.json'))
    throw Error('Expected project JSON');
  return JSON.parse(readFileSync(local));
}
export async function assemble(file, dir) {
  const spec = input(file);
  checkPlan(spec);
  const items = [],
    cells = new Set(),
    actors = new Set();
  for (const item of spec.items) {
    const { type, seed = 17 } = item;
    const dest = join(dir, id(item.id));
    if (!Number.isSafeInteger(seed)) throw Error('Expected integer seed');
    mkdirSync(dest);
    const entry = { id: item.id, type, name: item.name };
    if (item.duelCase !== undefined) {
      if (type !== 'creature') throw Error('Invalid duelCase');
      const { validateDuelCase } = await import('../motion/boss-duels.mjs');
      validateDuelCase(item);
      entry.duelCase = item.duelCase;
    }
    if (item.duelAfterLock !== undefined) {
      if (type !== 'creature') throw Error('Invalid duelAfterLock');
      const { validateAfterLock } = await import('../motion/duels.mjs');
      validateAfterLock(item.kind, item.duelAfterLock);
      entry.duelAfterLock = item.duelAfterLock;
    }
    if (type === 'rig') {
      const project = item.project ? input(item.project) : undefined;
      const ops = (item.ops ?? []).map((op) => {
        if (op.op !== 'bindImage' || !op.image || op.image.startsWith('data:')) return op;
        const local = relative(process.cwd(), realpathSync(op.image));
        const ext = local.match(/\.(png|webp)$/i)?.[1];
        if (isAbsolute(local) || local.startsWith('..') || !ext) throw Error('Expected project PNG/WebP');
        const bytes = readFileSync(local);
        return { ...op, image: 'data:image/' + ext.toLowerCase() + ';base64,' + bytes.toString('base64') };
      });
      const files = await rig(project, ops);
      const source = JSON.parse(files['actor-rig.json']);
      if (!source.clips.some((c) => c.id === item.focus)) throw Error('Invalid action ' + item.focus);
      if (cells.has(source.cell) || actors.has(source.actorId)) throw Error('Duplicate slot or actor');
      cells.add(source.cell);
      actors.add(source.actorId);
      for (const [name, data] of Object.entries(files)) writeFileSync(join(dest, name), data, { flag: 'wx' });
      Object.assign(entry, {
        focus: item.focus,
        grip: item.grip,
        locks: item.locks,
        actor: source.actorId,
        cell: source.cell,
        actions: source.clips.map((c) => c.id),
      });
    } else if (type === 'creature') {
      const { data } = await import('../../../../../scripts/balance/runtime.mjs');
      if (item.kind !== undefined && (typeof item.kind!=='string'||!data.isCreatureId(item.kind))) throw Error('Expected registered creature');
      if(item.kind)entry.simulationType=data.simulationCreature(item.kind);
      if(item.duelOffset!==undefined){
        if(!item.kind||!Array.isArray(item.duelOffset)||item.duelOffset.length!==2||
          !item.duelOffset.every(n=>Number.isFinite(n)&&Math.abs(n)<=120)||Math.hypot(...item.duelOffset)<10)
          throw Error('Invalid duel offset');
        entry.duelOffset=item.duelOffset;
      }
      const custom = !!item.project;
      if (custom === !!item.form) throw Error('Choose project or form');
      const { rig, svg } = custom
        ? { rig: input(item.project) }
        : preset(item.form, data.WILD[item.kind]?.windup ?? data.FIELD_BOSSES[item.kind]?.windup ?? 0.55);
      validateCreature(rig);
      entry.focus = item.focus ?? 'idle';
      entry.kind = item.kind;
      entry.actions = rig.clips.map((c) => c.id);
      if (!entry.actions.includes(entry.focus)) throw Error('Unknown focus');
      if (item.image) {
        const path = relative(process.cwd(), realpathSync(item.image));
        const ext = path.match(/\.(png|webp)$/i)?.[1].toLowerCase();
        if (!ext || isAbsolute(path) || path.startsWith('..')) throw Error('Expected local PNG/WebP');
        entry.file = 'parts.' + ext;
        writeFileSync(join(dest, entry.file), readFileSync(path), { flag: 'wx' });
      } else {
        if (!svg) throw Error('Provide custom parts image');
        entry.file = 'parts.png';
        entry.bake = true;
        writeFileSync(join(dest, 'parts.svg'), svg, { flag: 'wx' });
      }
      json(join(dest, 'creature.json'), rig);
    } else if (type === 'texture') {
      const path = relative(process.cwd(), realpathSync(item.source));
      const ext = path.match(/\.(png|webp)$/i)?.[1].toLowerCase();
      if (!ext || isAbsolute(path) || path.startsWith('..')) throw Error('Expected local PNG/WebP');
      const { w, h, cols = 1, rows = 1, anchor, density = 1 } = item;
      if (
        ![w, h, cols, rows, density].every((v) => Number.isSafeInteger(v) && v > 0) ||
        w * cols > 8192 ||
        h * rows > 8192 ||
        rows > 4 ||
        !Array.isArray(anchor) ||
        anchor.length !== 2 ||
        !anchor.every((v, i) => Number.isFinite(v) && v >= 0 && v <= (i ? h : w))
      )
        throw Error('Texture layout');
      const bytes = readFileSync(path);
      entry.file = 'source.' + ext;
      entry.sheet = { w, h, cols, rows };
      entry.density = density;
      entry.anchor = anchor;
      entry.origin = item.origin;
      writeFileSync(join(dest, entry.file), bytes, { flag: 'wx' });
    } else if (type === 'legacy') {
      const image = beast(item.template);
      entry.sheet = atlas(image, 16, 4, 2, item.template);
      entry.anchor = [36, 84];
      entry.template = item.template;
      writePng(join(dest, 'sheet.png'), image);
      entry.sameAsShipped =
        digest(readFileSync(join(dest, 'sheet.png'))) ===
        digest(readFileSync('public/assets/monsters/' + item.template + '.png'));
    } else if (['sword', 'hammer', 'lantern'].includes(type)) {
      const parts = model(type),
        prop = type === 'lantern';
      const image = turntable(parts, prop, seed);
      entry.sheet = atlas(image, 8, 1);
      entry.anchor = [128, prop ? 240 : 224];
      entry.density = 4;
      json(join(dest, 'mesh.json'), { parts, materials });
      writePng(join(dest, 'sheet.png'), image);
    } else if (type === 'district') {
      const tiles = paths(seed, item.wet),
        prop = turntable(model('lantern'), true, seed, 4);
      const image = village(item.rows, tiles, prop);
      entry.sheet = atlas(image, 1, 1, 0);
      entry.density = 4;
      writePng(join(dest, 'sheet.png'), image);
      writePng(join(dest, 'roads.png'), tiles);
    } else throw Error('Unknown type ' + type);
    items.push(entry);
  }
  checkPlan(spec);
  json(join(dir, 'recipe.json'), spec);
  json(join(dir, 'library.json'), { version: 1, items });
  return items;
}
