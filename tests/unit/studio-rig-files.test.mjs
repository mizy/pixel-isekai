import assert from 'node:assert/strict';
import test from 'node:test';
import { createProject } from '../../tools/skeleton/studio/project.mjs';
import { rigFiles } from '../../tools/skeleton/studio/rig-files.mjs';

function decode([file]) {
  assert.equal(file.name, 'actor-rig.json');
  return JSON.parse(Buffer.from(file.base64, 'base64').toString('utf8'));
}

test('built-in parts export only runtime JSON without a renderer or DOM', async () => {
  const project = createProject();
  project.cell = 6;
  project.target = { actorId: '米拉', cell: 16 };
  const head = project.bones.find((b) => b.id === 'head');
  Object.assign(head, { hidden: false, order: 'back', views: { up: { pivotX: -2, hidden: true } } });
  const idle = project.clips.find((c) => c.id === 'idle');
  idle.keys.push({ bone: 'head', frame: 3, view: 'right', x: 1, y: -2, angle: 15 });
  const files = await rigFiles(null, project);
  assert.equal(files.length, 1);
  assert.deepEqual(decode(files), {
    version: 1,
    actorId: '米拉',
    cell: 16,
    baseCell: 6,
    weapon: project.weapon,
    resident: true,
    bones: project.bones.map(({ label, ...bone }) => bone),
    clips: project.clips.map(({ name, ...clip }) => clip),
  });
});

test('guest, old cell and mismatched idle clips never register residents', async () => {
  const project = createProject();
  const guest = decode(await rigFiles(null, project));
  assert.equal(guest.actorId, 'studio-guest');
  assert.equal(guest.cell, 16);
  assert.equal(guest.resident, false);
  project.target = { actorId: 'npc', cell: 15 };
  assert.equal(decode(await rigFiles(null, project)).resident, false);
  project.target.cell = 17;
  const idle = project.clips.find((c) => c.id === 'idle');
  idle.id = 'rest';
  assert.equal(decode(await rigFiles(null, project)).resident, false);
  project.clips.find((c) => c.base === 'walk').id = 'idle';
  assert.equal(decode(await rigFiles(null, project)).resident, false);
});

function mockCanvas(t) {
  const draws = [];
  const canvas = {
    getContext: (type) => {
      assert.equal(type, '2d');
      return { drawImage: (...args) => draws.push(args) };
    },
    toDataURL: (type) => {
      assert.equal(type, 'image/png');
      return 'data:image/png;base64,cG5n';
    },
  };
  const original = Object.getOwnPropertyDescriptor(globalThis, 'document');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'document', original);
    else delete globalThis.document;
  });
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, 'canvas');
      return canvas;
    },
  };
  return { canvas, draws };
}

const strip = 'data:image/png;base64,YQ==';
const badge = 'data:image/webp;base64,Yg==';
const third = 'data:image/png;base64,Yw==';

test('shared three-view strip stays whole and pivots stay local to the original pixels', async (t) => {
  const { canvas, draws } = mockCanvas(t);
  const project = createProject();
  project.target = { actorId: 'npc', cell: 23 };
  project.bones[1].image = strip;
  project.bones[2].image = strip;
  Object.assign(project.bones[3], { image: badge, pivotX: -4, pivotY: 8 });
  const snapshot = structuredClone(project);
  const images = { [strip]: { width: 192, height: 64 }, [badge]: { width: 12, height: 10 } };
  const calls = [];
  const files = await rigFiles(
    {
      async imageFor(url) {
        calls.push(url);
        return images[url];
      },
    },
    project,
  );
  assert.deepEqual(project, snapshot);
  assert.deepEqual(calls, [strip, badge]);
  assert.equal(files.length, 2);
  assert.deepEqual(files[1], { name: 'actor-23-parts.png', base64: 'cG5n' });
  const source = decode(files);
  assert.equal(source.image, files[1].name);
  assert.equal('image' in source.bones[0], false);
  assert.deepEqual(source.bones[1].image, { x: 0, y: 0, width: 192, height: 64 });
  assert.deepEqual(source.bones[2].image, source.bones[1].image);
  assert.deepEqual(source.bones[3].image, { x: 192, y: 0, width: 12, height: 10 });
  assert.equal(source.bones[3].pivotX, -4);
  assert.equal(source.bones[3].pivotY, 8);
  assert.deepEqual([canvas.width, canvas.height], [204, 64]);
  assert.deepEqual(draws, [
    [images[strip], 0, 0],
    [images[badge], 192, 0],
  ]);
});

test('wraps at 4096, accepts 3940 rows of pixels and rejects overflow before drawing', async (t) => {
  const { canvas, draws } = mockCanvas(t);
  const project = createProject();
  [strip, badge, third].forEach((url, i) => {
    project.bones[i].image = url;
  });
  const size = { width: 2048, height: 1970 };
  const renderer = { imageFor: () => size };
  const source = decode(await rigFiles(renderer, project));
  assert.deepEqual([canvas.width, canvas.height], [4096, 3940]);
  assert.deepEqual(source.bones[2].image, { x: 0, y: 1970, ...size });
  size.height++;
  await assert.rejects(rigFiles(renderer, project), /4096×3940/);
  size.width = 4097;
  await assert.rejects(rigFiles(renderer, project), /4096×3940/);
  assert.equal(draws.length, 3);
});

test('rejects external images before invoking any decoder', async () => {
  const project = createProject();
  project.bones[1].image = strip;
  project.bones[2].image = 'https://example.invalid/part.png';
  await assert.rejects(rigFiles({ imageFor: () => assert.fail('unexpected decode') }, project), /外部 URL/);
});
