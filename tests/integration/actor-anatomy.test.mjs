import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { coverage, rasterizer } from '../../.agents/skills/pixel-benchmark/scripts/atom-layers.mjs';
import { measureProportion } from '../../.agents/skills/pixel-benchmark/scripts/actor-proportion.mjs';
import { load } from '../../tools/workbench/frames.mjs';

const { actorProduction, bindHero, bindResidentLibrary, loadAssembly, withRecipe, previewBody } =
  await load('assets');
const { drawSkin, sampleActorRig } = await load('animation');
const image = (path) => loadImage('public/assets/' + path);
const data = (path) => JSON.parse(readFileSync('public/assets/' + path, 'utf8'));
const previous = globalThis.document;
let skins;
const hero = await image('web/dawn-hero.webp');
try {
  globalThis.document = { createElement: () => createCanvas(1, 1) };
  skins = bindResidentLibrary(bindHero(hero));
  skins[0] = bindHero(hero);
} finally {
  if (previous === undefined) delete globalThis.document;
  else globalThis.document = previous;
}
const pose = { dir: 'down', phase: 0, time: 0.3, stride: 0.25, moving: true };
const assembly = await loadAssembly(image, data);
const sheets = { hero, skill: hero, skins, assembly, production: await image('actors/production.webp') };
const sample = (lib, cell, action = pose) =>
  sampleActorRig({ ...sheets, assembly: lib }, cell, action, { x: 0, y: 0 }, 5).live.layers;
const metrics = (layers) =>
  layers.map(({ name, x, y, rotation, scaleX, scaleY, part }) => [
    name,
    x,
    y,
    rotation,
    scaleX,
    scaleY,
    part,
  ]);

test('高挑女性在游戏和换体型预览中都高于主角，裸头接近主角', () => {
  const idle = { dir: 'down', moving: false, phase: 0, time: 0, stride: 0 };
  const measure = (lib, cell) =>
    measureProportion(
      lib.cells[cell],
      (origin, scale) => sampleActorRig({ ...sheets, assembly: lib }, cell, idle, origin, scale).live,
      drawSkin,
    );
  const hero = measure(assembly, 0);
  const mira = measure(assembly, 2);
  assert.equal(assembly.cells[6].id, 'rosa');
  for (const tall of [measure(assembly, 6), measure(previewBody(assembly, 2, 'tall', {}), 2)]) {
    assert.ok(tall.height > hero.height * 1.02 && tall.height < hero.height * 1.07, JSON.stringify(tall));
    assert.ok(tall.headHeight > mira.headHeight && Math.abs(tall.headHeight / hero.headHeight - 1) < 0.05);
    assert.ok(tall.ratio >= 3.5 && tall.ratio <= 3.8);
  }
});

test('罗莎待机时下巴与领口之间保留一小段颈部', () => {
  const layers = sample(assembly, 6, { ...pose, moving: false, time: 0, stride: 0 });
  const head = layers.find((layer) => layer.name === 'head');
  const chin = head.y + (head.part.height - head.part.pivotY) * head.scaleY;
  const collar = Math.min(
    ...layers.filter((layer) => layer.name === 'body').map((l) => l.y - l.part.pivotY * l.scaleY),
  );
  const gap = (collar - chin) / (head.part.height * head.scaleY);
  assert.ok(gap > 0.02 && gap < 0.07, '颈部间距占头高 ' + gap);
});

test('切体型与载体身份无关，保留正式角色个人比例', () => {
  for (const body of ['male', 'female', 'sturdy', 'child', 'tall']) {
    const a = previewBody(assembly, 2, body, {}),
      b = previewBody(assembly, 3, body, {});
    assert.equal(b.cells[3].proportions, undefined);
    assert.deepEqual(metrics(sample(a, 2)), metrics(sample(b, 3)));
  }
  assert.equal(assembly.cells[3].proportions.scale, 0.89);
  assert.throws(() => previewBody(assembly, 2, 'missing', {}), /体型/);
  assert.throws(() => withRecipe(assembly, 2, { ...assembly.cells[2], fit: 'male-town' }), /适配/);
});

test('骨架父子关系损坏时拒绝加载，不能静默换成其他骨架', async () => {
  await assert.rejects(
    loadAssembly(image, (path) => {
      const row = data(path);
      if (path.endsWith('/male-base.json')) row.views.ne.bones.farHand[0] = 'nearArm';
      return row;
    }),
    /ne\/farHand/,
  );
});

test('单换手臂只替换对应图层，切换和还原互相隔离', async () => {
  const cell = 2,
    base = previewBody(assembly, cell, 'female', {});
  const swap = (anatomy) => withRecipe(base, cell, { ...base.cells[cell], anatomy });
  for (const parts of [{ arms: 'M1' }, { waist: 'F1' }, { legs: 'bogus' }])
    assert.throws(() => swap(parts), /底模/);
  await base.prepareAnatomy('female', { arms: 'F1' });
  const changed = swap({ arms: 'F1' });
  for (let i = 0; i < 8; i++)
    for (const moving of [true, false])
      for (const stride of [0, 0.32, 0.75]) {
        const p = { ...pose, moving, stride, aimAngle: (i * Math.PI) / 4 };
        const a = sample(base, cell, p),
          b = sample(changed, cell, p);
        assert.deepEqual(metrics(a), metrics(b));
        for (const [j, l] of b.entries())
          assert.equal(l.source, /Arm$|Hand$/.test(l.name) ? base.variantPage('F1') : a[j].source);
      }
  assert.equal(base.cells[cell].anatomy, undefined);
});

test('跨体型分件保留受体挂点，骨盆对齐髋点，动态五向可用', () => {
  const bodies = ['male', 'female', 'tall', 'sturdy', 'child'];
  for (const body of bodies)
    for (const other of bodies) {
      const base = previewBody(assembly, 2, body, {});
      const next = withRecipe(base, 2, {
        ...base.cells[2],
        anatomy: { legs: other, arms: other, head: other, torso: other },
      });
      for (let i = 0; i < 8; i++) {
        const p = { ...pose, aimAngle: (i * Math.PI) / 4, sprint: true };
        const a = sample(base, 2, p),
          b = sample(next, 2, p);
        assert.deepEqual(
          b.map((l) => [l.name, l.x, l.y, l.rotation]),
          a.map((l) => [l.name, l.x, l.y, l.rotation]),
        );
        for (const l of b) assert(Number.isFinite(l.scaleX + l.scaleY + l.part.pivotY + l.part.pivotX));
        if (body === 'female' && other === 'sturdy' && i === 2) {
          const top = b.find((l) => l.name === 'body'),
            hip = b.find((l) => l.name === 'skirt');
          assert(
            top.y + (top.part.height - top.part.pivotY) * top.scaleY > hip.y - hip.part.pivotY * hip.scaleY,
          );
        }
      }
    }
});

test('精调动作只换鞋时保留原头肩、手臂、裙摆与身体轨道', () => {
  for (const [key, row] of Object.entries(assembly.cells)) {
    if (!['mira', 'rosa', 'geln', 'town_child'].includes(row.id)) continue;
    const cell = Number(key);
    const change = withRecipe(assembly, cell, { ...row, slots: { ...row.slots, shoes: 'none' } });
    const upper = (l) => /head|hair|hat|body|neck|skirt|Arm|Hand|Sleeve/.test(l.name);
    for (let i = 0; i < 8; i++)
      for (const action of [{ moving: false }, { moving: true }, { moving: true, sprint: true }]) {
        const p = { ...pose, ...action, aimAngle: (i * Math.PI) / 4 };
        const before = sample(assembly, cell, p),
          after = sample(change, cell, p);
        assert.deepEqual(metrics(after.filter(upper)), metrics(before.filter(upper)), row.id);
        assert(!after.some((l) => l.name.endsWith('Shoe')));
        assert(after.some((l) => l.name === 'near'));
      }
  }
});

test('单件试穿使用自己的图集，不回退到标定套装', () => {
  for (const [key, row] of Object.entries(assembly.cells)) {
    if (!['mira', 'rosa', 'geln', 'town_child'].includes(row.id)) continue;
    for (const slot of ['coat', 'skirt', 'shoes']) {
      const id = row.slots[slot];
      const next = withRecipe(assembly, +key, { ...row, slots: { [slot]: id } });
      const pieces = Object.values(assembly.items.down[slot][id]);
      const layers = sample(next, +key);
      assert(
        layers.some((l) =>
          pieces.some((p) => p.source === l.source && p.uv[0] === l.part.x && p.uv[1] === l.part.y),
        ),
        row.id + '/' + slot,
      );
      assert(!layers.some((l) => l.source === sheets.production));
    }
  }
});

test('正式配方按需加载底模，错误体型和缺图都拒绝', async () => {
  const setup = (path) => {
    const row = data(path);
    if (path.endsWith('/cast.json')) row.mira.anatomy = { arms: 'F1' };
    return row;
  };
  const lib = await loadAssembly(image, setup);
  assert(lib.variantPage('F1'));
  assert.equal(lib.variantPage('S1'), undefined);
  assert.equal(lib.cells[2].anatomy.arms, 'F1');
  await assert.rejects(lib.prepareAnatomy('child', { arms: 'F1' }), /无效底模/);
  await assert.rejects(
    loadAssembly((path) => (path.endsWith('standard-blue.webp') ? null : image(path)), setup),
    /缺少底模/,
  );
});

test('五套体型在匿名预览格复用同一套动作，替换上衣保留头和脚的标定', async () => {
  for (const [body, { slots }] of Object.entries(actorProduction.locomotion)) {
    const coat = body === 'male' ? 'roland' : 'shirt-forest';
    const original = previewBody(assembly, 2, body, slots);
    const change = previewBody(assembly, 3, body, { ...slots, coat });
    const row = Object.entries(assembly.cells).find(
      ([, r]) => r.body === body && r.slots.coat === slots.coat,
    );
    assert(row, body);
    const stable = (l) => ['head', 'hair', 'nearShoe', 'farShoe'].includes(l.name);
    for (let i = 0; i < 8; i++)
      for (const state of [{ moving: false }, { moving: true }, { moving: true, sprint: true }]) {
        const p = { ...pose, ...state, aimAngle: (i * Math.PI) / 4 };
        const a = sample(original, 2, p),
          b = sample(change, 3, p);
        const normalized = (layers) => layers.map(({ name, rotation, part }) => [name, rotation, part]);
        assert.deepEqual(normalized(a), normalized(sample(assembly, +row[0], p)), body);
        assert(a.filter(stable).length >= 3);
        assert.deepEqual(metrics(a.filter(stable)), metrics(b.filter(stable)), body);
        assert(b.some((l) => l.name === 'body' && l.source !== sheets.production));
      }
  }
});

test('无标定贴图的试装从体型获取摆臂角度与遮挡，不读取旧的走跑关键帧', async () => {
  for (const [body, { bones, motions }] of Object.entries(actorProduction.locomotion)) {
    const lib = previewBody(assembly, 2, body, {});
    const p = { ...pose, dir: 'right', aimAngle: 0, sprint: true, stride: 3 / 14 };
    const rig = sampleActorRig(
      { ...sheets, production: undefined, assembly: lib },
      2,
      p,
      { x: 0, y: 0 },
      5,
    ).live;
    const rows = motions['right-run'][3];
    for (const name of ['nearArm', 'farArm']) {
      const arm = rig.layers.find((l) => l.name === name);
      const joint = rows.find((r) => bones[r[0]] === name);
      assert(Math.abs(arm.rotation - (joint[3] * Math.PI) / 180) < 1e-6, body);
      assert.equal(
        rig.layers.indexOf(arm) < rig.layers.findIndex((l) => l.name === 'body'),
        rows.indexOf(joint) < rows.findIndex((r) => bones[r[0]] === 'body'),
      );
    }
  }
});

test('短上衣换到标准裙装后八向腰线连续，不能依赖手臂遮住空缝', () => {
  const ctx = createCanvas(256, 320).getContext('2d');
  for (const id of ['mira', 'rosa']) {
    const cell = +Object.keys(assembly.cells).find((k) => assembly.cells[k].id === id);
    const recipe = assembly.cells[cell];
    const lib = withRecipe(assembly, cell, { ...recipe, slots: { ...recipe.slots, coat: 'luna' } });
    for (let i = 0; i < 8; i++)
      for (const stride of [null, 0, 0.25, 0.5, 0.75]) {
        const p = {
          ...pose,
          dir: ['down', 'right', 'right', 'right', 'up', 'left', 'left', 'left'][i],
          aimAngle: ((2 - i) * Math.PI) / 4,
          moving: stride !== null,
          sprint: stride !== null,
          stride: stride ?? 0,
        };
        const rig = sampleActorRig({ ...sheets, assembly: lib }, cell, p, { x: 128, y: 300 }, 8).live;
        const mask = (name) => {
          const layers = rig.layers.filter((l) => l.name.startsWith(name));
          assert(layers.length);
          ctx.clearRect(0, 0, 256, 320);
          drawSkin(ctx, { ...rig, layers });
          return ctx.getImageData(0, 0, 256, 320).data;
        };
        const top = mask('body'),
          skirt = mask('skirt');
        let overlap = 0;
        for (let j = 3; j < top.length; j += 4) if (top[j] >= 128 && skirt[j] >= 128) overlap++;
        assert(overlap > 0, [id, i, stride, '腰部断开'].join('/'));
      }
  }
});

test('成年女性与高挑女性独享胸廓双挂点，换装、镜像和跳跃保持绑定', () => {
  const origin = { x: 120, y: 280 };
  for (const [body, { slots, chest }] of Object.entries(actorProduction.locomotion)) {
    const enabled = body === 'female' || body === 'tall';
    assert.equal(!!chest, enabled);
    const rig = (wardrobe, p) =>
      sampleActorRig(
        { ...sheets, assembly: previewBody(assembly, 2, body, wardrobe) },
        2,
        { ...pose, ...p },
        origin,
        6,
      );
    const sample = rig(slots, {});
    assert.equal(sample.attachment('chestLeft').fallback, !enabled);
    assert.equal(sample.attachment('chestRight').fallback, !enabled);
    if (!enabled) continue;
    assert.equal(chest.parent, 'body');
    for (const name of ['chestLeft', 'chestRight']) {
      for (const p of [{ moving: false }, { stride: 0.42 }, { sprint: true, stride: 0.3 }, { jump: 0.5 }]) {
        const a = rig(slots, p).attachment(name);
        assert(!a.fallback && Number.isFinite(a.x + a.y));
        assert.deepEqual(a, rig({ ...slots, coat: 'luna' }, p).attachment(name));
      }
      const left = rig(slots, { dir: 'left', aimAngle: Math.PI }).attachment(name);
      const right = rig(slots, { dir: 'right', aimAngle: 0 }).attachment(name);
      assert(Math.abs(left.x + right.x - 2 * origin.x) < 1e-6);
      assert.equal(left.y, right.y);
      const swing = (action) => Math.max(...chest.tracks['down-' + action][name].offset.map(Math.abs));
      assert(swing('idle') < swing('walk') && swing('walk') < swing('run') && swing('run') <= 8);
    }
    const parts = sample.live.layers.filter((l) => l.name === 'body');
    assert.equal(parts.length, 2);
    assert.notEqual(parts[0].scaleY, parts[1].scaleY);
    const [lower, upper] = parts;
    assert(
      Math.abs((upper.part.height - upper.part.pivotY) * upper.scaleY + lower.part.pivotY * lower.scaleY) <
        1e-6,
    );
    assert.equal(
      rig(slots, { dir: 'up', aimAngle: -Math.PI / 2 }).live.layers.filter((l) => l.name === 'body').length,
      1,
    );
  }
});

test('高挑女性八向走跑时肩颈与髋膝连续，脱去衣服后骨点不动', () => {
  const raster = rasterizer(drawSkin, 320);
  const { slots } = actorProduction.locomotion.tall;
  const dressed = previewBody(assembly, 2, 'tall', slots);
  const withoutCoat = previewBody(assembly, 2, 'tall', { ...slots, coat: 'none' });
  const under = previewBody(assembly, 2, 'tall', { ...slots, coat: 'none', skirt: 'none' });
  const base = previewBody(assembly, 2, 'tall', {});
  const seams = [['head', 'neck'], ['neck', 'torso'], ['neck', 'body'], ['torso', 'pelvis']];
  for (const side of ['near', 'far']) {
    seams.push(
      ['torso', side + 'Arm'], ['body', side + 'Sleeve'], [side + 'Arm', side + 'Forearm'],
      ['pelvis', side + 'Thigh'], ['pelvis', side + 'Shorts'], [side + 'Thigh', side + 'Shin'],
    );
  }
  const points = (layers, pattern) => layers
    .filter((l) => pattern.test(l.name)).map((l) => [l.x, l.y]).sort(([a], [b]) => a - b);
  for (let i = 0; i < 8; i++) {
    for (const n of [1, 20, 14]) for (let f = 0; f < n; f++) {
      const p = {
        ...pose, time: 0, moving: n > 1, sprint: n === 14, stride: f / n,
        dir: ['down', 'right', 'right', 'right', 'up', 'left', 'left', 'left'][i],
        aimAngle: (2 - i) * Math.PI / 4,
      };
      const rig = (lib) => sampleActorRig({ ...sheets, assembly: lib }, 2, p, { x: 160, y: 300 }, 8).live;
      const full = rig(dressed);
      const { groups } = raster(full);
      for (const [a, b] of seams) {
        assert(coverage(groups[a], groups[b]) > 0, [i, n, f, a, b].join('/'));
      }
      const plain = rig(base).layers;
      const open = rig(withoutCoat).layers;
      assert(!open.some((l) => l.name.endsWith('Sleeve')));
      const inner = rig(under).layers;
      assert(!inner.some((l) => /^skirt|Sleeve$/.test(l.name)));
      for (const name of ['neck', 'body', 'pelvis', 'nearShorts', 'farShorts'])
        assert(inner.some((l) => l.name === name), name);
      for (const [pattern, raw] of [[/Arm$/], [/Thigh$/, /^(near|far)$/], [/^head$/]]) {
        const expected = points(full.layers, pattern);
        assert.deepEqual(points(open, pattern), expected);
        assert.deepEqual(points(inner, pattern), expected);
        assert.deepEqual(points(plain, raw ?? pattern), expected);
      }
    }
  }
});
