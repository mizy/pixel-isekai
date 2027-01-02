import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/workbench/frames.mjs';
import { actorArtwork } from '../../pixel-character-factory/scripts/artwork.mjs';
const batch = process.argv[2];
assert(/^[a-z0-9-]+$/.test(batch ?? ''), 'usage: node face-review.mjs <characters batch>');
const read = (p) => JSON.parse(readFileSync(p));
const root = '.verify/atoms/' + batch + '/';
const out = root + 'review/';
const quality = read(root + 'quality.json').assets;
const inventory = read('.verify/actor-plan/inventory.json').index;
const { loadAssembly, bindHero, bindResidentLibrary } = await load('assets');
const { sampleActorRig, drawSkin } = await load('animation');
const names = Object.fromEntries(
  (await load('world')).createWorldQuery().npcSpawns.map((n) => [n.id, n.name]),
);
const image = (p) => loadImage('public/assets/' + p);
const assembly = await loadAssembly(image, (p) => read('public/assets/' + p));
const hero = await image('web/dawn-hero.webp');
const prev = globalThis.document;
globalThis.document = { createElement: () => createCanvas(1, 1) };
let skins;
try {
  const skin = bindHero(hero);
  skins = bindResidentLibrary(skin);
  skins[0] = skins[1] = skin;
} finally {
  if (prev === undefined) delete globalThis.document;
  else globalThis.document = prev;
}

const sheets = { assembly, hero, skill: hero, skins, production: await image('actors/production.webp') };
const book = actorArtwork().items;
const ref = 'art-source/characters/references/profiles/standards/';
const rows = [];
const cast = read('art-source/characters/cast.json');
mkdirSync(out, { recursive: true });
const directions = ['down', 'se', 'right', 'ne', 'up'];
for (const [key, recipe] of Object.entries(assembly.cells)) {
  const { slots, id, body } = recipe;
  assert.deepEqual(slots, cast[id].slots);
  const views = directions.map((dir, i) => {
    const pose = {
      dir: i === 0 ? 'down' : i === 4 ? 'up' : 'right',
      aimAngle: ((2 - i) * Math.PI) / 4,
      phase: 0,
      moving: false,
      time: 0,
      stride: 0,
    };
    const rig = sampleActorRig(sheets, +key, pose, { x: 0, y: 0 }, 6).live;
    const head = rig.layers.find((l) => l.name === 'head');
    assert(head, id + '/' + dir);
    const base = Object.entries(assembly.bases).find(([, b]) => {
      const uv = b.views[dir].layers.find((l) => l.id === 'head').uv,
        p = head.part;
      return head.source === b.source && [p.x, p.y, p.width, p.height].every((v, j) => v === uv[j]);
    })?.[0];
    return { rig, base };
  });
  const base = views[0].base;
  assert(
    views.every((v) => v.base === base),
    'mixed face ' + id,
  );
  assert.equal(Boolean(base), !slots.face, id);
  const identity = id === 'lake_watcher' ? 'tiya' : id;
  const possible = ['face', 'hair']
    .map((slot) => slot + '/dot-' + identity + '-' + slot)
    .filter((k) => inventory[k]);
  const art =
    id === 'hero-four'
      ? [ref + 'hero/source/modern.png', ref + 'hero/source/guild.png']
      : id === 'mira'
        ? ['art-source/characters/front-01/front.png']
        : ['geln', 'rosa', 'town_child'].includes(id)
          ? [ref + 'trio/v2/styled.png']
          : (book[id] ?? []).map((i) => i.name + ' ' + i.url.replace('/actor-art/', 'art-source/'));
  rows.push({ id, name: names[id] ?? '主角', base, body, slots, views, possible, art });
}
assert.equal(rows.length, Object.keys(cast).length);
function grid(group, title, items) {
  const w = 366,
    h = 258,
    cols = 3;
  const g = createCanvas(cols * w, Math.ceil(items.length / cols) * h + 68).getContext('2d');
  g.fillStyle = '#101a2a';
  g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  function label(t, x, y, n, c = '#eef3ff') {
    g.fillStyle = c;
    g.font = n + 'px "Heiti SC",sans-serif';
    g.fillText(t, x, y);
  }
  label(title + '   /   ' + items.length + ' 人', 20, 40, 24);
  items.forEach(({ views, name, id, body }, i) => {
    const x = (i % cols) * w,
      y = 62 + Math.floor(i / cols) * h;
    g.fillStyle = '#1f3149';
    g.fillRect(x + 6, y, w - 12, h - 10);
    label(name, x + 18, y + 26, 17);
    label(id + ' · ' + body, x + 18, y + 46, 14, '#99c6e6');
    for (const [j, idx] of [0, 1, 2].entries()) {
      g.save();
      g.translate(x + 66 + j * 116, y + 237);
      g.scale(0.92, 0.92);
      drawSkin(g, views[idx].rig);
      g.restore();
    }
  });
  writeFileSync(out + group + '.png', g.canvas.toBuffer('image/png'));
}
for (const [group, title] of [
  ['female', '女性底模共用脸'],
  ['male', '男性底模共用脸'],
  [undefined, '已指定脸部的角色'],
]) {
  const items = rows.filter((r) => r.base === group);
  if (items.length) grid(group ?? 'other', title, items);
  console.log(
    group,
    items.map((r) => r.id),
  );
}
function csv(name, records) {
  const quote = (x) => '"' + String(x ?? '').replaceAll('"', '""') + '"';
  writeFileSync(out + name + '.csv', '\ufeff' + records.map((row) => row.map(quote).join(',')).join('\r\n'));
}
function actors(file, list) {
  csv(file, [
    [
      '角色',
      'ID',
      '底模共用脸（五向实测）',
      '体型',
      '当前脸',
      '当前发',
      '库内对应候选（未验收）',
      '可查参考（含局部稿）',
      '当前全槽',
    ],
    ...list.map((r) => [
      r.name,
      r.id,
      r.base ?? '无',
      r.body,
      r.slots.face ?? '底模',
      r.slots.hair,
      r.possible.join(' | '),
      r.art.join(' | ') || '索引未定位',
      JSON.stringify(r.slots),
    ]),
  ]);
}
actors('characters', rows);
const affected = rows.filter((r) => r.base);
actors('replace', affected);
const thresholds = {
  'assembly.requiredVisibility': [80, '五官可见性'],
  'visual.readability': [85, '游戏尺寸辨识度'],
  'geometry.interface': [65, '接口位置'],
  'geometry.anchor': [85, '挂点'],
  'assembly.connection': [65, '接缝'],
  'texture.fringe': [85, '边缘杂色'],
};
assert.deepEqual(quality.map((i) => i.slot + '/' + i.id).sort(), Object.keys(inventory).sort());
const headers = [
  '槽/ID',
  '名称',
  '复看原因及候选分',
  '最差样本',
  '角色引用',
  '装备引用',
  '标定引用',
  '19人备选',
  '源清单',
  '详细证据',
];
const records = quality.map((i) => {
  const key = i.slot + '/' + i.id,
    v = inventory[key];
  const flags = Object.values(i.dimensions)
    .flatMap((d) => d.metrics)
    .filter((m) => thresholds[m.id] && Number.isFinite(m.score) && m.score < thresholds[m.id][0]);
  const backup = affected.filter((r) => r.possible.includes(key)).map((r) => r.id);
  return [
    key,
    v.name,
    [...i.hardFailures, ...flags.map((m) => thresholds[m.id][1] + ' ' + m.score)].join(' | '),
    flags.map((m) => m.worst?.sample).join(' | '),
    v.actors.join(' '),
    v.gear.join(' '),
    v.trials.join(' '),
    backup.join(' '),
    v.source,
    i.detail,
  ];
});
csv('parts', [headers, ...records]);
const review = records.filter((r) => r[2]);
csv('inspect', [headers, ...review]);
csv('inspect-unassigned', [headers, ...review.filter(r => r.slice(4, 8).every(x => !x))]);
console.log(
  'parts',
  records.length,
  'inspect',
  review.length,
  'no direct reference',
  review.filter((r) => r.slice(4, 8).every((x) => !x)).length,
);
