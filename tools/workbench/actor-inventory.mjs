import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import {
  folders,
  parts,
  dirs,
  read,
  rigSource,
} from '../../.agents/skills/pixel-character-factory/scripts/actor-source.mjs';
import { listAssets } from '../../art-source/weapons/swords/two-handed.mjs';

const meta = 'art-source/characters/metadata/';
const standards = 'art-source/characters/references/profiles/standards/';
const files = (path) =>
  readdirSync(path)
    .sort()
    .filter((name) => name.endsWith('.json'));
const both = ['male', 'female'];
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function tagIndex(groups) {
  const map = new Map();
  for (const { keys, genderTags, ageGroups, evidence } of groups) {
    assert(
      ['male', 'female', 'male,female'].includes(genderTags.join()) && evidence?.trim(),
      '性别或依据无效',
    );
    assert(ageGroups.length && ageGroups.every((x) => ['adult', 'child'].includes(x)), '年龄无效');
    for (const key of keys) {
      assert(!map.has(key), '重复标注 ' + key);
      map.set(key, { genderTags, ageGroups, evidence });
    }
  }
  return map;
}
function sources() {
  const batches = [];
  for (const [slot, folder] of Object.entries(folders)) {
    for (const file of files(parts + folder)) {
      const source = parts + folder + '/' + file;
      const value = read(source);
      const image = Array.isArray(value) ? source.replace(/json$/, 'png') : 'art-source/' + value.image;
      batches.push({ source, image, slot, items: [value].flat() });
    }
  }
  return batches;
}
function extensions(index, gear) {
  const result = [];
  function add(group, id, name, tags, source, status = '仅供查阅') {
    assert(tags?.genderTags?.length, group + '/' + id);
    result.push({ group, id, name, genderTags: tags.genderTags, ageGroups: tags.ageGroups, source, status });
  }
  const unisex = { genderTags: both, ageGroups: ['adult', 'child'] };
  const weaponTags = { genderTags: both, ageGroups: ['adult'] };
  const cast = read('art-source/characters/cast.json');
  const profiles = read(parts + 'bodies/profiles.json');
  for (const [id, p] of Object.entries(profiles)) {
    const tags =
      id === 'child'
        ? { genderTags: both, ageGroups: ['child'] }
        : { genderTags: [p.base], ageGroups: ['adult'] };
    add(
      '体型',
      id,
      { male: '成年男性', female: '成年女性', child: '儿童', sturdy: '壮硕男性', tall: '高挑女性' }[id] ?? id,
      tags,
      parts + 'bodies/profiles.json',
    );
    if (p.base === id) {
      const views = dirs.map((d) => read(parts + 'bodies/' + id + '/' + d + '.json'));
      for (const k of new Set(views.flatMap(Object.keys)))
        add('底模图层', id + '/' + k, id + ' · ' + k, tags, parts + 'bodies/' + id, '随底模');
    }
  }
  for (const { reference: r, id } of read(standards + 'candidate/index.json')) {
    const source = standards + 'candidate/' + r + '/rig.json',
      rig = read(source);
    const tags =
      id === 'child'
        ? { genderTags: both, ageGroups: ['child'] }
        : { genderTags: [rig.spec.base], ageGroups: ['adult'] };
    const title = { C0: '儿童', F0: '米拉', M0: '主角', T0: '高挑女性', S0: '壮硕男性' }[r] ?? id;
    add('标准素体', r, r + ' · ' + title, tags, source, '标定');
    const names = new Set(dirs.flatMap((d) => rig.views[d].layers.map((l) => l.name)));
    for (const name of names)
      add(
        '素体分层',
        r + '/' + name,
        r + ' · ' + title + ' · ' + name,
        tags,
        source,
        r === 'F0' ? '复合底模' : '标定层',
      );
  }
  const kit = standards + 'hero/kit/assembly.json';
  const kitViews = read(kit).views;
  for (const [id, v] of Object.entries(Object.assign({}, ...dirs.map((d) => kitViews[d].items))))
    if (v.slot !== 'base') add('标杆部件', 'M0/' + id, '主角 · ' + id, index['face/dawn'], kit, '专用绑定');
  const mira = 'art-source/characters/references/mira/v1/manifest.json';
  for (const { id } of read(mira).layers)
    add('标杆部件', 'F0/' + id, '米拉 · ' + id, index['face/mira'], mira, '正面参考');
  for (const [id, slots] of Object.entries(gear)) {
    const [slot, key] = Object.entries(slots).find(([, v]) => v !== 'none');
    const item = index[slot + '/' + key];
    add('装备外观', id, item.name, item, 'art-source/equipment/appearances.json', '联动配方');
  }
  for (const group of ['swords', 'bows', 'polearms', 'fists', 'shields']) {
    const path = 'art-source/weapons/' + group + '/';
    for (const file of files(path))
      add('武器与副手', file.slice(0, -5), file.slice(0, -5), weaponTags, path + file, '武器工厂');
  }
  for (const { id, name } of listAssets())
    add('武器与副手', id, name, weaponTags, 'art-source/weapons/swords/two-handed.mjs', '武器工厂');
  const expressions = 'art-source/animation/expressions/';
  for (const f of files(expressions))
    add(
      '表情曲线',
      f.slice(0, -5),
      { blink: '眨眼', speak: '说话', think: '思考', surprise: '惊讶' }[f.slice(0, -5)] ?? f,
      unisex,
      expressions + f,
      '动作曲线',
    );
  for (const id of Object.keys(read(parts + 'expressions/parts.json'))) {
    const face = index['face/' + id.split(':')[1]];
    assert(face || ['male', 'female'].includes(id), '表情挂点缺失人脸 ' + id);
    add(
      '表情挂点',
      id,
      face ? face.name + ' · ' + id : id,
      face ?? { genderTags: [id], ageGroups: ['adult'] },
      parts + 'expressions/parts.json',
      '随脸绑定',
    );
  }
  for (const id of Object.keys(read(parts + 'expressions/anchors.json'))) {
    const actor = { hero: 'hero-four', 'hero-civil': 'hero-four' }[id] ?? id;
    const base = profiles[cast[actor].body].base;
    add(
      '对白挂点',
      id,
      id,
      { genderTags: [base], ageGroups: ['adult'] },
      parts + 'expressions/anchors.json',
      '对白头像',
    );
  }
  return result;
}
export function actorInventory(batches = sources()) {
  const tags = tagIndex(read(meta + 'part-tags.json'));
  const cast = read('art-source/characters/cast.json'),
    gear = read('art-source/equipment/appearances.json');
  const trials = read(standards + 'trio/outfits.json');
  const index = {};
  for (const { source, items, slot } of batches)
    for (const item of items) {
      const key = slot + '/' + item.id;
      assert(slot === item.slot && !index[key] && tags.has(key), '重复、错槽或未标注 ' + key);
      assert(
        Object.keys(item.views).length === dirs.length &&
          dirs.every((d) => Object.keys(item.views[d] ?? {}).length),
        '缺方向 ' + key,
      );
      index[key] = { key, name: item.name, source, ...tags.get(key), actors: [], gear: [], trials: [] };
      tags.delete(key);
    }
  assert(!tags.size, '孤立标签 ' + [...tags]);
  for (const [kind, rows] of [
    ['actors', cast],
    ['gear', gear],
  ])
    for (const [id, row] of Object.entries(rows))
      for (const [slot, v] of Object.entries(row.slots ?? row))
        if (v !== 'none') {
          const key = slot + '/' + v;
          assert(index[key], id + ' 缺件 ' + key);
          index[key][kind].push(id);
        }
  for (const [id, row] of Object.entries(trials))
    for (const [field, value] of Object.entries(row)) {
      const slot = { boots: 'shoes', pants: 'socks' }[field] ?? field;
      if (Array.isArray(value) && folders[slot]) index[slot + '/' + value[1]].trials.push(id);
    }
  const extra = extensions(index, gear);
  assert.equal(new Set(extra.map((e) => e.group + '/' + e.id)).size, extra.length);
  return { index, extra };
}

export async function validateAtlas(batch) {
  const img = await loadImage(batch.image);
  const g = createCanvas(img.width, img.height).getContext('2d');
  g.drawImage(img, 0, 0);
  for (const { id, views } of batch.items)
    for (const dir of dirs) {
      const rigs = ['female', 'male'].map((b) => new Set(rigSource(b, dir).parts.map((v) => v.id)));
      const required = {
        face: 'head',
        hair: 'head',
        hat: 'head',
        coat: 'body',
        skirt: 'skirt',
        socks: 'near',
        shoes: rigs[0].has('nearBoot') ? 'nearBoot' : 'near',
      };
      assert(views[dir][required[batch.slot]], '缺主挂点 ' + id + '/' + dir);
      for (const [bone, p] of Object.entries(views[dir])) {
        const key = [batch.slot, id, dir, bone].join('/');
        assert(
          rigs.every((r) => r.has(bone)),
          '未知骨点 ' + key,
        );
        for (const { uv, box } of [p, ...(p.under ?? [])]) {
          const [x, y, w, h] = uv;
          assert(
            uv.every(Number.isInteger) &&
              x >= 0 &&
              y >= 0 &&
              w > 0 &&
              h > 0 &&
              x + w <= img.width &&
              y + h <= img.height,
            '越界 ' + key,
          );
          assert(box.length === 4 && box.every(Number.isFinite) && box[2] > 0 && box[3] > 0, '尺寸 ' + key);
          assert(
            g.getImageData(x, y, w, h).data.some((v, i) => i % 4 === 3 && v > 0),
            '透明 ' + key,
          );
        }
      }
    }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const batches = sources(),
    report = actorInventory(batches);
  const hashes = {};
  for (const b of batches) {
    await validateAtlas(b);
    hashes[b.source] = hash(Buffer.concat([readFileSync(b.source), readFileSync(b.image)]));
  }
  const list = Object.values(report.index);
  const baseline = read(meta + 'reviewed-sources.json');
  const changed = [...new Set([...Object.keys(baseline), ...Object.keys(hashes)])].filter(
    (k) => baseline[k] !== hashes[k],
  );

  const catalog = read('public/assets/actors/catalog.json').names,
    common = read('public/assets/actors/parts/common.json').catalog;
  const runtime = Object.keys(folders).flatMap((slot) =>
    [...Object.keys(catalog[slot] ?? {}), ...Object.keys(common[slot] ?? {})].map((id) => slot + '/' + id),
  );
  assert.deepEqual(runtime.sort(), Object.keys(report.index).sort(), '源库与运行时目录不一致');
  const csv = [
    ['部件键', '名称', '推荐', '年龄', '源清单', '角色直接引用', '装备引用', '候选穿戴', '标注依据'],
    ...list.map((v) => [
      v.key,
      v.name,
      v.genderTags.length === 2 ? '通用' : v.genderTags[0] === 'female' ? '女' : '男',
      v.ageGroups[0] === 'child' ? '儿童' : '成人',
      v.source,
      v.actors.join('|'),
      v.gear.join('|'),
      v.trials.join('|'),
      v.evidence,
    ]),
  ];

  const count = (rows) =>
    Object.fromEntries([...new Set(rows)].map((k) => [k, rows.filter((x) => x === k).length]));
  const summary = {
    parts: list.length,
    gender: count(list.map((v) => v.genderTags.join())),
    extra: count(report.extra.map((v) => v.group)),
  };
  mkdirSync('.verify/actor-plan', { recursive: true });
  writeFileSync(
    '.verify/actor-plan/inventory.json',
    JSON.stringify({ summary, hashes, changed, ...report }, null, 2) + '\n',
  );
  writeFileSync(
    '.verify/actor-plan/parts.csv',
    '\uFEFF' +
      csv.map((row) => row.map((v) => '"' + v.replaceAll('"', '""') + '"').join(',')).join('\r\n') +
      '\r\n',
  );
  console.log(summary);
  assert(!changed.length, '源文件变动，需复核标注 ' + changed.join(', '));
}
