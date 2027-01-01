// Offline inventory and render audit. Only writes evidence below .verify.
import { load } from '../../../../tools/workbench/frames.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import assert from 'node:assert/strict';
const { bindHero, bindResidentLibrary, loadAssembly, assemblySlots } = await load('assets');
const { sampleActorRig } = await load('animation');
const root = 'public/assets/';
const asset=p=>process.env.ACTOR_OUTPUT&&p.startsWith('actors/')?process.env.ACTOR_OUTPUT+'/'+p.slice(7):root+p;
const read=p=>JSON.parse(readFileSync(asset(p)));
const loads = [];
const image = async (path) => {
  loads.push(path);
  return loadImage(asset(path));
};
const lib = await loadAssembly(image, read);
const startup = [...loads];
const report = {
  startup,
  missing: lib.missing,
  defaults: {},
  sameLook: [],
  duplicatePages: [],
  unused: [],
  failed: [],
  samples: 0,
};
const groups = new Map(),
  used = new Set(),
  pages = new Map();
for (const { id, body, slots } of Object.values(lib.cast)) {
  const sig = JSON.stringify([body, ...assemblySlots.map((k) => slots[k] ?? 'none')]);
  const actors = groups.get(sig) ?? [];
  actors.push(id);
  groups.set(sig, actors);
  report.defaults[id] = assemblySlots.filter((k) => !slots[k] || slots[k] === 'none');
}
report.sameLook = [...groups.values()].filter((g) => g.length > 1);
for (const slots of [...Object.values(lib.cast).map((r) => r.slots), ...Object.values(lib.gear)])
  for (const [k, id] of Object.entries(slots)) used.add(k + '/' + id);
for (const [slot, table] of Object.entries(lib.catalog))
  for (const key of Object.keys(table)) {
    if (!used.has(slot + '/' + key)) report.unused.push(slot + '/' + key);
    await lib.prepare({ [slot]: key });
  }
for (const file of loads) {
  const hash = createHash('sha256')
    .update(readFileSync(asset(file)))
    .digest('hex');
  if (pages.has(hash)) report.duplicatePages.push([pages.get(hash), file]);
  pages.set(hash, file);
}
const heroImage = await image('web/dawn-hero.webp');
globalThis.document = { createElement: () => createCanvas(1, 1) };
const hero = bindHero(heroImage),
  skins = bindResidentLibrary(hero);
skins[0] = hero;
const sheets = {
  hero: heroImage,
  skill: heroImage,
  skins,
  assembly: lib,
  production: await image('actors/production.webp'),
};
for (const [cell, actor] of Object.entries(lib.cells)) {
  for (const [gear, slots] of Object.entries(lib.gear)) {
    for (let i = 0; i < 8; i++) {
      const label = actor.id + '/' + gear + '/' + i;
      try {
        const { live } = sampleActorRig(
          sheets,
          +cell,
          {
            dir: 'down',
            aimAngle: (i * Math.PI) / 4,
            phase: 0,
            time: 0.25,
            moving: true,
            stride: 0.25,
            sprint: true,
            wardrobe: [gear],
          },
          { x: 0, y: 0 },
          1,
        );
        assert(live?.layers.length);
        const dir = ['right', 'se', 'down', 'se', 'right', 'ne', 'up', 'ne'][i];
        for (const [slot, key] of Object.entries(slots)) {
          if (key === 'none') continue;
          const pieces = lib.items[dir][slot][key];
          for (const [bone, p] of Object.entries(pieces)) {
            if (slot === 'hair' && lib.items[dir].hat[slots.hat ?? actor.slots.hat]?.head.hideHair) continue;
            if (slot === 'socks' && (slots.shoes ?? actor.slots.shoes) && !slots.shoes) continue;
            const name = ['hat', 'hair'].includes(slot)
              ? slot
              : slot === 'skirt'
                ? 'skirt0'
                : slot === 'shoes'
                  ? bone + 'Shoe'
                  : bone;
            assert(
              live.layers.some((l) => l.name === name && l.source === p.source),
              slot + '/' + bone,
            );
          }
        }
        for (const l of live.layers) {
          const { x, y, width, height } = l.part;
          assert([l.x, l.y, l.scaleX, l.scaleY, l.rotation].every(Number.isFinite));
          assert(
            l.source &&
              x >= 0 &&
              y >= 0 &&
              width > 0 &&
              height > 0 &&
              x + width <= l.source.width + 0.01 &&
              y + height <= l.source.height + 0.01,
            l.name,
          );
        }
        report.samples++;
      } catch (e) {
        report.failed.push([label, e.message]);
      }
    }
  }
}
mkdirSync('.verify/cast', { recursive: true });
writeFileSync('.verify/cast/atoms.json', JSON.stringify(report, null, 2));
console.log({
  actors: Object.keys(lib.cells).length,
  gear: Object.keys(lib.gear).length,
  parts: Object.values(lib.catalog).reduce((n, c) => n + Object.keys(c).length, 0),
  samples: report.samples,
  missing: report.missing,
  duplicatePages: report.duplicatePages,
  sameLook: report.sameLook,
  failed: report.failed.length,
  examples: report.failed.slice(0, 3),
});
if (report.failed.length || report.missing.length || report.duplicatePages.length) process.exitCode = 1;
